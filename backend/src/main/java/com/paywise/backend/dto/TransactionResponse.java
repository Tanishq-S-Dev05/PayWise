package com.paywise.backend.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

import com.paywise.backend.entity.TransactionType;

public record TransactionResponse(
        UUID transactionId,
        TransactionType type,
        BigDecimal amount,
        BigDecimal updatedBalance,
        String note,
        LocalDateTime createdAt
) {}