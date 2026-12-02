package com.paywise.backend.repository;

import java.util.List;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;

import com.paywise.backend.entity.ExpenseSplit;

public interface ExpenseSplitRepository extends JpaRepository<ExpenseSplit, UUID> {
    List<ExpenseSplit> findByExpenseId(UUID expenseId);
    List<ExpenseSplit> findByExpenseGroupIdAndSettledFalse(UUID groupId);
    List<ExpenseSplit> findByExpenseGroupIdAndUserIdAndSettledFalse(UUID groupId, UUID userId);
}