import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:8000/api/v1',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Automatically attach JWT token from localStorage
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('paywise_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Helper to generate unique idempotency keys for wallet/settle calls
export const generateIdempotencyKey = (prefix = 'tx') => {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
};

export const createPaymentOrder = (amount) =>
  api.post('/payments/create-order', { amount: Number(amount) });

export const verifyPayment = (payload) =>
  api.post('/payments/verify', payload);

export default api;