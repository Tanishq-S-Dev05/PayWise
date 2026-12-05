import { useState } from 'react';
import { Wallet, Users, LogOut } from 'lucide-react';
import AuthPage from './components/AuthPage';
import WalletSection from './components/WalletSection';
import GroupSection from './components/GroupSection';

export default function App() {
  const [userEmail, setUserEmail] = useState(
    () => localStorage.getItem('paywise_email') || ''
  );
  const [activeTab, setActiveTab] = useState('wallet');

  const handleLogout = () => {
    localStorage.removeItem('paywise_token');
    localStorage.removeItem('paywise_email');
    setUserEmail('');
  };

  if (!userEmail) {
    return <AuthPage onAuthSuccess={(email) => setUserEmail(email)} />;
  }

  return (
    <div className="min-h-screen bg-[#080D18] text-[#F1F5F9] overflow-x-hidden">
      {/* Top Navbar */}
      <header className="border-b border-white/[0.06] bg-[#0F172A]/90 backdrop-blur sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="p-2 bg-[#080D18] border border-white/[0.06] rounded-xl text-[#F1F5F9]">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="font-bold text-lg text-[#F1F5F9] tracking-tight">PayWise</span>
          </div>

          {/* Neutral Navigation Switcher */}
          <nav className="flex items-center bg-[#080D18] p-1 rounded-xl border border-white/[0.06]">
            <button
              onClick={() => setActiveTab('wallet')}
              className={`flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                activeTab === 'wallet'
                  ? 'bg-[#0F172A] text-[#F1F5F9] border border-white/[0.06] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Wallet className="w-4 h-4 shrink-0" />
              <span>Wallet &amp; Razorpay</span>
            </button>

            <button
              onClick={() => setActiveTab('groups')}
              className={`flex items-center gap-2 px-3 sm:px-4 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition cursor-pointer whitespace-nowrap ${
                activeTab === 'groups'
                  ? 'bg-[#0F172A] text-[#F1F5F9] border border-white/[0.06] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#F1F5F9]'
              }`}
            >
              <Users className="w-4 h-4 shrink-0" />
              <span>Group Splits</span>
            </button>
          </nav>

          {/* User Info & Logout */}
          <div className="flex items-center gap-3 shrink-0">
            <span className="hidden md:inline text-xs text-[#94A3B8] max-w-[180px] truncate">
              {userEmail}
            </span>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] text-xs font-medium rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {activeTab === 'wallet' ? (
          <WalletSection userEmail={userEmail} />
        ) : (
          <GroupSection userEmail={userEmail} />
        )}
      </main>
    </div>
  );
}