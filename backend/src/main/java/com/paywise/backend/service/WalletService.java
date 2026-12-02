package com.paywise.backend.service;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

import org.springframework.stereotype.Service;

import com.paywise.backend.dto.TopupRequest;
import com.paywise.backend.dto.TransactionResponse;
import com.paywise.backend.dto.TransferRequest;
import com.paywise.backend.entity.Transaction;
import com.paywise.backend.entity.TransactionType;
import com.paywise.backend.entity.User;
import com.paywise.backend.entity.Wallet;
import com.paywise.backend.repository.TransactionRepository;
import com.paywise.backend.repository.UserRepository;
import com.paywise.backend.repository.WalletRepository;

import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class WalletService {

    private final UserRepository userRepository;
    private final WalletRepository walletRepository;
    private final TransactionRepository transactionRepository;
    private final IdempotencyService idempotencyService;

    public BigDecimal getBalance(String email) {
        User user = userRepository.findByEmail(email).orElseThrow();
        return walletRepository.findByUserId(user.getId()).orElseThrow().getBalance();
    }

    public List<TransactionResponse> getHistory(String email) {
        User user = userRepository.findByEmail(email).orElseThrow();
        Wallet wallet = walletRepository.findByUserId(user.getId()).orElseThrow();
        return transactionRepository.findAllByWalletId(wallet.getId()).stream()
                .map(tx -> new TransactionResponse(
                        tx.getId(), tx.getType(), tx.getAmount(), wallet.getBalance(), tx.getNote(), tx.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public TransactionResponse topUp(String email, TopupRequest request, String idempotencyKey) {
        if (!idempotencyService.acquireLock(idempotencyKey)) {
            throw new IllegalArgumentException("Duplicate or in-progress request for Idempotency-Key: " + idempotencyKey);
        }

        try {
            User user = userRepository.findByEmail(email).orElseThrow();
            Wallet walletRef = walletRepository.findByUserId(user.getId()).orElseThrow();
            Wallet wallet = walletRepository.findByIdForUpdate(walletRef.getId()).orElseThrow();

            wallet.setBalance(wallet.getBalance().add(request.amount()));
            walletRepository.save(wallet);

            Transaction tx = Transaction.builder()
                    .receiverWallet(wallet)
                    .amount(request.amount())
                    .type(TransactionType.TOPUP)
                    .idempotencyKey(idempotencyKey)
                    .note(request.note() != null ? request.note() : "Wallet Top-up")
                    .build();
            transactionRepository.save(tx);

            idempotencyService.markCompleted(idempotencyKey, tx.getId().toString());
            return new TransactionResponse(tx.getId(), tx.getType(), tx.getAmount(), wallet.getBalance(), tx.getNote(), tx.getCreatedAt());
        } catch (Exception e) {
            idempotencyService.releaseLock(idempotencyKey);
            throw e;
        }
    }

    @Transactional
    public TransactionResponse transfer(String senderEmail, TransferRequest request, String idempotencyKey) {
        if (senderEmail.equalsIgnoreCase(request.receiverEmail())) {
            throw new IllegalArgumentException("Cannot transfer money to your own wallet");
        }
        if (!idempotencyService.acquireLock(idempotencyKey)) {
            throw new IllegalArgumentException("Duplicate or in-progress request for Idempotency-Key: " + idempotencyKey);
        }

        try {
            User sender = userRepository.findByEmail(senderEmail).orElseThrow();
            User receiver = userRepository.findByEmail(request.receiverEmail())
                    .orElseThrow(() -> new IllegalArgumentException("Receiver not found: " + request.receiverEmail()));

            Wallet senderRef = walletRepository.findByUserId(sender.getId()).orElseThrow();
            Wallet receiverRef = walletRepository.findByUserId(receiver.getId()).orElseThrow();

            // Deterministic UUID lock order to prevent deadlocks
            UUID firstId = senderRef.getId().compareTo(receiverRef.getId()) < 0 ? senderRef.getId() : receiverRef.getId();
            UUID secondId = firstId.equals(senderRef.getId()) ? receiverRef.getId() : senderRef.getId();

            Wallet firstLocked = walletRepository.findByIdForUpdate(firstId).orElseThrow();
            Wallet secondLocked = walletRepository.findByIdForUpdate(secondId).orElseThrow();

            Wallet senderWallet = firstLocked.getId().equals(senderRef.getId()) ? firstLocked : secondLocked;
            Wallet receiverWallet = firstLocked.getId().equals(receiverRef.getId()) ? firstLocked : secondLocked;

            if (senderWallet.getBalance().compareTo(request.amount()) < 0) {
                throw new IllegalArgumentException("Insufficient wallet balance");
            }

            senderWallet.setBalance(senderWallet.getBalance().subtract(request.amount()));
            receiverWallet.setBalance(receiverWallet.getBalance().add(request.amount()));
            walletRepository.save(senderWallet);
            walletRepository.save(receiverWallet);

            Transaction tx = Transaction.builder()
                    .senderWallet(senderWallet)
                    .receiverWallet(receiverWallet)
                    .amount(request.amount())
                    .type(TransactionType.P2P_TRANSFER)
                    .idempotencyKey(idempotencyKey)
                    .note(request.note() != null ? request.note() : "Transfer to " + receiver.getFullName())
                    .build();
            transactionRepository.save(tx);

            idempotencyService.markCompleted(idempotencyKey, tx.getId().toString());
            return new TransactionResponse(tx.getId(), tx.getType(), tx.getAmount(), senderWallet.getBalance(), tx.getNote(), tx.getCreatedAt());
        } catch (Exception e) {
            idempotencyService.releaseLock(idempotencyKey);
            throw e;
        }
    }
}