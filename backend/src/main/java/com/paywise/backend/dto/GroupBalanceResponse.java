package com.paywise.backend.dto;

import lombok.Builder;
import lombok.Data;

import java.math.BigDecimal;

@Data
@Builder
public class GroupBalanceResponse {
    private String fromEmail;
    private String toEmail;
    private BigDecimal amountOwed;
}