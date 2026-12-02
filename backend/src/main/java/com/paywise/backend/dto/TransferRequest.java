package com.paywise.backend.dto;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record TransferRequest(
        @Email @NotBlank String receiverEmail,
        @NotNull @DecimalMin("1.00") BigDecimal amount,
        String note
) {}