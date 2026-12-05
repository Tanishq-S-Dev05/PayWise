import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  UserPlus,
  Receipt,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import api, { generateIdempotencyKey } from '../api/client';

export default function GroupSection({ userEmail }) {
  const [groups, setGroups] = useState([]);
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [balances, setBalances] = useState([]);
  const [loading, setLoading] = useState(false);

  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [memberEmail, setMemberEmail] = useState('');

  const [expenseTitle, setExpenseTitle] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [splitType, setSplitType] = useState('EQUAL');
  const [exactSplitsInput, setExactSplitsInput] = useState('');

  const [status, setStatus] = useState({ type: '', message: '' });

  const fetchGroups = useCallback(async () => {
    try {
      const { data } = await api.get('/groups');
      const list = Array.isArray(data) ? data : [];
      setGroups(list);
      if (list.length > 0 && !selectedGroupId) {
        setSelectedGroupId(String(list[0].id));
      }
    } catch {
      // No groups yet
    }
  }, [selectedGroupId]);

  const fetchBalances = useCallback(async (gid) => {
    if (!gid) return;
    setLoading(true);
    try {
      const { data } = await api.get(`/groups/${gid}/balances`);
      setBalances(Array.isArray(data) ? data : []);
    } catch (err) {
      setBalances([]);
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Could not load group balances.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  useEffect(() => {
    if (selectedGroupId) {
      fetchBalances(selectedGroupId);
    }
  }, [selectedGroupId, fetchBalances]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setStatus({ type: '', message: '' });
    try {
      const { data } = await api.post('/groups', {
        name: groupName,
        description: groupDesc,
      });
      setStatus({ type: 'success', message: `Group "${data.name}" created!` });
      setGroupName('');
      setGroupDesc('');
      await fetchGroups();
      if (data.id) setSelectedGroupId(String(data.id));
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to create group.',
      });
    }
  };

  const handleAddMember = async (e) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    setStatus({ type: '', message: '' });

    try {
      await api.post(`/groups/${selectedGroupId}/members`, {
        email: memberEmail.trim(),
      });
      setStatus({ type: 'success', message: `Added ${memberEmail} to group.` });
      setMemberEmail('');
      fetchGroups();
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to add member. Ensure user is registered.',
      });
    }
  };

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    setStatus({ type: '', message: '' });

    try {
      const total = parseFloat(expenseAmount);
      const payload = {
        title: expenseTitle.trim(),
        totalAmount: total,
        splitType,
      };

      if (splitType === 'EXACT') {
        const exactSplits = {};
        exactSplitsInput.split(',').forEach((entry) => {
          const [email, amt] = entry.split(':').map((s) => s.trim());
          if (email && !Number.isNaN(parseFloat(amt))) {
            exactSplits[email] = parseFloat(amt);
          }
        });

        if (Object.keys(exactSplits).length === 0) {
          setStatus({
            type: 'error',
            message: 'Use format: tanishq@example.com:700, rahul@example.com:300',
          });
          return;
        }
        payload.exactSplits = exactSplits;
      }

      const { data } = await api.post(`/groups/${selectedGroupId}/expenses`, payload);

      setStatus({
        type: 'success',
        message: data?.message || `Expense "${expenseTitle}" recorded!`,
      });
      setExpenseTitle('');
      setExpenseAmount('');
      setExactSplitsInput('');
      fetchBalances(selectedGroupId);
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Failed to add expense.',
      });
    }
  };

  const handleSettleDebt = async (toEmail, amount) => {
    if (!selectedGroupId) return;
    setStatus({ type: '', message: '' });

    try {
      const { data } = await api.post(
        `/groups/${selectedGroupId}/settle`,
        { payToEmail: toEmail },
        {
          headers: {
            'Idempotency-Key': generateIdempotencyKey('settle'),
          },
        }
      );
      setStatus({
        type: 'success',
        message: data?.message || `Settled ₹${amount} with ${toEmail} via PayWise Wallet!`,
      });
      fetchBalances(selectedGroupId);
    } catch (err) {
      setStatus({
        type: 'error',
        message: err.response?.data?.message || 'Settlement failed. Check wallet balance.',
      });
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

      {/* Group Selector + Create Group Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Select Active Group */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold">
              <Users className="w-5 h-5 text-[#94A3B8] shrink-0" />
              <h2>Active Group</h2>
            </div>
            <button
              onClick={() => fetchBalances(selectedGroupId)}
              className="p-2 rounded-lg bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer shrink-0"
              title="Refresh Balances"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {groups.length > 0 ? (
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] focus:outline-none focus:border-white/20 mb-4"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} ({g.id})
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              placeholder="Enter Group ID or create a group →"
              className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20 mb-4"
            />
          )}

          {/* Add Member Form */}
          <form onSubmit={handleAddMember} className="flex gap-2">
            <input
              type="email"
              required
              value={memberEmail}
              onChange={(e) => setMemberEmail(e.target.value)}
              placeholder="Add member email (e.g. rahul@example.com)"
              className="flex-1 min-w-0 px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
            />
            <button
              type="submit"
              disabled={!selectedGroupId}
              className="flex items-center gap-1.5 px-4 py-2 bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] disabled:opacity-50 text-[#F1F5F9] text-sm font-medium rounded-xl transition cursor-pointer shrink-0"
            >
              <UserPlus className="w-4 h-4 text-[#94A3B8]" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Create New Group */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <h2 className="text-[#F1F5F9] font-semibold mb-4">Create New Expense Group</h2>
          <form onSubmit={handleCreateGroup} className="space-y-3">
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Goa Trip 2026, Flatmates)"
              className="w-full px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Description (optional)"
                className="flex-1 min-w-0 px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-[#F1F5F9] hover:bg-[#F1F5F9]/90 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer shrink-0"
              >
                Create Group
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Expense Entry + Simplified Balances Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add Group Expense — Amber (#F59E0B) Accent */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold mb-4">
            <Receipt className="w-5 h-5 text-[#F59E0B] shrink-0" />
            <h2>Add Group Expense</h2>
          </div>

          <form onSubmit={handleAddExpense} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={expenseTitle}
                onChange={(e) => setExpenseTitle(e.target.value)}
                placeholder="Dinner, Cab, Hotel..."
                className="w-full px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
              />
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="Total Amount (₹)"
                className="w-full px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] tabular-amount focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div className="grid grid-cols-2 bg-[#080D18] p-1 rounded-xl border border-white/[0.06]">
              <button
                type="button"
                onClick={() => setSplitType('EQUAL')}
                className={`py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
                  splitType === 'EQUAL'
                    ? 'bg-[#F59E0B] text-[#080D18] font-semibold'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                Equal Split (All Members)
              </button>
              <button
                type="button"
                onClick={() => setSplitType('EXACT')}
                className={`py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
                  splitType === 'EXACT'
                    ? 'bg-[#F59E0B] text-[#080D18] font-semibold'
                    : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                }`}
              >
                Exact Amounts
              </button>
            </div>

            {splitType === 'EXACT' ? (
              <input
                type="text"
                required
                value={exactSplitsInput}
                onChange={(e) => setExactSplitsInput(e.target.value)}
                placeholder="Exact: tanishq@example.com:700, rahul@example.com:300"
                className="w-full px-3.5 py-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] tabular-amount focus:outline-none focus:border-[#F59E0B]"
              />
            ) : (
              <p className="text-xs text-[#94A3B8] px-1">
                Splits equally among all current members of the selected group.
              </p>
            )}

            <button
              type="submit"
              disabled={!selectedGroupId}
              className="w-full py-2.5 px-4 bg-[#F59E0B] hover:bg-[#F59E0B]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer"
            >
              Split &amp; Save Expense
            </button>
          </form>
        </div>

        {/* Simplified Debt Balances — Amber (#F59E0B) Settle Action */}
        <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
          <h2 className="text-[#F1F5F9] font-semibold mb-4">Simplified Group Balances</h2>

          {balances.length === 0 ? (
            <p className="text-sm text-[#94A3B8] py-8 text-center">
              All settled up! No pending debts in this group.
            </p>
          ) : (
            <div className="space-y-3">
              {balances.map((item, idx) => {
                const debtor = item.fromEmail || item.debtorEmail || item.from;
                const creditor = item.toEmail || item.creditorEmail || item.to;
                const amt = item.amountOwed ?? item.amount ?? 0;
                const iOwe = debtor === userEmail;

                return (
                  <div
                    key={idx}
                    className="p-3.5 bg-[#080D18] border border-white/[0.06] rounded-xl flex items-center justify-between gap-3 min-w-0"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm text-[#F1F5F9] font-medium truncate">
                        <span className="truncate">{debtor}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-[#94A3B8] shrink-0" />
                        <span className="truncate text-[#F1F5F9]">{creditor}</span>
                      </div>
                      <p className="text-xs text-[#94A3B8] mt-0.5 tabular-amount">
                        Owes{' '}
                        <span className="text-[#F1F5F9] font-semibold tabular-amount">
                          ₹{Number(amt).toLocaleString('en-IN')}
                        </span>
                      </p>
                    </div>

                    {iOwe && (
                      <button
                        onClick={() => handleSettleDebt(creditor, amt)}
                        className="px-3 py-1.5 bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] font-semibold text-xs rounded-lg transition shrink-0 cursor-pointer"
                      >
                        Settle via Wallet
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}