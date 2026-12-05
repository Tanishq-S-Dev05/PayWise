package com.paywise.backend.dto;

import java.math.BigDecimal;

public record CreateOrderResponse(
        String orderId,
        BigDecimal amount,
        String currency,
        String keyId
) {}