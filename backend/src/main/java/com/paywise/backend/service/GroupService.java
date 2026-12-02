package com.paywise.backend.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.paywise.backend.dto.AddMemberRequest;
import com.paywise.backend.dto.CreateExpenseRequest;
import com.paywise.backend.dto.CreateGroupRequest;
import com.paywise.backend.dto.GroupBalanceResponse;
import com.paywise.backend.dto.GroupResponse;
import com.paywise.backend.dto.SettleUpRequest;
import com.paywise.backend.dto.TransferRequest;
import com.paywise.backend.entity.Expense;
import com.paywise.backend.entity.ExpenseGroup;
import com.paywise.backend.entity.ExpenseSplit;
import com.paywise.backend.entity.GroupMember;
import com.paywise.backend.entity.SplitType;
import com.paywise.backend.entity.User;
import com.paywise.backend.repository.ExpenseGroupRepository;
import com.paywise.backend.repository.ExpenseRepository;
import com.paywise.backend.repository.ExpenseSplitRepository;
import com.paywise.backend.repository.GroupMemberRepository;
import com.paywise.backend.repository.UserRepository;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class GroupService {

    private final ExpenseGroupRepository groupRepository;
    private final GroupMemberRepository memberRepository;
    private final ExpenseRepository expenseRepository;
    private final ExpenseSplitRepository splitRepository;
    private final UserRepository userRepository;
    private final WalletService walletService;

    @Transactional
    public GroupResponse createGroup(String creatorEmail, CreateGroupRequest request) {
        User creator = userRepository.findByEmail(creatorEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + creatorEmail));

        ExpenseGroup group = ExpenseGroup.builder()
                .name(request.getName())
                .description(request.getDescription())
                .createdBy(creator)
                .build();
        group = groupRepository.save(group);

        GroupMember creatorMember = GroupMember.builder()
                .group(group)
                .user(creator)
                .build();
        memberRepository.save(creatorMember);

        return mapToGroupResponse(group);
    }

    @Transactional
    public GroupResponse addMember(UUID groupId, String requesterEmail, AddMemberRequest request) {
        ExpenseGroup group = getGroupAndVerifyMember(groupId, requesterEmail);

        User newUser = userRepository.findByEmail(request.getEmail())
                .orElseThrow(() -> new IllegalArgumentException("User not found with email: " + request.getEmail()));

        if (memberRepository.existsByGroupIdAndUserId(groupId, newUser.getId())) {
            throw new IllegalArgumentException("User is already a member of this group");
        }

        GroupMember member = GroupMember.builder()
                .group(group)
                .user(newUser)
                .build();
        memberRepository.save(member);

        return mapToGroupResponse(group);
    }

    public List<GroupResponse> getUserGroups(String userEmail) {
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + userEmail));

        return memberRepository.findByUserId(user.getId()).stream()
                .map(gm -> mapToGroupResponse(gm.getGroup()))
                .toList();
    }

    @Transactional
    public String addExpense(UUID groupId, String payerEmail, CreateExpenseRequest request) {
        ExpenseGroup group = getGroupAndVerifyMember(groupId, payerEmail);
        User payer = userRepository.findByEmail(payerEmail)
                .orElseThrow(() -> new IllegalArgumentException("Payer not found"));

        List<GroupMember> members = memberRepository.findByGroupId(groupId);
        if (members.size() < 2) {
            throw new IllegalArgumentException("Add at least 2 members to split an expense");
        }

        Expense expense = Expense.builder()
                .group(group)
                .paidBy(payer)
                .title(request.getTitle())
                .totalAmount(request.getTotalAmount())
                .splitType(request.getSplitType())
                .build();
        expense = expenseRepository.save(expense);

        List<ExpenseSplit> splits = new ArrayList<>();

        if (request.getSplitType() == SplitType.EQUAL) {
            int count = members.size();
            BigDecimal baseShare = request.getTotalAmount()
                    .divide(BigDecimal.valueOf(count), 2, RoundingMode.DOWN);
            BigDecimal remainder = request.getTotalAmount()
                    .subtract(baseShare.multiply(BigDecimal.valueOf(count)));

            for (int i = 0; i < count; i++) {
                User memberUser = members.get(i).getUser();
                BigDecimal share = (i == 0) ? baseShare.add(remainder) : baseShare;
                boolean isPayer = memberUser.getId().equals(payer.getId());

                splits.add(ExpenseSplit.builder()
                        .expense(expense)
                        .user(memberUser)
                        .amountOwed(share)
                        .settled(isPayer)
                        .build());
            }
        } else if (request.getSplitType() == SplitType.EXACT) {
            Map<String, BigDecimal> exactMap = request.getExactSplits();
            if (exactMap == null || exactMap.isEmpty()) {
                throw new IllegalArgumentException("exactSplits map is required for EXACT split type");
            }

            BigDecimal sum = exactMap.values().stream()
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            if (sum.compareTo(request.getTotalAmount()) != 0) {
                throw new IllegalArgumentException("Sum of exact splits (" + sum + ") must equal totalAmount (" + request.getTotalAmount() + ")");
            }

            for (Map.Entry<String, BigDecimal> entry : exactMap.entrySet()) {
                User memberUser = userRepository.findByEmail(entry.getKey())
                        .orElseThrow(() -> new IllegalArgumentException("User not found: " + entry.getKey()));
                if (!memberRepository.existsByGroupIdAndUserId(groupId, memberUser.getId())) {
                    throw new IllegalArgumentException("User is not in this group: " + entry.getKey());
                }
                boolean isPayer = memberUser.getId().equals(payer.getId());

                splits.add(ExpenseSplit.builder()
                        .expense(expense)
                        .user(memberUser)
                        .amountOwed(entry.getValue())
                        .settled(isPayer)
                        .build());
            }
        }

        splitRepository.saveAll(splits);
        return "Expense '" + expense.getTitle() + "' of ₹" + expense.getTotalAmount() + " added and split successfully";
    }

    public List<GroupBalanceResponse> getGroupBalances(UUID groupId, String requesterEmail) {
        getGroupAndVerifyMember(groupId, requesterEmail);

        List<ExpenseSplit> unsettledSplits = splitRepository.findByExpenseGroupIdAndSettledFalse(groupId);
        // Key: "debtorEmail->creditorEmail", Value: net amount owed
        Map<String, BigDecimal> pairBalances = new HashMap<>();

        for (ExpenseSplit split : unsettledSplits) {
            String debtor = split.getUser().getEmail();
            String creditor = split.getExpense().getPaidBy().getEmail();
            if (debtor.equals(creditor)) continue;

            String forwardKey = debtor + "->" + creditor;
            String reverseKey = creditor + "->" + debtor;

            if (pairBalances.containsKey(reverseKey)) {
                BigDecimal reverseAmt = pairBalances.get(reverseKey);
                int cmp = reverseAmt.compareTo(split.getAmountOwed());
                if (cmp > 0) {
                    pairBalances.put(reverseKey, reverseAmt.subtract(split.getAmountOwed()));
                } else if (cmp < 0) {
                    pairBalances.remove(reverseKey);
                    pairBalances.put(forwardKey, split.getAmountOwed().subtract(reverseAmt));
                } else {
                    pairBalances.remove(reverseKey);
                }
            } else {
                pairBalances.merge(forwardKey, split.getAmountOwed(), BigDecimal::add);
            }
        }

        List<GroupBalanceResponse> result = new ArrayList<>();
        for (Map.Entry<String, BigDecimal> entry : pairBalances.entrySet()) {
            if (entry.getValue().compareTo(BigDecimal.ZERO) > 0) {
                String[] parts = entry.getKey().split("->");
                result.add(GroupBalanceResponse.builder()
                        .fromEmail(parts[0])
                        .toEmail(parts[1])
                        .amountOwed(entry.getValue())
                        .build());
            }
        }
        return result;
    }

    @Transactional
    public String settleUp(UUID groupId, String payerEmail, String idempotencyKey, SettleUpRequest request) {
        getGroupAndVerifyMember(groupId, payerEmail);
        String creditorEmail = request.getPayToEmail();

        if (payerEmail.equalsIgnoreCase(creditorEmail)) {
            throw new IllegalArgumentException("Cannot settle up with yourself");
        }

        // Calculate net amount payer owes creditor in this group
        List<GroupBalanceResponse> balances = getGroupBalances(groupId, payerEmail);
        BigDecimal netOwed = balances.stream()
                .filter(b -> b.getFromEmail().equalsIgnoreCase(payerEmail)
                        && b.getToEmail().equalsIgnoreCase(creditorEmail))
                .map(GroupBalanceResponse::getAmountOwed)
                .findFirst()
                .orElse(BigDecimal.ZERO);

        if (netOwed.compareTo(BigDecimal.ZERO) <= 0) {
            throw new IllegalArgumentException("No pending balance owed to " + creditorEmail + " in this group");
        }

       // Execute atomic wallet transfer using existing WalletService
        TransferRequest transferReq = new TransferRequest(
                creditorEmail,
                netOwed,
                "Group settlement (" + groupId + ")"
        );

        walletService.transfer(payerEmail, transferReq, idempotencyKey);

        // Mark all unsettled splits between payer and creditor in this group as settled
        List<ExpenseSplit> unsettledSplits = splitRepository.findByExpenseGroupIdAndSettledFalse(groupId);
        for (ExpenseSplit split : unsettledSplits) {
            String debtor = split.getUser().getEmail();
            String creditor = split.getExpense().getPaidBy().getEmail();
            boolean isPair = (debtor.equalsIgnoreCase(payerEmail) && creditor.equalsIgnoreCase(creditorEmail))
                    || (debtor.equalsIgnoreCase(creditorEmail) && creditor.equalsIgnoreCase(payerEmail));
            if (isPair) {
                split.setSettled(true);
            }
        }
        splitRepository.saveAll(unsettledSplits);

        return "Settled ₹" + netOwed + " with " + creditorEmail + " via PayWise Wallet";
    }

    private ExpenseGroup getGroupAndVerifyMember(UUID groupId, String userEmail) {
        ExpenseGroup group = groupRepository.findById(groupId)
                .orElseThrow(() -> new IllegalArgumentException("Group not found: " + groupId));
        User user = userRepository.findByEmail(userEmail)
                .orElseThrow(() -> new IllegalArgumentException("User not found: " + userEmail));
        if (!memberRepository.existsByGroupIdAndUserId(groupId, user.getId())) {
            throw new IllegalArgumentException("Access denied: You are not a member of this group");
        }
        return group;
    }

    private GroupResponse mapToGroupResponse(ExpenseGroup group) {
        List<String> emails = memberRepository.findByGroupId(group.getId()).stream()
                .map(gm -> gm.getUser().getEmail())
                .toList();

        return GroupResponse.builder()
                .id(group.getId())
                .name(group.getName())
                .description(group.getDescription())
                .createdByEmail(group.getCreatedBy().getEmail())
                .memberEmails(emails)
                .createdAt(group.getCreatedAt())
                .build();
    }
}