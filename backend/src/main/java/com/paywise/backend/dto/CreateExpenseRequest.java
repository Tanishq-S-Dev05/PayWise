package com.paywise.backend.dto;

import java.math.BigDecimal;
import java.util.Map;

import com.paywise.backend.entity.SplitType;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import lombok.Data;

@Data
public class CreateExpenseRequest {
    @NotBlank(message = "Expense title is required")
    private String title;

    @NotNull(message = "Total amount is required")
    @DecimalMin(value = "0.01", message = "Amount must be greater than 0")
    private BigDecimal totalAmount;

    @NotNull(message = "Split type is required (EQUAL or EXACT)")
    private SplitType splitType;

    // Used only when splitType == EXACT (Key: member email, Value: exact share amount)
    private Map<String, BigDecimal> exactSplits;
}