import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  PlusCircle,
  Send,
  Split,
  RefreshCw,
  ArrowUpRight,
  ArrowDownLeft,
  CheckCircle2,
  AlertCircle,
  TrendingUp,
  X,
  ShieldCheck,
  ReceiptText,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import api, {
  generateIdempotencyKey,
  createPaymentOrder,
  verifyPayment,
} from '../api/client';

function formatINR(value, decimals = 2) {
  const num = Number(value) || 0;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

function deriveDisplayName(email) {
  if (!email) return '';
  const localPart = email.split('@')[0] || email;
  return localPart
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function formatRelativeTime(timestamp) {
  if (!timestamp) return 'Just now';
  const parsed = new Date(timestamp);
  if (Number.isNaN(parsed.getTime())) return 'Just now';

  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - parsed.getTime()) / 1000)
  );
  if (diffSeconds < 60) return 'Just now';

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;

  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

function getStatusBadgeClasses(status) {
  const normalized = (status || 'COMPLETED').toUpperCase();
  if (normalized === 'COMPLETED' || normalized === 'SUCCESS') {
    return 'bg-[#10B981]/10 border-[#10B981]/25 text-[#10B981]';
  }
  if (normalized === 'PENDING' || normalized === 'PROCESSING') {
    return 'bg-[#F59E0B]/10 border-[#F59E0B]/25 text-[#F59E0B]';
  }
  return 'bg-rose-500/10 border-rose-500/25 text-rose-400';
}

function extractExactErrorMessage(err) {
  const data = err?.response?.data;
  if (!data) {
    return err?.message || 'Network error while reaching PayWise server.';
  }
  if (typeof data === 'string' && data.trim()) {
    return data;
  }
  if (data.message) {
    return data.message;
  }
  if (data.error && typeof data.error === 'string') {
    return data.error;
  }
  if (data.errors && typeof data.errors === 'object') {
    const fieldMessages = Object.values(data.errors).flat().join(', ');
    if (fieldMessages) return fieldMessages;
  }
  return `Request failed with status ${err.response.status}`;
}

