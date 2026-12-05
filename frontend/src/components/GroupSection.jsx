import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  Plus,
  Receipt,
  Scale,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  RefreshCw,
  X,
  FolderOpen,
  UserPlus,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import api, { generateIdempotencyKey } from '../api/client';

function formatRs(value, decimals = 0) {
  const num = Number(value) || 0;
  const hasDecimals = num % 1 !== 0;
  const digits = hasDecimals ? 2 : decimals;
  return `Rs.${num.toLocaleString('en-IN', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })}`;
}

function getDisplayName(memberOrEmail, fallbackName = '') {
  if (fallbackName && fallbackName.trim()) {
    return fallbackName.trim();
  }
  if (!memberOrEmail) return 'Member';
  if (typeof memberOrEmail === 'object') {
    if (memberOrEmail.name && memberOrEmail.name.trim()) {
      return memberOrEmail.name.trim();
    }
    memberOrEmail = memberOrEmail.email || '';
  }
  const localPart = String(memberOrEmail).split('@')[0] || 'Member';
  return localPart
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getFirstName(memberOrEmail, fallbackName = '') {
  const full = getDisplayName(memberOrEmail, fallbackName);
  return full.split(' ')[0] || full;
}

function getInitials(memberOrEmail, fallbackName = '') {
  const name = getDisplayName(memberOrEmail, fallbackName);
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return (words[0][0] + words[1][0]).toUpperCase();
  }
  const single = words[0] || 'PW';
  return single.slice(0, 2).toUpperCase();
}

const AVATAR_STYLES = [
  'bg-[#10B981]/20 text-[#10B981] border-[#10B981]/40',
  'bg-[#0EA5E9]/20 text-[#0EA5E9] border-[#0EA5E9]/40',
  'bg-[#F59E0B]/20 text-[#F59E0B] border-[#F59E0B]/40',
  'bg-purple-500/20 text-purple-300 border-purple-500/40',
  'bg-pink-500/20 text-pink-300 border-pink-500/40',
];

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

