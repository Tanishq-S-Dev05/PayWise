package com.paywise.backend.service;

import java.time.Duration;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class IdempotencyService {

    private final StringRedisTemplate redisTemplate;

    public boolean acquireLock(String key) {
        Boolean acquired = redisTemplate.opsForValue()
                .setIfAbsent("idem:" + key, "PROCESSING", Duration.ofMinutes(10));
        return Boolean.TRUE.equals(acquired);
    }

    public void markCompleted(String key, String transactionId) {
        redisTemplate.opsForValue()
                .set("idem:" + key, transactionId, Duration.ofHours(24));
    }

    public void releaseLock(String key) {
        redisTemplate.delete("idem:" + key);
    }
}