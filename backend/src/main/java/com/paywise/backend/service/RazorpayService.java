package com.paywise.backend.service;

import com.paywise.backend.dto.CreateOrderRequest;
import com.paywise.backend.dto.CreateOrderResponse;
import com.paywise.backend.dto.TopupRequest;
import com.paywise.backend.dto.TransactionResponse;
import com.paywise.backend.dto.VerifyPaymentRequest;
import com.razorpay.Order;
import com.razorpay.RazorpayClient;
import com.razorpay.Utils;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import org.json.JSONObject;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class RazorpayService {

    @Value("${razorpay.key-id}")
    private String keyId;

    @Value("${razorpay.key-secret}")
    private String keySecret;

    private final WalletService walletService;
    private RazorpayClient razorpayClient;

    @PostConstruct
    public void init() throws Exception {
        this.razorpayClient = new RazorpayClient(keyId, keySecret);
    }

    public CreateOrderResponse createOrder(CreateOrderRequest request) {
        try {
            // Razorpay expects amount in paise (₹1 = 100 paise)
            long amountInPaise = request.amount()
                    .multiply(BigDecimal.valueOf(100))
                    .longValueExact();

            JSONObject orderRequest = new JSONObject();
            orderRequest.put("amount", amountInPaise);
            orderRequest.put("currency", "INR");
            orderRequest.put("receipt", "rcpt_" + UUID.randomUUID().toString().substring(0, 8));

            Order order = razorpayClient.orders.create(orderRequest);

            return new CreateOrderResponse(
                    order.get("id"),
                    request.amount(),
                    "INR",
                    keyId
            );
        } catch (Exception e) {
            throw new RuntimeException("Failed to create Razorpay order: " + e.getMessage(), e);
        }
    }

    public TransactionResponse verifyAndCreditWallet(String userEmail, VerifyPaymentRequest request) {
        try {
            JSONObject options = new JSONObject();
            options.put("razorpay_order_id", request.razorpayOrderId());
            options.put("razorpay_payment_id", request.razorpayPaymentId());
            options.put("razorpay_signature", request.razorpaySignature());

            boolean isValid = Utils.verifyPaymentSignature(options, keySecret);
            if (!isValid) {
                throw new IllegalArgumentException("Invalid Razorpay payment signature");
            }

            // Use razorpayPaymentId as idempotency key to prevent duplicate wallet top-ups
            TopupRequest topupReq = new TopupRequest(
                    request.amount(),
                    "Razorpay Top-up (" + request.razorpayPaymentId() + ")"
            );

            return walletService.topUp(userEmail, topupReq, request.razorpayPaymentId());
        } catch (IllegalArgumentException e) {
            throw e;
        } catch (Exception e) {
            throw new RuntimeException("Payment verification failed: " + e.getMessage(), e);
        }
    }
}