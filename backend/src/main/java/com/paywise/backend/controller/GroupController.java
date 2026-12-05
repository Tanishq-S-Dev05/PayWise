package com.paywise.backend.controller;

import java.util.List;
import java.util.Map;
import java.util.UUID;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.paywise.backend.dto.AddMemberRequest;
import com.paywise.backend.dto.CreateExpenseRequest;
import com.paywise.backend.dto.CreateGroupRequest;
import com.paywise.backend.dto.GroupBalanceResponse;
import com.paywise.backend.dto.GroupResponse;
import com.paywise.backend.dto.SettleUpRequest;
import com.paywise.backend.service.GroupService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/groups")
@RequiredArgsConstructor
public class GroupController {

    private final GroupService groupService;

    @PostMapping
    public ResponseEntity<GroupResponse> createGroup(
            Authentication authentication,
            @Valid @RequestBody CreateGroupRequest request) {
        return ResponseEntity.ok(groupService.createGroup(authentication.getName(), request));
    }

    @GetMapping
    public ResponseEntity<List<GroupResponse>> getMyGroups(Authentication authentication) {
        return ResponseEntity.ok(groupService.getUserGroups(authentication.getName()));
    }

    @PostMapping("/{groupId}/members")
    public ResponseEntity<GroupResponse> addMember(
            @PathVariable UUID groupId,
            Authentication authentication,
            @Valid @RequestBody AddMemberRequest request) {
        return ResponseEntity.ok(groupService.addMember(groupId, authentication.getName(), request));
    }

    @PostMapping("/{groupId}/expenses")
    public ResponseEntity<Map<String, String>> addExpense(
            @PathVariable UUID groupId,
            Authentication authentication,
            @Valid @RequestBody CreateExpenseRequest request) {
        String message = groupService.addExpense(groupId, authentication.getName(), request);
        return ResponseEntity.ok(Map.of("message", message));
    }

    @GetMapping("/{groupId}/balances")
    public ResponseEntity<List<GroupBalanceResponse>> getGroupBalances(
            @PathVariable UUID groupId,
            Authentication authentication) {
        return ResponseEntity.ok(groupService.getGroupBalances(groupId, authentication.getName()));
    }

    @PostMapping("/{groupId}/settle")
    public ResponseEntity<Map<String, String>> settleUp(
            @PathVariable UUID groupId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            Authentication authentication,
            @Valid @RequestBody SettleUpRequest request) {
        String message = groupService.settleUp(groupId, authentication.getName(), idempotencyKey, request);
        return ResponseEntity.ok(Map.of("message", message));
    }
}