export default function WalletSection({ userEmail, onSwitchToSplit }) {
  const [balance, setBalance] = useState(0);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);

  const [topupAmount, setTopupAmount] = useState('500');
  const [topupLoading, setTopupLoading] = useState(false);

  const [recipientEmail, setRecipientEmail] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [transferLoading, setTransferLoading] = useState(false);
  const [transferError, setTransferError] = useState('');

  const [toast, setToast] = useState({ type: '', message: '' });
  const toastTimerRef = useRef(null);

  const addMoneyInputRef = useRef(null);
  const sendMoneyInputRef = useRef(null);

  const showToast = useCallback((type, message) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast({ type: '', message: '' });
    }, 5000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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
      showToast('error', extractExactErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchWalletData();
  }, [fetchWalletData]);

  // Real weekly inflow calculated strictly from actual ledger entries (no hardcoded fake number)
  const weeklyCreditTotal = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    return transactions.reduce((sum, tx) => {
      const isTopup =
        tx.type === 'TOPUP' ||
        tx.type === 'CREDIT' ||
        (!tx.senderEmail && !tx.receiverEmail);
      const isCredit =
        isTopup ||
        (userEmail &&
          tx.receiverEmail?.toLowerCase() === userEmail.toLowerCase());
      if (!isCredit) return sum;

      const ts = tx.createdAt || tx.timestamp;
      if (ts) {
        const parsed = new Date(ts).getTime();
        if (!Number.isNaN(parsed) && parsed < sevenDaysAgo) return sum;
      }
      return sum + (Number(tx.amount) || 0);
    }, 0);
  }, [transactions, userEmail]);

  const focusAddMoneyCard = () => {
    addMoneyInputRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    addMoneyInputRef.current?.focus();
  };

  const focusSendMoneyCard = () => {
    sendMoneyInputRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    sendMoneyInputRef.current?.focus();
  };

  const handleQuickChip = (increment) => {
    const current = parseFloat(topupAmount) || 0;
    setTopupAmount(String(current + increment));
  };

  const handleRazorpayTopup = async (e) => {
    e.preventDefault();
    setToast({ type: '', message: '' });

    const amountNum = parseFloat(topupAmount);
    if (!amountNum || amountNum < 1) {
      showToast('error', 'Enter an amount of at least ₹1.');
      return;
    }

    if (!window.Razorpay) {
      showToast(
        'error',
        'Razorpay SDK not loaded. Check your internet connection and refresh.'
      );
      return;
    }

    setTopupLoading(true);
    try {
      const { data: orderData } = await createPaymentOrder(amountNum);

      const options = {
        key: orderData.keyId,
        amount: Math.round(orderData.amount * 100),
        currency: orderData.currency || 'INR',
        name: 'PayWise Wallet',
        description: 'Wallet Top-Up (Test Mode)',
        order_id: orderData.orderId,
        prefill: { email: userEmail },
        theme: { color: '#10B981' },
        handler: async (response) => {
          try {
            await verifyPayment({
              razorpayOrderId: response.razorpay_order_id,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpaySignature: response.razorpay_signature,
              amount: orderData.amount,
            });
            showToast(
              'success',
              `${formatINR(orderData.amount, 0)} added to your wallet via Razorpay!`
            );
            fetchWalletData();
          } catch (verifyErr) {
            showToast('error', extractExactErrorMessage(verifyErr));
          } finally {
            setTopupLoading(false);
          }
        },
        modal: {
          ondismiss: () => {
            setTopupLoading(false);
            showToast('error', 'Razorpay checkout was cancelled.');
          },
        },
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', (failRes) => {
        showToast(
          'error',
          failRes.error?.description || 'Razorpay payment failed.'
        );
        setTopupLoading(false);
      });
      rzp.open();
    } catch (err) {
      showToast('error', extractExactErrorMessage(err));
      setTopupLoading(false);
    }
  };

  const handleOpenTransferModal = (e) => {
    e.preventDefault();
    setTransferError('');
    setToast({ type: '', message: '' });

    const trimmedEmail = recipientEmail.trim();
    const numericAmount = parseFloat(transferAmount);

    if (!trimmedEmail) {
      const msg = 'Recipient email is required.';
      setTransferError(msg);
      showToast('error', msg);
      return;
    }
    if (!numericAmount || numericAmount <= 0) {
      const msg = 'Transfer amount must be greater than ₹0.';
      setTransferError(msg);
      showToast('error', msg);
      return;
    }

    setConfirmOpen(true);
  };

  const handleConfirmTransfer = async () => {
    setTransferError('');
    setTransferLoading(true);

    const trimmedEmail = recipientEmail.trim();
    const numericAmount = parseFloat(transferAmount);
    const finalNote = transferNote.trim() || 'P2P Transfer';

    try {
      await api.post(
        '/wallet/transfer',
        {
          recipientEmail: trimmedEmail,
          amount: numericAmount,
          note: finalNote,
        },
        {
          headers: {
            'Idempotency-Key': generateIdempotencyKey('p2p'),
          },
        }
      );

      setConfirmOpen(false);
      showToast(
        'success',
        `Sent ${formatINR(numericAmount, 2)} to ${deriveDisplayName(trimmedEmail)}`
      );
      setRecipientEmail('');
      setTransferAmount('');
      setTransferNote('');
      fetchWalletData();
    } catch (err) {
      const exactMessage = extractExactErrorMessage(err);
      setTransferError(exactMessage);
      showToast('error', exactMessage);
    } finally {
      setTransferLoading(false);
    }
  };

  const trimmedRecipient = recipientEmail.trim();
  const recipientDisplayName = deriveDisplayName(trimmedRecipient);
  const parsedTransferAmount = parseFloat(transferAmount) || 0;
  const displayTransferNote = transferNote.trim() || 'P2P Transfer';

  return (
    <div className="space-y-6">
      {/* Floating Toast Notification */}
      {toast.message && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed top-5 right-5 z-50 flex items-center gap-3 max-w-sm px-4 py-3.5 rounded-xl border shadow-2xl backdrop-blur-md text-sm transition-all ${
            toast.type === 'success'
              ? 'bg-[#0F172A]/95 border-[#10B981]/40 text-[#10B981]'
              : 'bg-[#0F172A]/95 border-rose-500/40 text-rose-300'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#10B981]" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
          )}
          <span className="tabular-amount flex-1 leading-snug">
            {toast.message}
          </span>
          <button
            type="button"
            onClick={() => setToast({ type: '', message: '' })}
            aria-label="Dismiss notification"
            className="text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Balance Hero Card */}
      <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span className="text-xs font-medium uppercase tracking-wider text-[#94A3B8]">
              Available Balance
            </span>

            {loading ? (
              <div className="mt-2 space-y-3 animate-pulse">
                <div className="h-11 sm:h-12 w-52 rounded-xl bg-white/[0.08]" />
                <div className="h-6 w-44 rounded-full bg-white/[0.05]" />
              </div>
            ) : (
              <>
                <div className="font-display-balance text-4xl sm:text-5xl font-bold text-[#F1F5F9] tracking-tight mt-2 truncate">
                  {formatINR(balance, 2)}
                </div>

                <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#10B981]/10 border border-[#10B981]/20 text-xs font-medium text-[#10B981] tabular-amount">
                  <TrendingUp className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {weeklyCreditTotal > 0
                      ? `+${formatINR(weeklyCreditTotal, 0)} added this week`
                      : 'Ready for instant top-up & P2P'}
                  </span>
                </div>
              </>
            )}
          </div>

          <button
            onClick={fetchWalletData}
            title="Refresh Balance"
            aria-label="Refresh Balance"
            className="p-2.5 rounded-xl bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer shrink-0"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Quick Actions Row: Add Money (Emerald) / Send (Sky) / Split (Amber) */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-6 pt-6 border-t border-white/[0.06]">
          <button
            type="button"
            onClick={focusAddMoneyCard}
            className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-xl bg-[#10B981] hover:bg-[#10B981]/90 text-[#080D18] font-semibold text-xs sm:text-sm whitespace-nowrap transition cursor-pointer"
          >
            <PlusCircle className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Add Money</span>
          </button>

          <button
            type="button"
            onClick={focusSendMoneyCard}
            className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-xl bg-[#0EA5E9] hover:bg-[#0EA5E9]/90 text-[#080D18] font-semibold text-xs sm:text-sm whitespace-nowrap transition cursor-pointer"
          >
            <Send className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Send</span>
          </button>

          <button
            type="button"
            onClick={() => onSwitchToSplit?.()}
            className="flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-2 sm:px-3 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] font-semibold text-xs sm:text-sm whitespace-nowrap transition cursor-pointer"
          >
            <Split className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
            <span>Split</span>
          </button>
        </div>
      </div>

      {/* Action Forms Row: Add Money (Emerald) + Send Money (Sky) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add Money (Razorpay) Card — Emerald (#10B981) Accent */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold">
              <PlusCircle className="w-5 h-5 text-[#10B981] shrink-0" />
              <h2>Add Money (Razorpay)</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#10B981]/10 border border-[#10B981]/20 text-[#10B981]">
              Test Mode
            </span>
          </div>

          <form onSubmit={handleRazorpayTopup} className="space-y-4">
            <div>
              <label
                htmlFor="topup-amount-input"
                className="block text-xs text-[#94A3B8] mb-1.5"
              >
                Amount (INR)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-semibold text-[#94A3B8]">
                  ₹
                </span>
                <input
                  id="topup-amount-input"
                  ref={addMoneyInputRef}
                  type="number"
                  min="1"
                  step="1"
                  required
                  placeholder="Enter amount"
                  value={topupAmount}
                  onChange={(e) => setTopupAmount(e.target.value)}
                  className="w-full pl-8 pr-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] tabular-amount focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            {/* Quick Chips: +₹100 / +₹500 / +₹1000 */}
            <div className="grid grid-cols-3 gap-2">
              {[100, 500, 1000].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => handleQuickChip(preset)}
                  className="py-1.5 text-xs font-medium bg-[#080D18] hover:bg-[#10B981]/10 border border-white/[0.06] hover:border-[#10B981]/30 rounded-lg text-[#94A3B8] hover:text-[#10B981] tabular-amount transition cursor-pointer"
                >
                  +{formatINR(preset, 0)}
                </button>
              ))}
            </div>

            <button
              type="submit"
              disabled={topupLoading}
              className="w-full py-2.5 px-4 bg-[#10B981] hover:bg-[#10B981]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer"
            >
              {topupLoading ? 'Opening Razorpay...' : 'Pay via Razorpay'}
            </button>
          </form>
        </div>

        {/* Instant P2P Transfer Card — Sky (#0EA5E9) Accent */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold">
              <Send className="w-5 h-5 text-[#0EA5E9] shrink-0" />
              <h2>Instant P2P Transfer</h2>
            </div>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#0EA5E9]/10 border border-[#0EA5E9]/20 text-[#0EA5E9]">
              Zero Fee
            </span>
          </div>

          <form onSubmit={handleOpenTransferModal} className="space-y-3.5">
            <div>
              <label
                htmlFor="p2p-recipient-input"
                className="block text-xs text-[#94A3B8] mb-1.5"
              >
                Recipient Email
              </label>
              <input
                id="p2p-recipient-input"
                ref={sendMoneyInputRef}
                type="email"
                required
                value={recipientEmail}
                onChange={(e) => {
                  setRecipientEmail(e.target.value);
                  if (transferError) setTransferError('');
                }}
                placeholder="Recipient email"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#0EA5E9]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="p2p-amount-input"
                  className="block text-xs text-[#94A3B8] mb-1.5"
                >
                  Amount (INR)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-semibold text-[#94A3B8]">
                    ₹
                  </span>
                  <input
                    id="p2p-amount-input"
                    type="number"
                    min="1"
                    step="0.01"
                    required
                    value={transferAmount}
                    onChange={(e) => {
                      setTransferAmount(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    placeholder="0.00"
                    className="w-full pl-8 pr-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] tabular-amount focus:outline-none focus:border-[#0EA5E9]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="p2p-note-input"
                  className="block text-xs text-[#94A3B8] mb-1.5"
                >
                  Note (Optional)
                </label>
                <input
                  id="p2p-note-input"
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Dinner, rent, cab..."
                  className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#0EA5E9]"
                />
              </div>
            </div>

            {transferError && !confirmOpen && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
                <span>{transferError}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={transferLoading}
              className="w-full py-2.5 px-4 bg-[#0EA5E9] hover:bg-[#0EA5E9]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer mt-1"
            >
              Send Money
            </button>
          </form>
        </div>
      </div>

      {/* Confirm P2P Transfer Modal (shadcn Dialog) */}
      <Dialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!transferLoading) {
            setConfirmOpen(open);
            if (!open) setTransferError('');
          }
        }}
      >
        <DialogContent className="bg-[#0F172A] border border-white/[0.08] text-[#F1F5F9] sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-lg font-semibold text-[#F1F5F9]">
              <ShieldCheck className="w-5 h-5 text-[#0EA5E9]" />
              Confirm P2P Transfer
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Review recipient details carefully before transferring from your
              PayWise wallet.
            </DialogDescription>
          </DialogHeader>

          <div className="my-2 rounded-xl border border-white/[0.06] bg-[#080D18] p-4 space-y-3">
            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-[#94A3B8]">Recipient Name</span>
              <span className="text-sm font-semibold text-[#F1F5F9] text-right">
                {recipientDisplayName}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-[#94A3B8]">Recipient Email</span>
              <span className="text-xs font-medium text-[#CBD5E1] truncate max-w-[220px]">
                {trimmedRecipient}
              </span>
            </div>

            <div className="border-t border-white/[0.06] pt-3 flex items-center justify-between gap-4">
              <span className="text-xs text-[#94A3B8]">Transfer Amount</span>
              <span className="font-display-balance text-xl font-bold text-[#0EA5E9] tabular-amount">
                {formatINR(parsedTransferAmount, 2)}
              </span>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-xs text-[#94A3B8]">Note</span>
              <span className="text-xs text-[#F1F5F9] truncate max-w-[220px]">
                {displayTransferNote}
              </span>
            </div>
          </div>

          {transferError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              <span>{transferError}</span>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-2 pt-2">
            <button
              type="button"
              disabled={transferLoading}
              onClick={() => {
                setConfirmOpen(false);
                setTransferError('');
              }}
              className="px-4 py-2.5 rounded-xl border border-white/[0.08] bg-[#080D18] hover:bg-white/[0.04] text-xs sm:text-sm font-medium text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={transferLoading}
              onClick={handleConfirmTransfer}
              className="px-5 py-2.5 rounded-xl bg-[#0EA5E9] hover:bg-[#0EA5E9]/90 text-[#080D18] text-xs sm:text-sm font-semibold transition cursor-pointer disabled:opacity-50"
            >
              {transferLoading ? 'Transferring...' : 'Confirm & Send'}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recent Ledger Transactions */}
      <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6">
        <div className="flex items-center justify-between gap-4 mb-4">
          <h3 className="text-base font-semibold text-[#F1F5F9]">
            Recent Ledger Transactions
          </h3>
          {!loading && transactions.length > 0 && (
            <span className="text-xs text-[#94A3B8] tabular-amount">
              {transactions.length}{' '}
              {transactions.length === 1 ? 'entry' : 'entries'}
            </span>
          )}
        </div>

        {/* Skeleton Loading Rows */}
        {loading ? (
          <div
            aria-busy="true"
            aria-label="Loading ledger transactions"
            className="divide-y divide-white/[0.06]"
          >
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="py-3.5 flex items-center justify-between gap-4 animate-pulse"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-full bg-white/[0.06] shrink-0" />
                  <div className="space-y-2 flex-1 max-w-xs">
                    <div className="h-3.5 w-36 rounded-md bg-white/[0.08]" />
                    <div className="h-3 w-48 rounded-md bg-white/[0.04]" />
                  </div>
                </div>
                <div className="flex flex-col items-end gap-2 shrink-0">
                  <div className="h-3.5 w-20 rounded-md bg-white/[0.08]" />
                  <div className="h-4 w-16 rounded-full bg-white/[0.05]" />
                </div>
              </div>
            ))}
          </div>
        ) : transactions.length === 0 ? (
          /* Empty State with CTA Button */
          <div className="py-10 px-4 text-center rounded-xl border border-dashed border-white/[0.08] bg-[#080D18]/60">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-white/[0.08] bg-[#0F172A] text-[#94A3B8]">
              <ReceiptText className="w-5 h-5 text-[#10B981]" />
            </div>
            <h4 className="text-sm font-semibold text-[#F1F5F9]">
              Your ledger is empty
            </h4>
            <p className="mt-1 max-w-sm mx-auto text-xs text-[#94A3B8]">
              Add money via Razorpay Test Mode or send an instant P2P transfer to
              see your real-time ledger entries here.
            </p>
            <button
              type="button"
              onClick={focusAddMoneyCard}
              className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#10B981] hover:bg-[#10B981]/90 px-4 py-2 text-xs font-semibold text-[#080D18] transition cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Add Money</span>
            </button>
          </div>
        ) : (
          /* Transaction Rows */
          <div className="divide-y divide-white/[0.06]">
            {transactions.map((tx, idx) => {
              const isTopup =
                tx.type === 'TOPUP' ||
                tx.type === 'CREDIT' ||
                (!tx.senderEmail && !tx.receiverEmail);
              const isCredit =
                isTopup ||
                (userEmail &&
                  tx.receiverEmail?.toLowerCase() === userEmail.toLowerCase());

              const counterpartyEmail = isCredit
                ? tx.senderEmail
                : tx.receiverEmail;
              const personOrSourceName = isTopup
                ? 'Razorpay Wallet Top-Up'
                : deriveDisplayName(counterpartyEmail) || 'PayWise User';

              const noteLabel =
                tx.note ||
                (isTopup
                  ? 'Wallet Top-Up'
                  : isCredit
                    ? 'Received P2P'
                    : 'Sent P2P');
              const relativeTime = formatRelativeTime(
                tx.createdAt || tx.timestamp
              );
              const statusText = (tx.status || 'COMPLETED').toUpperCase();

              return (
                <div
                  key={tx.id || idx}
                  className="py-3.5 flex items-center justify-between gap-4 min-w-0"
                >
                  {/* Left: Icon Circle + Name + Note & Relative Time */}
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-full flex items-center justify-center border shrink-0 ${
                        isCredit
                          ? 'bg-[#10B981]/10 border-[#10B981]/25 text-[#10B981]'
                          : 'bg-rose-500/10 border-rose-500/25 text-rose-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#F1F5F9] truncate">
                        {personOrSourceName}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                        <span>{noteLabel}</span>
                        <span className="mx-1.5 text-white/20">•</span>
                        <span className="tabular-amount">{relativeTime}</span>
                      </p>
                    </div>
                  </div>

                  {/* Right: Green (+)/Red (-) Amount + Status Badge */}
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span
                      className={`text-sm font-bold tabular-amount ${
                        isCredit ? 'text-[#10B981]' : 'text-rose-400'
                      }`}
                    >
                      {isCredit ? '+' : '-'}
                      {formatINR(tx.amount, 2)}
                    </span>

                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10px] font-semibold tracking-wide ${getStatusBadgeClasses(
                        statusText
                      )}`}
                    >
                      {statusText}
                    </span>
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