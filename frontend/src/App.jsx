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
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navbar */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/10 border border-emerald-500/30 rounded-xl text-emerald-400">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="font-bold text-lg text-white tracking-tight">PayWise</span>
          </div>

          {/* Tab Switcher */}
          <nav className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('wallet')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'wallet'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>Wallet & Razorpay</span>
            </button>

            <button
              onClick={() => setActiveTab('groups')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-lg text-sm font-medium transition cursor-pointer ${
                activeTab === 'groups'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Group Splits</span>
            </button>
          </nav>

          {/* User Info & Logout */}
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-slate-400">{userEmail}</span>
            <button
              onClick={handleLogout}
              title="Sign Out"
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 text-slate-300 text-xs font-medium rounded-lg transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Logout</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {activeTab === 'wallet' ? (
          <WalletSection userEmail={userEmail} />
        ) : (
          <GroupSection userEmail={userEmail} />
        )}
      </main>
    </div>
  );
}