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

  // Create group state
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  // Add member state
  const [memberEmail, setMemberEmail] = useState('');

  // Add expense state
  const [expenseDesc, setExpenseDesc] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [splitType, setSplitType] = useState('EQUAL');
  const [participantsInput, setParticipantsInput] = useState('');

  // Status banner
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
      // Endpoint may return empty if user has no groups yet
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
      let splits = [];

      if (splitType === 'EQUAL') {
        const emails = participantsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

        if (emails.length === 0) {
          setStatus({ type: 'error', message: 'Enter at least one participant email.' });
          return;
        }
        const share = Number((total / emails.length).toFixed(2));
        splits = emails.map((email) => ({ email, amount: share }));
      } else {
        // EXACT format: "tanishq@example.com:300, rahul@example.com:200"
        splits = participantsInput
          .split(',')
          .map((entry) => {
            const [email, amt] = entry.split(':').map((s) => s.trim());
            return { email, amount: parseFloat(amt) };
          })
          .filter((item) => item.email && !Number.isNaN(item.amount));

        if (splits.length === 0) {
          setStatus({
            type: 'error',
            message: 'Use format: email1@example.com:300, email2@example.com:200',
          });
          return;
        }
      }

      await api.post(`/groups/${selectedGroupId}/expenses`, {
        description: expenseDesc,
        totalAmount: total,
        splitType,
        splits,
      });

      setStatus({ type: 'success', message: `Expense "${expenseDesc}" recorded!` });
      setExpenseDesc('');
      setExpenseAmount('');
      setParticipantsInput('');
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
      await api.post(
        `/groups/${selectedGroupId}/settle`,
        {
          payeeEmail: toEmail,
          amount: Number(amount),
        },
        {
          headers: {
            'Idempotency-Key': generateIdempotencyKey('settle'),
          },
        }
      );
      setStatus({
        type: 'success',
        message: `Settled ₹${amount} with ${toEmail} via PayWise Wallet!`,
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

      {/* Group Selector + Create Group Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Select Active Group */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Users className="w-5 h-5 text-emerald-400" />
              <h2>Active Group</h2>
            </div>
            <button
              onClick={() => fetchBalances(selectedGroupId)}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
              title="Refresh Balances"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>

          {groups.length > 0 ? (
            <select
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500 mb-4"
            >
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name} (ID: {g.id})
                </option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={selectedGroupId}
              onChange={(e) => setSelectedGroupId(e.target.value)}
              placeholder="Enter Group ID (e.g. 1) or create a group →"
              className="w-full px-3.5 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500 mb-4"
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
              className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={!selectedGroupId}
              className="flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-sm font-medium rounded-xl transition cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-emerald-400" />
              <span>Add</span>
            </button>
          </form>
        </div>

        {/* Create New Group */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-4">Create New Expense Group</h2>
          <form onSubmit={handleCreateGroup} className="space-y-3">
            <input
              type="text"
              required
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Group name (e.g. Goa Trip 2026, Flatmates)"
              className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={groupDesc}
                onChange={(e) => setGroupDesc(e.target.value)}
                placeholder="Description (optional)"
                className="flex-1 px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm rounded-xl transition cursor-pointer"
              >
                Create Group
              </button>
            </div>
          </form>
        </div>
      </div>

      {/* Expense Entry + Simplified Balances Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Add Group Expense */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <div className="flex items-center gap-2 text-white font-semibold mb-4">
            <Receipt className="w-5 h-5 text-amber-400" />
            <h2>Add Group Expense</h2>
          </div>

          <form onSubmit={handleAddExpense} className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={expenseDesc}
                onChange={(e) => setExpenseDesc(e.target.value)}
                placeholder="Dinner, Cab, Hotel..."
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
              />
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={expenseAmount}
                onChange={(e) => setExpenseAmount(e.target.value)}
                placeholder="Total Amount (₹)"
                className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setSplitType('EQUAL')}
                className={`py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
                  splitType === 'EQUAL' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'
                }`}
              >
                Equal Split
              </button>
              <button
                type="button"
                onClick={() => setSplitType('EXACT')}
                className={`py-1.5 text-xs font-medium rounded-lg transition cursor-pointer ${
                  splitType === 'EXACT' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-400'
                }`}
              >
                Exact Amounts
              </button>
            </div>

            <input
              type="text"
              required
              value={participantsInput}
              onChange={(e) => setParticipantsInput(e.target.value)}
              placeholder={
                splitType === 'EQUAL'
                  ? 'Emails: tanishq@example.com, rahul@example.com'
                  : 'Exact: tanishq@example.com:300, rahul@example.com:200'
              }
              className="w-full px-3.5 py-2 bg-slate-950 border border-slate-800 rounded-xl text-sm text-white focus:outline-none focus:border-amber-500"
            />

            <button
              type="submit"
              disabled={!selectedGroupId}
              className="w-full py-2.5 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-sm rounded-xl transition cursor-pointer"
            >
              Split & Save Expense
            </button>
          </form>
        </div>

        {/* Simplified Debt Balances */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6">
          <h2 className="text-white font-semibold mb-4">Simplified Group Balances</h2>

          {balances.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              All settled up! No pending debts in this group.
            </p>
          ) : (
            <div className="space-y-3">
              {balances.map((item, idx) => {
                const debtor = item.fromEmail || item.debtorEmail || item.from;
                const creditor = item.toEmail || item.creditorEmail || item.to;
                const amt = item.amount;
                const iOwe = debtor === userEmail;

                return (
                  <div
                    key={idx}
                    className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm text-white font-medium truncate">
                        <span className="truncate">{debtor}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                        <span className="truncate text-emerald-400">{creditor}</span>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Owes <span className="text-white font-semibold">₹{Number(amt).toLocaleString('en-IN')}</span>
                      </p>
                    </div>

                    {iOwe && (
                      <button
                        onClick={() => handleSettleDebt(creditor, amt)}
                        className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs rounded-lg transition shrink-0 cursor-pointer"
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