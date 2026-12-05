import { useState } from 'react';
import { Wallet, Users, LogOut } from 'lucide-react';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import AuthPage from './components/AuthPage';
import WalletSection from './components/WalletSection';
import GroupSection from './components/GroupSection';

function getDisplayName(storedName, email) {
  if (storedName && storedName.trim()) return storedName.trim();
  const prefix = (email || '').split('@')[0] || 'User';
  return prefix
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function getInitials(name) {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function App() {
  const [userEmail, setUserEmail] = useState(
    () => localStorage.getItem('paywise_email') || ''
  );
  const [userName, setUserName] = useState(() =>
    getDisplayName(
      localStorage.getItem('paywise_name'),
      localStorage.getItem('paywise_email')
    )
  );
  const [activeTab, setActiveTab] = useState('wallet');

  const handleAuthSuccess = (payload) => {
    const email = typeof payload === 'string' ? payload : payload?.email || '';
    const name = typeof payload === 'object' ? payload?.name || '' : '';
    setUserEmail(email);
    setUserName(getDisplayName(name, email));
  };

  const handleLogout = () => {
    localStorage.removeItem('paywise_token');
    localStorage.removeItem('paywise_email');
    localStorage.removeItem('paywise_name');
    setUserEmail('');
    setUserName('');
  };

  if (!userEmail) {
    return <AuthPage onAuthSuccess={handleAuthSuccess} />;
  }

  const initials = getInitials(userName);

  return (
    <div className="min-h-screen bg-[#080D18] text-[#F1F5F9] overflow-x-hidden">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        {/* Top App Shell Header */}
        <header className="border-b border-white/[0.06] bg-[#0F172A]/95 backdrop-blur sticky top-0 z-30">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2.5 sm:py-0 sm:h-16 flex flex-wrap sm:grid sm:grid-cols-[auto_1fr_auto] items-center justify-between gap-2.5 sm:gap-3">
            {/* Left: Brand SVG Logo + Wordmark */}
            <div className="flex items-center gap-2.5 shrink-0 order-1">
              <svg
                width="40"
                height="40"
                viewBox="0 0 40 40"
                className="shrink-0"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id="pw" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0" stopColor="#10B981" />
                    <stop offset="1" stopColor="#0EA5E9" />
                  </linearGradient>
                </defs>
                <rect width="40" height="40" rx="12" fill="url(#pw)" />
                <text
                  x="20"
                  y="27"
                  fontSize="20"
                  fontWeight="800"
                  fill="#fff"
                  textAnchor="middle"
                  fontFamily="Inter"
                >
                  ₹
                </text>
              </svg>
              <span className="font-bold text-lg text-[#F1F5F9] tracking-tight">
                PayWise
              </span>
            </div>

            {/* Center: shadcn Tabs */}
            <div className="flex justify-center min-w-0 order-3 sm:order-2 w-full sm:w-auto">
              <TabsList className="bg-[#080D18] border border-white/[0.06] p-1 h-10 rounded-xl w-full sm:w-auto">
                <TabsTrigger
                  value="wallet"
                  className="flex items-center justify-center gap-2 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-medium text-[#94A3B8] data-active:bg-[#0F172A] dark:data-active:bg-[#0F172A] data-active:text-[#F1F5F9] dark:data-active:text-[#F1F5F9] data-active:border data-active:border-white/[0.08] dark:data-active:border-white/[0.08] cursor-pointer"
                >
                  <Wallet className="w-4 h-4 shrink-0" />
                  <span>Wallet &amp; Razorpay</span>
                </TabsTrigger>
                <TabsTrigger
                  value="groups"
                  className="flex items-center justify-center gap-2 px-3 sm:px-4 rounded-lg text-xs sm:text-sm font-medium text-[#94A3B8] data-active:bg-[#0F172A] dark:data-active:bg-[#0F172A] data-active:text-[#F1F5F9] dark:data-active:text-[#F1F5F9] data-active:border data-active:border-white/[0.08] dark:data-active:border-white/[0.08] cursor-pointer"
                >
                  <Users className="w-4 h-4 shrink-0" />
                  <span>Group Splits</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* Right: User Chip (Name + Initials Avatar, No Email) + Logout */}
            <div className="flex items-center gap-2.5 shrink-0 order-2 sm:order-3">
              <div className="flex items-center gap-2.5 p-1 sm:pl-1.5 sm:pr-3 sm:py-1 rounded-full bg-[#080D18] border border-white/[0.06]">
                <Avatar className="h-7 w-7 border border-white/[0.06]">
                  <AvatarFallback className="bg-[#0F172A] text-[#F1F5F9] text-xs font-semibold">
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <span className="hidden sm:inline text-xs font-medium text-[#F1F5F9] max-w-[140px] truncate">
                  {userName}
                </span>
              </div>

              <Button
                variant="ghost"
                size="icon"
                onClick={handleLogout}
                title="Sign Out"
                className="h-9 w-9 rounded-xl bg-[#080D18] hover:bg-white/[0.04] border border-white/[0.06] text-[#94A3B8] hover:text-[#F1F5F9] cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <TabsContent value="wallet" className="mt-0 focus-visible:outline-none">
            <WalletSection
              userEmail={userEmail}
              onSwitchToSplit={() => setActiveTab('groups')}
            />
          </TabsContent>

          <TabsContent value="groups" className="mt-0 focus-visible:outline-none">
            <GroupSection userEmail={userEmail} />
          </TabsContent>
        </main>
      </Tabs>
    </div>
  );
}