import { useState, useEffect, useCallback } from 'react';
import {
  Wallet,
  PlusCircle,
  Send,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api, { generateIdempotencyKey } from '../api/client';

export default function WalletSection({ userEmail }) {
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [topupAmount, setTopupAmount] = useState('500');
  const [topupLoading, setTopupLoading] = useState(false);

  const [recipientEmail, setRecipientEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);

  const [status, setStatus] = useState({ type: '', message: '' });

  const fetchWalletData = useCallback(async () => {
    setLoading(true);
    try {
      const [balRes, txRes] = await Promise.all([
        api.get('/wallet/balance'),
        api.get('/wallet/transactions'),
      ]);
      setBalance(balRes.data.balance ?? 0);
      setTransactions(Array.isArray(txRes.data) ? txRes.data : []);
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to load wallet data.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  const handleRazorpayTopup = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });

    const amountNum = parseFloat(topupAmount);
    if (!amountNum || amountNum < 1) {
      setStatus({ type: 'error', message: 'Enter an amount of at least ₹1.' });
      return;
    }

    if (!window.Razorpay) {
      setStatus({
        type: 'error',
        message: 'Razorpay SDK not loaded. Check your internet connection and refresh.',
      });
      return;
    }

    setTopupLoading(true);
    try {
      const { data: orderData } = await api.post('/payments/create-order', {
        amount: amountNum,
      });

      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency,
        name: 'PayWise Wallet',
        description: 'Wallet Top-Up (Test Mode)',
        order_id: orderData.orderId,
        prefill: { email: userEmail },
        theme: { color: '#10B981' },
        handler: async (response) => {
          try {
            await api.post('/payments/verify', {
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              amount: orderData.amount,
            });
            setStatus({
              type: 'success',
              message: `₹${orderData.amount} added to your wallet via Razorpay!`,
            });
            fetchWalletData();
          } catch (verifyErr) {
            setStatus({
              type: 'error',
              message:
                verifyErr.response?.data?.message ||
                'Payment signature verification failed.',
            });
          } finally {
            setTopupLoading(false);
          }
        },
        modal: {
          ondismiss: () => setTopupLoading(false),
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failRes) => {
        setStatus({
          type: 'error',
          message: failRes.error?.description || 'Razorpay payment failed.',
        });
        setTopupLoading(false);
      });
      rzp.open();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Could not initiate Razorpay order.',
      });
      setTopupLoading(false);
    }
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });
    setTransferLoading(true);

    try {
      await api.post(
        '/wallet/transfer',
        {
          recipientEmail,
          amount: parseFloat(transferAmount),
          note: transferNote || 'P2P Transfer',
        },
        {
          headers: {
            'Idempotency-Key': generateIdempotencyKey('p2p'),
          },
        }
      );
      setStatus({
        type: 'success',
        message: `Sent ₹${transferAmount} to ${recipientEmail}`,
      });
      setRecipientEmail('');
      setTransferAmount('');
      setTransferNote('');
      fetchWalletData();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Transfer failed. Check balance or recipient email.',
      });
    } finally {
      setTransferLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Banner (Emerald reserved for success) */}
      {status.message && (
        <div
          className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-sm ${
            status.type === 'success'
              ? 'bg-[#10B981]/10 border-[#10B981]/30 text-[#10B981]'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span className="tabular-amount">{status.message}</span>
        </div>
      )}

      {/* Top Grid: Balance + Add Money (Emerald) + Send Money (Sky) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Balance Card */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 flex flex-col justify-between min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
              Available Balance
            </span>
            <button
              onClick={fetchWalletData}
              title="Refresh Wallet"
              className="p-2 rounded-lg bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="my-6 min-w-0">
            <div className="font-display-balance text-3xl sm:text-4xl font-bold text-[#F1F5F9] tracking-tight truncate">
              ₹{Number(balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-[#94A3B8] mt-1.5">
              UUID Deadlock Locking &amp; Redis Idempotency Active
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-[#94A3B8] pt-3 border-t border-white/[0.06] min-w-0">
            <Wallet className="w-4 h-4 text-[#94A3B8] shrink-0" />
            <span className="truncate">{userEmail}</span>
          </div>
        </div>

        {/* Add Money Card — Emerald (#10B981) Accent */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold mb-4">
            <PlusCircle className="w-5 h-5 text-[#10B981] shrink-0" />
            <h2>Add Money (Razorpay)</h2>
          </div>

          <form onSubmit={handleRazorpayTopup} className="space-y-4">
            <div>
              <label className="block text-xs text-[#94A3B8] mb-1.5">Amount (INR)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] tabular-amount focus:outline-none focus:border-[#10B981]"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              {['100', '500', '1000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopupAmount(preset)}
                  className="py-1.5 text-xs font-medium bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] rounded-lg text-[#94A3B8] hover:text-[#F1F5F9] tabular-amount transition cursor-pointer"
                >
                  +₹{preset}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={topupLoading}
              className="w-full py-2.5 px-4 bg-[#10B981] hover:bg-[#10B981]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl tabular-amount transition cursor-pointer"
            >
              {topupLoading ? 'Opening Razorpay...' : `Add ₹${topupAmount || 0} via Razorpay`}
            </button>
          </form>
        </div>

        {/* Instant P2P Transfer Card — Sky (#0EA5E9) Accent */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold mb-4">
            <Send className="w-5 h-5 text-[#0EA5E9] shrink-0" />
            <h2>Send Money (P2P)</h2>
          </div>

          <form onSubmit={handleTransfer} className="space-y-3">
            <input
              type="email"
              required
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Recipient email (e.g. rahul@example.com)"
              className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#0EA5E9]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
                placeholder="Amount (₹)"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] tabular-amount focus:outline-none focus:border-[#0EA5E9]"
              />
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Note (optional)"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <button
              type="submit"
              disabled={transferLoading}
              className="w-full py-2.5 px-4 bg-[#0EA5E9] hover:bg-[#0EA5E9]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer mt-1"
            >
              {transferLoading ? 'Sending...' : 'Send Money'}
            </button>
          </form>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6">
        <h3 className="text-base font-semibold text-[#F1F5F9] mb-4">Recent Ledger Transactions</h3>

        {transactions.length === 0 ? (
          <p className="text-sm text-[#94A3B8] py-6 text-center">
            No transactions yet. Top up your wallet using Razorpay Test Mode above.
          </p>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {transactions.map((tx, idx) => {
              const isCredit =
                tx.type === 'TOPUP' ||
                tx.type === 'CREDIT' ||
                tx.receiverEmail === userEmail;

              return (
                <div
                  key={tx.id || idx}
                  className="py-3.5 flex items-center justify-between gap-4 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl border border-white/[0.06] shrink-0 ${
                        isCredit
                          ? 'bg-[#10B981]/10 text-[#10B981]'
                          : 'bg-[#080D18] text-[#94A3B8]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F1F5F9] truncate">
                        {tx.note || tx.type || 'Wallet Transaction'}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate">
                        {tx.senderEmail && tx.receiverEmail
                          ? `${tx.senderEmail} → ${tx.receiverEmail}`
                          : tx.referenceId || tx.status || 'COMPLETED'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-amount ${
                        isCredit ? 'text-[#10B981]' : 'text-[#F1F5F9]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}₹{Number(tx.amount).toLocaleString('en-IN')}
                    </span>
                    {tx.createdAt && (
                      <p className="text-[11px] text-[#94A3B8] tabular-amount">
                        {new Date(tx.createdAt).toLocaleString()}
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}