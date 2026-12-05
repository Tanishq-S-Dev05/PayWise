import { useState } from 'react';
import { Wallet, ArrowRight, AlertCircle } from 'lucide-react';
import api from '../api/client';

export default function AuthPage({ onAuthSuccess }) {
  const [isLogin, setIsLogin] = useState(true);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isLogin ? '/auth/login' : '/auth/register';
      const payload = isLogin
        ? { email, password }
        : { fullName, email, password };

      const { data } = await api.post(endpoint, payload);
      const resolvedName = data.fullName || data.name || (!isLogin ? fullName : '');
      localStorage.setItem('paywise_token', data.token);
      localStorage.setItem('paywise_email', email);
      if (resolvedName) {
        localStorage.setItem('paywise_name', resolvedName);
      }
      onAuthSuccess({ email, name: resolvedName });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        err.response?.data?.error ||
        'Authentication failed. Check your credentials.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#080D18] px-4 overflow-x-hidden">
      <div className="w-full max-w-md bg-[#0F172A] border border-white/[0.06] rounded-2xl p-8 shadow-2xl">
        {/* Brand Header */}
        <div className="flex items-center gap-3 mb-6">
          <div className="p-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-[#F1F5F9]">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-[#F1F5F9] tracking-tight">PayWise</h1>
            <p className="text-xs text-[#94A3B8]">Atomic Wallet &amp; Group Expense Splitting</p>
          </div>
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 bg-[#080D18] p-1 rounded-xl border border-white/[0.06] mb-6">
          <button
            type="button"
            onClick={() => { setIsLogin(true); setError(''); }}
            className={`py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
              isLogin
                ? 'bg-[#0F172A] text-[#F1F5F9] border border-white/[0.06] font-semibold'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setIsLogin(false); setError(''); }}
            className={`py-2 text-sm font-medium rounded-lg transition cursor-pointer ${
              !isLogin
                ? 'bg-[#0F172A] text-[#F1F5F9] border border-white/[0.06] font-semibold'
                : 'text-[#94A3B8] hover:text-[#F1F5F9]'
            }`}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 mb-4 text-sm text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-xl">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <div>
              <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Tanishq Shukla"
                className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tanishq@example.com"
              className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#94A3B8] mb-1.5">Password</label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 bg-[#080D18] border border-white/[0.06] rounded-xl text-sm text-[#F1F5F9] placeholder-[#94A3B8] focus:outline-none focus:border-white/20"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 py-2.5 px-4 bg-[#F1F5F9] hover:bg-[#F1F5F9]/90 disabled:opacity-50 text-[#080D18] font-semibold text-sm rounded-xl transition cursor-pointer mt-2"
          >
            <span>{loading ? 'Please wait...' : isLogin ? 'Sign In to PayWise' : 'Create Wallet & Account'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}