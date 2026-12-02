package com.paywise.backend.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import lombok.Data;

@Data
public class SettleUpRequest {
    @NotBlank(message = "Receiver email is required")
    @Email(message = "Invalid email format")
    private String payToEmail;
}