package com.paywise.backend.controller;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.paywise.backend.dto.CreateOrderRequest;
import com.paywise.backend.dto.CreateOrderResponse;
import com.paywise.backend.dto.TransactionResponse;
import com.paywise.backend.dto.VerifyPaymentRequest;
import com.paywise.backend.service.RazorpayService;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/v1/payments")
@RequiredArgsConstructor
public class PaymentController {

    private final RazorpayService razorpayService;

    @PostMapping("/create-order")
    public ResponseEntity<CreateOrderResponse> createOrder(
            @Valid @RequestBody CreateOrderRequest request) {
        return ResponseEntity.ok(razorpayService.createOrder(request));
    }

    @PostMapping("/verify")
    public ResponseEntity<TransactionResponse> verifyPayment(
            Authentication authentication,
            @Valid @RequestBody VerifyPaymentRequest request) {
        return ResponseEntity.ok(
                razorpayService.verifyAndCreditWallet(authentication.getName(), request)
        );
    }
}