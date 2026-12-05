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

  // Top-up state
  const [topupAmount, setTopupAmount] = useState('500');
  const [topupLoading, setTopupLoading] = useState(false);

  // P2P Transfer state
  const [recipientEmail, setRecipientEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferLoading, setTransferLoading] = useState(false);

  // Feedback banner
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

  // Razorpay Checkout Flow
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
      // 1. Create Razorpay order on Spring Boot backend
      const { data: orderData } = await api.post('/payments/create-order', {
        amount: amountNum,
      });

      // 2. Open Razorpay Test Mode Checkout popup
      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency,
        name: 'PayWise Wallet',
        description: 'Wallet Top-Up (Test Mode)',
        order_id: orderData.orderId,
        prefill: {
          email: userEmail,
        },
        theme: {
          color: '#10b981',
        },
        handler: async (response) => {
          try {
            // 3. Verify HMAC signature & credit wallet on backend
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
          ondismiss: () => {
            setTopupLoading(false);
          },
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

  // Atomic P2P Wallet Transfer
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
      {/* Status Banner */}
      {status.message && (
        <div
          className={`flex items-center gap-2.5 p-3.5 rounded-xl border text-sm ${
            status.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {status.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{status.message}</span>
        </div>
      )}

      {/* Top Grid: Balance + Add Money + P2P Transfer */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Balance Card */}
        <div className="bg-gradient-to-br from-emerald-950/60 via-slate-900 to-slate-900 border border-emerald-500/30 rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium uppercase tracking-wider text-emerald-400">
              Available Balance
            </span>
            <button
              onClick={fetchWalletData}
              title="Refresh Wallet"
              className="p-2 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-slate-300 transition cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          <div className="my-6">
            <div className="text-4xl font-bold text-white tracking-tight">
              ₹{Number(balance).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-slate-400 mt-1.5">
              Protected by UUID Deadlock Locking & Redis Idempotency
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-400 pt-3 border-t border-slate-800/80">
            <Wallet className="w-4 h-4 text-emerald-400" />
            <span className="truncate">{userEmail}</span>
          </div>
        </div>

        {/* Razorpay Top-Up Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-2 text-white font-semibold mb-4">
            <PlusCircle className="w-5 h-5 text-emerald-400" />
            <h2>Add Money (Razorpay)</h2>
          </div>

          <form onSubmit={handleRazorpayTopup} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Amount (INR)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={topupAmount}
                onChange={(e) => setTopupAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex gap-2">
              {['100', '500', '1000'].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setTopupAmount(preset)}
                  className="flex-1 py-1.5 text-xs font-medium bg-slate-950 hover:bg-slate-800 border border-slate-800 rounded-lg text-slate-300 transition cursor-pointer"
                >
                  +₹{preset}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={topupLoading}
              className="w-full py-2.5 px-4 bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-xl transition cursor-pointer"
            >
              {topupLoading ? 'Opening Razorpay...' : `Pay ₹${topupAmount || 0} via Razorpay`}
            </button>
          </form>
        </div>

        {/* P2P Wallet Transfer Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-2 text-white font-semibold mb-4">
            <Send className="w-5 h-5 text-sky-400" />
            <h2>Instant P2P Transfer</h2>
          </div>

          <form onSubmit={handleTransfer} className="space-y-3">
            <input
              type="email"
              required
              value={recipientEmail}
              onChange={(e) => setRecipientEmail(e.target.value)}
              placeholder="Recipient email (e.g. rahul@example.com)"
              className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-sky-500"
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
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-sky-500"
              />
              <input
                type="text"
                value={transferNote}
                onChange={(e) => setTransferNote(e.target.value)}
                placeholder="Note (optional)"
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <button
              type="submit"
              disabled={transferLoading}
              className="w-full py-2.5 px-4 bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-xl transition cursor-pointer"
            >
              {transferLoading ? 'Sending...' : 'Send Money'}
            </button>
          </form>
        </div>
      </div>

      {/* Transaction History */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
        <h3 className="text-base font-semibold text-white mb-4">Recent Ledger Transactions</h3>

        {transactions.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            No transactions yet. Top up your wallet using Razorpay Test Mode above!
          </p>
        ) : (
          <div className="divide-y divide-slate-800">
            {transactions.map((tx, idx) => {
              const isCredit =
                tx.type === 'TOPUP' ||
                tx.type === 'CREDIT' ||
                tx.receiverEmail === userEmail;

              return (
                <div
                  key={tx.id || idx}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl ${
                        isCredit
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-rose-500/10 text-rose-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-white truncate">
                        {tx.note || tx.type || 'Wallet Transaction'}
                      </p>
                      <p className="text-xs text-slate-400 truncate">
                        {tx.senderEmail && tx.receiverEmail
                          ? `${tx.senderEmail} → ${tx.receiverEmail}`
                          : tx.referenceId || tx.status || 'COMPLETED'}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-semibold ${
                        isCredit ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isCredit ? '+' : '-'}₹{Number(tx.amount).toLocaleString('en-IN')}
                    </span>
                    {tx.createdAt && (
                      <p className="text-[11px] text-slate-500">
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