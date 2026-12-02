package com.paywise.backend.controller;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.paywise.backend.dto.TopupRequest;
import com.paywise.backend.dto.TransactionResponse;
import com.paywise.backend.dto.TransferRequest;
import com.paywise.backend.service.WalletService;

import jakarta.validation.Valid;

@RestController
@RequestMapping("/api/v1/wallet")
public class WalletController {

    private final WalletService walletService;

    public WalletController(WalletService walletService) {
        this.walletService = walletService;
    }

    @GetMapping("/balance")
    public ResponseEntity<Map<String, BigDecimal>> getBalance(Authentication auth) {
        return ResponseEntity.ok(Map.of("balance", walletService.getBalance(auth.getName())));
    }

    @GetMapping("/transactions")
    public ResponseEntity<List<TransactionResponse>> getHistory(Authentication auth) {
        return ResponseEntity.ok(walletService.getHistory(auth.getName()));
    }

    @PostMapping("/topup")
    public ResponseEntity<TransactionResponse> topUp(
            Authentication auth,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody TopupRequest request) {
        return ResponseEntity.ok(walletService.topUp(auth.getName(), request, idempotencyKey));
    }

    @PostMapping("/transfer")
    public ResponseEntity<TransactionResponse> transfer(
            Authentication auth,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody TransferRequest request) {
        return ResponseEntity.ok(walletService.transfer(auth.getName(), request, idempotencyKey));
    }
}