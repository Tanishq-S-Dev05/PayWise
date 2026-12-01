package com.paywise.backend.dto;

import java.math.BigDecimal;
import java.util.UUID;

public record AuthResponse(
        String token,
        UUID userId,
        String fullName,
        String email,
        BigDecimal walletBalance
) {}