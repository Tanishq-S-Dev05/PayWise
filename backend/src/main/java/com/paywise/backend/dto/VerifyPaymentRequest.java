package com.paywise.backend.dto;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import java.math.BigDecimal;

public record VerifyPaymentRequest(
        @NotBlank(message = "Razorpay Order ID is required")
        String razorpayOrderId,

        @NotBlank(message = "Razorpay Payment ID is required")
        String razorpayPaymentId,

        @NotBlank(message = "Razorpay Signature is required")
        String razorpaySignature,

        @NotNull(message = "Amount is required")
        @DecimalMin(value = "1.00")
        BigDecimal amount
) {}