export default function GroupSection({ userEmail }) {
  const [groups, setGroups] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(true);

  const [selectedGroupId, setSelectedGroupId] = useState(null);

  const [balances, setBalances] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [detailsLoading, setDetailsLoading] = useState(false);

  // Add Member inline state inside Active Group Card
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [addingMember, setAddingMember] = useState(false);

  // Create Group Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupMembers, setNewGroupMembers] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Add Expense Form state
  const [expenseName, setExpenseName] = useState('');
  const [expenseAmount, setExpenseAmount] = useState('');
  const [splitType, setSplitType] = useState('EQUAL'); // 'EQUAL' | 'EXACT'
  const [exactSplits, setExactSplits] = useState({});
  const [expenseFormError, setExpenseFormError] = useState('');
  const [addingExpense, setAddingExpense] = useState(false);

  // Settle loading state per balance row
  const [settlingKey, setSettlingKey] = useState('');

  // Floating Toast
  const [toast, setToast] = useState({ type: '', message: '' });
  const toastTimerRef = useRef(null);
  const expenseNameInputRef = useRef(null);

  const showToast = useCallback((type, message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => {
      setToast({ type: '', message: '' });
    }, 4500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchGroups = useCallback(async () => {
    setGroupsLoading(true);
    try {
      const res = await api.get('/groups');
      const list = Array.isArray(res.data) ? res.data : [];
      setGroups(list);
    } catch (err) {
      showToast('error', extractExactErrorMessage(err));
    } finally {
      setGroupsLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchGroups();
  }, [fetchGroups]);

  const fetchGroupDetails = useCallback(
    async (groupId) => {
      if (!groupId) return;
      setDetailsLoading(true);
      try {
        const [balRes, expRes] = await Promise.all([
          api.get(`/groups/${groupId}/balances`),
          api.get(`/groups/${groupId}/expenses`),
        ]);
        const balList = Array.isArray(balRes.data)
          ? balRes.data
          : Array.isArray(balRes.data?.settlements)
            ? balRes.data.settlements
            : [];
        const expList = Array.isArray(expRes.data) ? expRes.data : [];

        setBalances(balList);
        setExpenses(expList);
      } catch (err) {
        showToast('error', extractExactErrorMessage(err));
      } finally {
        setDetailsLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    if (selectedGroupId) {
      fetchGroupDetails(selectedGroupId);
    } else {
      setBalances([]);
      setExpenses([]);
    }
  }, [selectedGroupId, fetchGroupDetails]);

  const selectedGroup =
    groups.find((g) => String(g.id) === String(selectedGroupId)) || null;

  const normalizedMembers = Array.isArray(selectedGroup?.members)
    ? selectedGroup.members.map((m) => {
        if (typeof m === 'string') {
          return { email: m, name: getDisplayName(m) };
        }
        return {
          email: m.email || '',
          name: getDisplayName(m.email, m.name),
        };
      })
    : userEmail
      ? [{ email: userEmail, name: getDisplayName(userEmail) }]
      : [];

  const memberNameByEmail = normalizedMembers.reduce((acc, m) => {
    if (m.email) acc[m.email.toLowerCase()] = m.name;
    return acc;
  }, {});

  const resolvePersonName = (email, explicitName = '') => {
    if (explicitName && explicitName.trim()) {
      return explicitName.trim().split(' ')[0];
    }
    if (!email) return 'Member';
    const mapped = memberNameByEmail[email.toLowerCase()];
    if (mapped) return mapped.split(' ')[0];
    return getFirstName(email);
  };

  const focusAddExpenseForm = () => {
    expenseNameInputRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'center',
    });
    expenseNameInputRef.current?.focus();
  };

  const handleSelectGroup = (groupId) => {
    if (String(selectedGroupId) === String(groupId)) {
      setSelectedGroupId(null);
      return;
    }
    setSelectedGroupId(groupId);
    setMemberEmailInput('');
    setExactSplits({});
    setExpenseFormError('');
  };

  const handleAddMemberToActiveGroup = async (e) => {
    e.preventDefault();
    if (!selectedGroupId) return;

    const emailToAdd = memberEmailInput.trim();
    if (!emailToAdd) {
      showToast('error', 'Please enter a member email address.');
      return;
    }

    setAddingMember(true);
    try {
      await api.post(`/groups/${selectedGroupId}/members`, {
        email: emailToAdd,
        memberEmail: emailToAdd,
      });
      setMemberEmailInput('');
      await fetchGroups();
      await fetchGroupDetails(selectedGroupId);
      showToast(
        'success',
        `${getFirstName(emailToAdd)} added to ${selectedGroup?.name}!`
      );
    } catch (err) {
      showToast('error', extractExactErrorMessage(err));
    } finally {
      setAddingMember(false);
    }
  };

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    const trimmedName = newGroupName.trim();
    if (!trimmedName) {
      showToast('error', 'Group name is required.');
      return;
    }

    const parsedEmails = newGroupMembers
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);

    if (userEmail && !parsedEmails.includes(userEmail)) {
      parsedEmails.unshift(userEmail);
    }

    setCreatingGroup(true);
    try {
      const res = await api.post('/groups', {
        name: trimmedName,
        memberEmails: parsedEmails,
      });
      setCreateModalOpen(false);
      setNewGroupName('');
      setNewGroupMembers('');
      await fetchGroups();
      if (res.data?.id) {
        setSelectedGroupId(res.data.id);
      }
      showToast('success', `Group "${trimmedName}" created!`);
    } catch (err) {
      showToast('error', extractExactErrorMessage(err));
    } finally {
      setCreatingGroup(false);
    }
  };

  const parsedTotalAmount = parseFloat(expenseAmount) || 0;
  const exactSharesSum = normalizedMembers.reduce(
    (sum, m) => sum + (parseFloat(exactSplits[m.email]) || 0),
    0
  );
  const hasExactMismatch =
    splitType === 'EXACT' &&
    parsedTotalAmount > 0 &&
    Math.abs(exactSharesSum - parsedTotalAmount) > 0.01;

  const handleAddExpense = async (e) => {
    e.preventDefault();
    if (!selectedGroupId) return;
    setExpenseFormError('');

    const totalNum = parseFloat(expenseAmount);
    if (!expenseName.trim()) {
      const msg = 'Please enter an expense name.';
      setExpenseFormError(msg);
      showToast('error', msg);
      return;
    }
    if (!totalNum || totalNum <= 0) {
      const msg = 'Total amount must be greater than Rs.0.';
      setExpenseFormError(msg);
      showToast('error', msg);
      return;
    }

    const payload = {
      description: expenseName.trim(),
      amount: totalNum,
      splitType,
    };

    if (splitType === 'EXACT') {
      const splitsMap = {};
      let sum = 0;
      normalizedMembers.forEach(({ email }) => {
        const val = parseFloat(exactSplits[email]) || 0;
        splitsMap[email] = val;
        sum += val;
      });
      if (Math.abs(sum - totalNum) > 0.01) {
        const mismatchMsg = 'shares must add up to total';
        setExpenseFormError(mismatchMsg);
        showToast('error', mismatchMsg);
        return;
      }
      payload.exactSplits = splitsMap;
    }

    setAddingExpense(true);
    try {
      await api.post(`/groups/${selectedGroupId}/expenses`, payload);
      showToast(
        'success',
        `Saved "${expenseName.trim()}" (${formatRs(totalNum)})`
      );
      setExpenseName('');
      setExpenseAmount('');
      setExactSplits({});
      setExpenseFormError('');
      fetchGroupDetails(selectedGroupId);
    } catch (err) {
      const exactErr = extractExactErrorMessage(err);
      setExpenseFormError(exactErr);
      showToast('error', exactErr);
    } finally {
      setAddingExpense(false);
    }
  };

  const handleSettleBalance = async (item, index) => {
    if (!selectedGroupId) return;
    const fromEmail = item.fromEmail || item.debtorEmail || item.from;
    const toEmail = item.toEmail || item.creditorEmail || item.to;
    const amount = Number(item.amount) || 0;

    const rowKey = `${fromEmail}-${toEmail}-${index}`;
    setSettlingKey(rowKey);

    try {
      await api.post(
        `/groups/${selectedGroupId}/settle`,
        {
          payerEmail: fromEmail,
          payeeEmail: toEmail,
          fromEmail,
          toEmail,
          amount,
        },
        {
          headers: {
            'Idempotency-Key': generateIdempotencyKey('settle'),
          },
        }
      );
      const counterparty =
        userEmail && fromEmail?.toLowerCase() === userEmail.toLowerCase()
          ? resolvePersonName(toEmail, item.toName || item.creditorName)
          : resolvePersonName(fromEmail, item.fromName || item.debtorName);

      showToast(
        'success',
        `Settled ${formatRs(amount)} with ${counterparty}!`
      );
      fetchGroupDetails(selectedGroupId);
    } catch (err) {
      showToast('error', extractExactErrorMessage(err));
    } finally {
      setSettlingKey('');
    }
  };

  const perMemberEqualShare =
    normalizedMembers.length > 0 && parsedTotalAmount > 0
      ? parsedTotalAmount / normalizedMembers.length
      : 0;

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

      {/* Top Group Selector Bar */}
      <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-[#F59E0B]/10 border border-[#F59E0B]/20 text-[#F59E0B] shrink-0">
              <Users className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-[#F1F5F9]">
                Your Split Groups
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Select a group chip below to manage members and settle balances
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={fetchGroups}
              title="Refresh Groups"
              aria-label="Refresh Groups"
              className="p-2 rounded-xl bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] transition cursor-pointer shrink-0"
            >
              <RefreshCw
                className={`w-4 h-4 ${groupsLoading ? 'animate-spin' : ''}`}
              />
            </button>

            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold whitespace-nowrap transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>New Group</span>
            </button>
          </div>
        </div>

        {/* Group Selector Chips with Skeleton & Empty CTA */}
        {groupsLoading ? (
          <div
            aria-busy="true"
            aria-label="Loading groups"
            className="flex flex-wrap gap-2.5 animate-pulse"
          >
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-9 w-36 rounded-full bg-white/[0.06]"
              />
            ))}
          </div>
        ) : groups.length === 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-white/[0.1] bg-[#080D18] px-4 py-3.5">
            <span className="text-xs text-[#94A3B8]">
              No split groups created yet. Start your first group to track
              shared trip or flat expenses.
            </span>
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold transition cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create First Group</span>
            </button>
          </div>
        ) : (
          <div
            role="tablist"
            aria-label="Select a split group"
            className="flex flex-wrap gap-2.5"
          >
            {groups.map((group) => {
              const isSelected = String(selectedGroupId) === String(group.id);
              const memberCount = Array.isArray(group.members)
                ? group.members.length
                : null;

              return (
                <button
                  key={group.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleSelectGroup(group.id)}
                  className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs sm:text-sm font-medium border transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#F59E0B] border-[#F59E0B] text-[#080D18] font-semibold shadow-lg shadow-[#F59E0B]/15'
                      : 'bg-[#080D18] border-white/[0.08] text-[#CBD5E1] hover:border-[#F59E0B]/40 hover:text-[#F59E0B]'
                  }`}
                >
                  <span>{group.name}</span>
                  {memberCount !== null && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[10px] tabular-amount ${
                        isSelected
                          ? 'bg-[#080D18]/20 text-[#080D18]'
                          : 'bg-white/[0.06] text-[#94A3B8]'
                      }`}
                    >
                      {memberCount}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* STATE 1: No Group Selected -> Empty State with Action CTA */}
      {!selectedGroup ? (
        <div className="bg-[#0F172A] border border-dashed border-white/[0.1] rounded-2xl p-10 sm:p-14 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[#F59E0B]">
            <FolderOpen className="w-6 h-6" />
          </div>

          <h3 className="text-lg font-semibold text-[#F1F5F9]">
            Select a group to see balances
          </h3>
          <p className="mt-1.5 max-w-md mx-auto text-xs sm:text-sm text-[#94A3B8]">
            Pick any group chip above to view member avatars, add new members,
            and settle simplified balances with one click.
          </p>

          {groups.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {groups.slice(0, 4).map((group) => (
                <button
                  key={group.id}
                  type="button"
                  onClick={() => handleSelectGroup(group.id)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#080D18] hover:bg-[#F59E0B]/10 border border-white/[0.08] hover:border-[#F59E0B]/40 text-xs font-medium text-[#CBD5E1] hover:text-[#F59E0B] transition cursor-pointer"
                >
                  <Sparkles className="w-3 h-3 text-[#F59E0B]" />
                  <span>Open {group.name}</span>
                </button>
              ))}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setCreateModalOpen(true)}
              className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Split Group</span>
            </button>
          )}
        </div>
      ) : (
        /* STATE 2: Active Group Selected */
        <div className="space-y-6">
          {/* ACTIVE GROUP CARD: Avatar Stack + Add Member */}
          <div className="bg-[#0F172A] border border-white/[0.08] rounded-2xl p-6">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
              {/* Left: Group Title + Avatar Stack */}
              <div className="space-y-3 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#F59E0B] shrink-0" />
                  <h3 className="text-lg font-bold text-[#F1F5F9] truncate">
                    {selectedGroup.name}
                  </h3>
                  <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F59E0B]/10 border border-[#F59E0B]/25 text-[#F59E0B] tabular-amount">
                    {normalizedMembers.length}{' '}
                    {normalizedMembers.length === 1 ? 'member' : 'members'}
                  </span>
                </div>

                {/* Members Avatar Stack (Initials Circles) */}
                <div className="flex items-center gap-3 flex-wrap">
                  <div
                    aria-label="Group members avatar stack"
                    className="flex items-center -space-x-2.5"
                  >
                    {normalizedMembers.map((member, index) => {
                      const initials = getInitials(member.email, member.name);
                      const colorClass =
                        AVATAR_STYLES[index % AVATAR_STYLES.length];
                      const isMe =
                        userEmail &&
                        member.email.toLowerCase() === userEmail.toLowerCase();

                      return (
                        <div
                          key={member.email || index}
                          title={`${member.name}${isMe ? ' (You)' : ''}`}
                          className={`relative inline-flex h-10 w-10 items-center justify-center rounded-full border-2 border-[#0F172A] ring-1 ring-white/10 text-xs font-bold tracking-wider select-none ${colorClass}`}
                        >
                          {initials}
                        </div>
                      );
                    })}
                  </div>

                  <p className="text-xs text-[#94A3B8] truncate">
                    {normalizedMembers
                      .map((m) =>
                        userEmail &&
                        m.email.toLowerCase() === userEmail.toLowerCase()
                          ? `${getFirstName(m.email, m.name)} (You)`
                          : getFirstName(m.email, m.name)
                      )
                      .join(', ')}
                  </p>
                </div>
              </div>

              {/* Right: Inline "Add member" Input */}
              <form
                onSubmit={handleAddMemberToActiveGroup}
                className="flex items-center gap-2 w-full lg:w-auto"
              >
                <div className="relative flex-1 lg:w-64">
                  <UserPlus className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#94A3B8]" />
                  <input
                    id="active-group-add-member"
                    type="email"
                    required
                    value={memberEmailInput}
                    onChange={(e) => setMemberEmailInput(e.target.value)}
                    placeholder="Add member email..."
                    aria-label="Add member"
                    className="w-full pl-9 pr-3 py-2.5 bg-[#080D18] border border-white/[0.08] rounded-xl text-xs sm:text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={addingMember}
                  className="px-4 py-2.5 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 disabled:opacity-50 text-[#080D18] text-xs sm:text-sm font-semibold transition cursor-pointer shrink-0"
                >
                  {addingMember ? 'Adding...' : 'Add member'}
                </button>
              </form>
            </div>
          </div>

          {/* Grid: Simplified Balances + Add Group Expense */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* SIMPLIFIED BALANCES SECTION */}
            <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold">
                  <Scale className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <h3>Simplified Balances</h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#F59E0B]/10 border border-[#F59E0B]/20 text-[#F59E0B]">
                  Min-Transfers
                </span>
              </div>

              {detailsLoading ? (
                <div
                  aria-busy="true"
                  aria-label="Loading simplified balances"
                  className="space-y-3 animate-pulse"
                >
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-[#080D18] border border-white/[0.04] px-4 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="h-9 w-9 rounded-full bg-white/[0.06]" />
                        <div className="h-6 w-44 rounded-full bg-white/[0.06]" />
                      </div>
                      <div className="h-8 w-16 rounded-xl bg-white/[0.06]" />
                    </div>
                  ))}
                </div>
              ) : balances.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/[0.08] bg-[#080D18] p-7 text-center">
                  <CheckCircle2 className="w-6 h-6 text-[#10B981] mx-auto mb-2" />
                  <p className="text-sm font-semibold text-[#F1F5F9]">
                    All settled up!
                  </p>
                  <p className="text-xs text-[#94A3B8] mt-1">
                    No pending balances in {selectedGroup.name}. Add a new
                    expense to split costs.
                  </p>
                  <button
                    type="button"
                    onClick={focusAddExpenseForm}
                    className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Expense</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {balances.map((item, idx) => {
                    const fromEmail =
                      item.fromEmail || item.debtorEmail || item.from || '';
                    const toEmail =
                      item.toEmail || item.creditorEmail || item.to || '';
                    const amount = Number(item.amount) || 0;

                    const fromName = resolvePersonName(
                      fromEmail,
                      item.fromName || item.debtorName
                    );
                    const toName = resolvePersonName(
                      toEmail,
                      item.toName || item.creditorName
                    );

                    const currentUserLower = (userEmail || '').toLowerCase();
                    const isUserOwed =
                      currentUserLower &&
                      toEmail.toLowerCase() === currentUserLower;
                    const doesUserOwe =
                      currentUserLower &&
                      fromEmail.toLowerCase() === currentUserLower;

                    const rowKey = `${fromEmail}-${toEmail}-${idx}`;

                    let chipLabel = `${fromName} owes ${toName} ${formatRs(amount)}`;
                    let chipClasses =
                      'bg-white/[0.05] border-white/[0.12] text-[#CBD5E1]';
                    let avatarInitials = getInitials(fromEmail, fromName);

                    if (isUserOwed) {
                      chipLabel = `${fromName} owes you ${formatRs(amount)}`;
                      chipClasses =
                        'bg-[#10B981]/15 border-[#10B981]/35 text-[#10B981]';
                      avatarInitials = getInitials(fromEmail, fromName);
                    } else if (doesUserOwe) {
                      chipLabel = `You owe ${toName} ${formatRs(amount)}`;
                      chipClasses =
                        'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#F59E0B]';
                      avatarInitials = getInitials(toEmail, toName);
                    }

                    return (
                      <div
                        key={rowKey}
                        className="flex items-center justify-between gap-2.5 sm:gap-3 p-3 sm:p-3.5 rounded-xl bg-[#080D18] border border-white/[0.06]"
                      >
                        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                          <div
                            className={`h-8 w-8 sm:h-9 sm:w-9 rounded-full flex items-center justify-center border text-xs font-bold shrink-0 ${
                              isUserOwed
                                ? 'bg-[#10B981]/15 border-[#10B981]/30 text-[#10B981]'
                                : doesUserOwe
                                  ? 'bg-[#F59E0B]/15 border-[#F59E0B]/30 text-[#F59E0B]'
                                  : 'bg-white/[0.06] border-white/[0.1] text-[#CBD5E1]'
                            }`}
                          >
                            {avatarInitials}
                          </div>

                          <span
                            className={`inline-flex items-center px-2.5 sm:px-3 py-1 rounded-full border text-xs sm:text-sm font-semibold tabular-amount leading-snug ${chipClasses}`}
                          >
                            {chipLabel}
                          </span>
                        </div>

                        {amount > 0 && (
                          <button
                            type="button"
                            disabled={settlingKey === rowKey}
                            onClick={() => handleSettleBalance(item, idx)}
                            className={`px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 disabled:opacity-50 ${
                              doesUserOwe
                                ? 'bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18]'
                                : isUserOwed
                                  ? 'bg-[#10B981] hover:bg-[#10B981]/90 text-[#080D18]'
                                  : 'bg-white/[0.08] hover:bg-white/[0.14] text-[#F1F5F9]'
                            }`}
                          >
                            {settlingKey === rowKey ? 'Settling...' : 'Settle'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ADD GROUP EXPENSE CARD */}
            <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                <div className="flex items-center gap-2 text-[#F1F5F9] font-semibold">
                  <Receipt className="w-5 h-5 text-[#F59E0B] shrink-0" />
                  <h3>Add Group Expense</h3>
                </div>

                {/* Equal Split / Exact Amounts Toggle */}
                <div
                  role="group"
                  aria-label="Split mode toggle"
                  className="inline-flex rounded-xl bg-[#080D18] p-1 border border-white/[0.08]"
                >
                  <button
                    type="button"
                    aria-pressed={splitType === 'EQUAL'}
                    onClick={() => {
                      setSplitType('EQUAL');
                      setExpenseFormError('');
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      splitType === 'EQUAL'
                        ? 'bg-[#F59E0B] text-[#080D18]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    Equal Split
                  </button>
                  <button
                    type="button"
                    aria-pressed={splitType === 'EXACT'}
                    onClick={() => {
                      setSplitType('EXACT');
                      setExpenseFormError('');
                    }}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                      splitType === 'EXACT'
                        ? 'bg-[#F59E0B] text-[#080D18]'
                        : 'text-[#94A3B8] hover:text-[#F1F5F9]'
                    }`}
                  >
                    Exact Amounts
                  </button>
                </div>
              </div>

              <form onSubmit={handleAddExpense} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="group-expense-name"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      Expense Name
                    </label>
                    <input
                      id="group-expense-name"
                      ref={expenseNameInputRef}
                      type="text"
                      required
                      value={expenseName}
                      onChange={(e) => {
                        setExpenseName(e.target.value);
                        if (expenseFormError) setExpenseFormError('');
                      }}
                      placeholder="Hotel booking, dinner..."
                      className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="group-expense-amount"
                      className="block text-xs text-[#94A3B8] mb-1.5"
                    >
                      Total Amount (INR)
                    </label>
                    <div className="relative">
                      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm font-semibold text-[#94A3B8]">
                        ₹
                      </span>
                      <input
                        id="group-expense-amount"
                        type="number"
                        min="1"
                        step="0.01"
                        required
                        value={expenseAmount}
                        onChange={(e) => {
                          setExpenseAmount(e.target.value);
                          if (expenseFormError) setExpenseFormError('');
                        }}
                        placeholder="0.00"
                        className="w-full pl-8 pr-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] tabular-amount focus:outline-none focus:border-[#F59E0B]"
                      />
                    </div>
                  </div>
                </div>

                {splitType === 'EQUAL' ? (
                  <div className="rounded-xl border border-[#F59E0B]/20 bg-[#080D18] px-4 py-3 flex items-center justify-between gap-3">
                    <span className="text-xs font-medium text-[#CBD5E1]">
                      Splits equally among all current members
                    </span>
                    {perMemberEqualShare > 0 && (
                      <span className="text-xs font-semibold text-[#F59E0B] tabular-amount shrink-0">
                        {formatRs(perMemberEqualShare, 2)} / person
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-white/[0.06] bg-[#080D18] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-[#94A3B8]">
                        Enter exact share for each member:
                      </span>
                      <span
                        className={`font-semibold tabular-amount ${
                          hasExactMismatch
                            ? 'text-rose-400'
                            : parsedTotalAmount > 0 &&
                                Math.abs(exactSharesSum - parsedTotalAmount) <=
                                  0.01
                              ? 'text-[#10B981]'
                              : 'text-[#94A3B8]'
                        }`}
                      >
                        {formatRs(exactSharesSum, 2)} /{' '}
                        {formatRs(parsedTotalAmount, 2)}
                      </span>
                    </div>

                    {normalizedMembers.map((member) => (
                      <div
                        key={member.email}
                        className="flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/[0.06] text-[10px] font-bold text-[#CBD5E1] shrink-0">
                            {getInitials(member.email, member.name)}
                          </span>
                          <span className="text-xs font-medium text-[#CBD5E1] truncate">
                            {getFirstName(member.email, member.name)}
                            {userEmail &&
                            member.email.toLowerCase() ===
                              userEmail.toLowerCase()
                              ? ' (You)'
                              : ''}
                          </span>
                        </div>

                        <div className="relative w-32 shrink-0">
                          <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-xs text-[#94A3B8]">
                            ₹
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Exact share for ${getFirstName(member.email, member.name)}`}
                            value={exactSplits[member.email] ?? ''}
                            onChange={(e) => {
                              setExactSplits((prev) => ({
                                ...prev,
                                [member.email]: e.target.value,
                              }));
                              if (expenseFormError) setExpenseFormError('');
                            }}
                            placeholder="0.00"
                            className="w-full pl-6 pr-2.5 py-1.5 bg-[#0F172A] border border-white/[0.08] rounded-lg text-xs text-right text-[#F1F5F9] tabular-amount focus:outline-none focus:border-[#F59E0B]"
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {(expenseFormError || hasExactMismatch) && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs font-medium text-rose-300"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                    <span>
                      {expenseFormError || 'shares must add up to total'}
                    </span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={addingExpense}
                  className="w-full py-2.5 px-4 bg-[#F59E0B] hover:bg-[#F59E0B]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer"
                >
                  {addingExpense
                    ? 'Saving Expense...'
                    : 'Split & Save Expense'}
                </button>
              </form>
            </div>
          </div>

          {/* Group Expenses List */}
          <div className="bg-[#0F172A] border border-white/[0.06] rounded-2xl p-6">
            <h3 className="text-base font-semibold text-[#F1F5F9] mb-4">
              {selectedGroup.name} — Expenses
            </h3>

            {detailsLoading ? (
              <div
                aria-busy="true"
                aria-label="Loading group expenses"
                className="divide-y divide-white/[0.06] animate-pulse"
              >
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="space-y-2 flex-1 max-w-xs">
                      <div className="h-3.5 w-40 rounded-md bg-white/[0.08]" />
                      <div className="h-3 w-28 rounded-md bg-white/[0.04]" />
                    </div>
                    <div className="h-4 w-20 rounded-md bg-white/[0.08]" />
                  </div>
                ))}
              </div>
            ) : expenses.length === 0 ? (
              <div className="py-8 px-4 text-center rounded-xl border border-dashed border-white/[0.08] bg-[#080D18]/60">
                <Receipt className="w-5 h-5 text-[#F59E0B] mx-auto mb-2" />
                <p className="text-sm font-semibold text-[#F1F5F9]">
                  No expenses logged yet
                </p>
                <p className="text-xs text-[#94A3B8] mt-1">
                  Add your first shared expense in {selectedGroup.name} to
                  calculate member splits automatically.
                </p>
                <button
                  type="button"
                  onClick={focusAddExpenseForm}
                  className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log First Expense</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.06]">
                {expenses.map((exp, idx) => (
                  <div
                    key={exp.id || idx}
                    className="py-3.5 flex items-center justify-between gap-4 min-w-0"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#F1F5F9] truncate">
                        {exp.description || 'Group Expense'}
                      </p>
                      <p className="text-xs text-[#94A3B8] truncate mt-0.5">
                        Paid by{' '}
                        <span className="text-[#CBD5E1]">
                          {resolvePersonName(
                            exp.paidByEmail || exp.paidBy,
                            exp.paidByName
                          )}
                        </span>
                        {exp.splitType && (
                          <>
                            <span className="mx-1.5 text-white/20">•</span>
                            <span>{exp.splitType}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-sm font-bold text-[#F59E0B] tabular-amount">
                        {formatRs(exp.amount)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create New Group Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="bg-[#0F172A] border border-white/[0.08] text-[#F1F5F9] sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold text-[#F1F5F9]">
              Create Split Group
            </DialogTitle>
            <DialogDescription className="text-xs text-[#94A3B8]">
              Add a group name and comma-separated member emails.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateGroup} className="space-y-4 mt-2">
            <div>
              <label
                htmlFor="new-group-name"
                className="block text-xs text-[#94A3B8] mb-1.5"
              >
                Group Name
              </label>
              <input
                id="new-group-name"
                type="text"
                required
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="Goa Trip 2026"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <div>
              <label
                htmlFor="new-group-members"
                className="block text-xs text-[#94A3B8] mb-1.5"
              >
                Member Emails (comma-separated)
              </label>
              <input
                id="new-group-members"
                type="text"
                value={newGroupMembers}
                onChange={(e) => setNewGroupMembers(e.target.value)}
                placeholder="Member emails separated by commas"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-[#F59E0B]"
              />
            </div>

            <DialogFooter className="gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-white/[0.08] bg-[#080D18] text-xs font-medium text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creatingGroup}
                className="px-4 py-2 rounded-xl bg-[#F59E0B] hover:bg-[#F59E0B]/90 text-[#080D18] text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {creatingGroup ? 'Creating...' : 'Create Group'}
              </button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}