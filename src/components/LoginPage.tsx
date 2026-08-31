import React, { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { User, UserRole } from '../types';
import {
  Building2,
  ShieldCheck,
  Lock,
  Mail,
  Eye,
  EyeOff,
  ChevronRight,
  Briefcase,
  Users,
  FileCheck2,
  Sliders,
  Sun,
  Moon,
  ArrowRight,
  Activity
} from 'lucide-react';

interface QuickRoleItem {
  role: UserRole;
  roleTitle: string;
  userId: number;
  userName: string;
  loginKey: string;
  scopeText: string;
  icon: React.ElementType;
}

const DEMO_PASSWORD_HINT = '1234';

// One representative role tile per role (the actual person is pulled from the live directory).
const ROLE_QUICK: { role: UserRole; label: string; icon: React.ElementType; scopeText: string }[] = [
  { role: 'BRANCH_MANAGER', label: 'Branch Manager', icon: Building2, scopeText: 'Your assigned branch' },
  { role: 'AREA_MANAGER', label: 'Area Manager', icon: Briefcase, scopeText: 'Your managed area' },
  { role: 'AREA_CLUSTER', label: 'Cluster Officer', icon: Users, scopeText: 'Your supervised cluster' },
  { role: 'REGIONAL_DIRECTOR', label: 'Regional Director', icon: ShieldCheck, scopeText: 'Southern Region' },
  { role: 'ADMIN', label: 'System Admin', icon: Sliders, scopeText: 'System configuration' },
];

export const LoginPage: React.FC = () => {
  const { login, theme, toggleTheme } = useApp();

  const [directory, setDirectory] = useState<User[]>([]);
  const [dirLoading, setDirLoading] = useState(true);

  const [usernameOrEmail, setUsernameOrEmail] = useState<string>('');
  const [password, setPassword] = useState<string>(DEMO_PASSWORD_HINT);
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [selectedRoleId, setSelectedRoleId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/directory');
        const data = await res.json();
        if (!cancelled && Array.isArray(data.users)) setDirectory(data.users);
      } catch {
        /* keep empty — fallback tiles below still allow manual sign-in */
      } finally {
        if (!cancelled) setDirLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // Build the quick-login tiles from the real user directory so names always match the admin table.
  const quickRoles: QuickRoleItem[] = useMemo(() => {
    return ROLE_QUICK
      .map(rq => {
        const u = directory.find(x => x.role === rq.role && x.isActive) || directory.find(x => x.role === rq.role);
        if (!u) return null;
        return {
          role: rq.role,
          roleTitle: rq.label,
          userId: u.id,
          userName: u.fullName,
          loginKey: u.username,
          scopeText: rq.scopeText,
          icon: rq.icon,
        } as QuickRoleItem;
      })
      .filter((x): x is QuickRoleItem => x !== null);
  }, [directory]);

  // Default the selection to the Regional Director tile once the directory loads.
  useEffect(() => {
    if (selectedRoleId === null && quickRoles.length > 0) {
      const rd = quickRoles.find(r => r.role === 'REGIONAL_DIRECTOR') || quickRoles[0];
      setSelectedRoleId(rd.userId);
      setUsernameOrEmail(rd.loginKey);
    }
  }, [quickRoles, selectedRoleId]);

  const handleSelectRole = (roleItem: QuickRoleItem) => {
    setSelectedRoleId(roleItem.userId);
    setUsernameOrEmail(roleItem.loginKey);
    setPassword(DEMO_PASSWORD_HINT);
  };

  const handleDirectLogin = (roleItem: QuickRoleItem) => {
    setSelectedRoleId(roleItem.userId);
    setUsernameOrEmail(roleItem.loginKey);
    doLogin(roleItem.loginKey, DEMO_PASSWORD_HINT);
  };

  const doLogin = async (u: string, p: string) => {
    if (!u.trim() || !p.trim()) return;
    setIsLoading(true);
    await login({ usernameOrEmail: u, password: p });
    setIsLoading(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    doLogin(usernameOrEmail, password);
  };

  const selected = quickRoles.find(r => r.userId === selectedRoleId) || null;

  return (
    <div className="min-h-screen bg-[#f7f8fa] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans">

      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200/70 dark:border-slate-800">
        <div className="max-w-6xl w-full mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center">
              <Activity className="w-[18px] h-[18px] text-white" />
            </div>
            <div className="leading-tight">
              <h1 className="text-[15px] font-extrabold tracking-tight">Bank KPI</h1>
              <p className="text-[10px] text-slate-400 font-medium mt-0.5">Southern Regional Performance Portal</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Secure Banking Access
            </span>
            <button
              type="button"
              onClick={toggleTheme}
              className="w-10 h-10 flex items-center justify-center rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {theme === 'dark' ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12">
        <div className="mb-6 lg:mb-8">
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            Sign in to your workspace
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
            Commitments, daily actuals and regional pacing — all in one place.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">

          {/* Role sign-in */}
          <section className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Fast Role Login</h3>
              <span className="text-[11px] text-slate-400 font-medium">One click · demo password filled</span>
            </div>

            {dirLoading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading accounts…</div>
            ) : quickRoles.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-400">No accounts found — use the form on the right.</div>
            ) : (
              <div className="border border-slate-100 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
                {quickRoles.map((r) => {
                  const Icon = r.icon;
                  const isSelected = selectedRoleId === r.userId;

                  return (
                    <div
                      key={r.role}
                      onClick={() => handleSelectRole(r)}
                      className={`relative flex items-center justify-between gap-3 pl-5 pr-3 py-2.5 cursor-pointer transition ${
                        isSelected
                          ? 'bg-slate-50 dark:bg-slate-800/60'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {isSelected && <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-blue-600" />}

                      <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-9 h-9 shrink-0 flex items-center justify-center rounded-lg border transition ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-blue-600 border-slate-900 dark:border-blue-600 text-white'
                            : 'bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700 text-slate-400'
                        }`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 leading-tight">
                          <h4 className={`text-[13px] font-bold truncate ${isSelected ? 'text-slate-900 dark:text-white' : 'text-slate-800 dark:text-slate-200'}`}>
                            {r.roleTitle}
                          </h4>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {r.userName} · {r.scopeText}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDirectLogin(r);
                        }}
                        className={`shrink-0 h-8 pl-3 pr-2.5 flex items-center gap-1 text-[11px] font-bold rounded-lg transition cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 dark:bg-blue-600 text-white hover:bg-slate-800 dark:hover:bg-blue-700'
                            : 'text-slate-500 dark:text-slate-400 border border-slate-200/80 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:text-slate-800 dark:hover:text-slate-200'
                        }`}
                      >
                        Sign In
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex items-center justify-between pt-3.5 mt-3.5 border-t border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-400">
              <span>Active Cycle: <strong className="font-semibold text-slate-500 dark:text-slate-400">Week 34</strong></span>
              <span>100 Branches · 3 Areas · 10 Clusters</span>
            </div>
          </section>

          {/* Credentials */}
          <section className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/80 dark:border-slate-800 shadow-card p-4 sm:p-5">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Staff Credentials</h3>
              <span className="text-[11px] text-slate-400 font-medium">Enterprise sign-in</span>
            </div>
            <p className="text-xs text-slate-400 mb-5">
              Use your banking credentials — role portal opens automatically.
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label htmlFor="login-username-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Email or Username
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-username-input"
                    type="text"
                    value={usernameOrEmail}
                    onChange={(e) => setUsernameOrEmail(e.target.value)}
                    placeholder="name@bank.et"
                    required
                    className="w-full h-10 pl-9 pr-3 text-sm bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="login-password-input" className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                    Password
                  </label>
                  <span className="text-[11px] text-slate-400 font-medium">
                    Demo password: 1234
                  </span>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="login-password-input"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    required
                    className="w-full h-10 pl-9 pr-10 text-sm bg-slate-50 dark:bg-slate-800 border border-transparent dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-slate-300 dark:focus:border-slate-600 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {selected && (
                <div className="flex items-center gap-2.5 border border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-800/50 rounded-lg py-2.5 pl-3 pr-3">
                  <span className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-blue-600 flex items-center justify-center text-white text-[10px] font-bold tracking-wide shrink-0">
                    {selected.roleTitle.split(' ').map(n => n.charAt(0)).slice(0, 2).join('').toUpperCase()}
                  </span>
                  <div className="min-w-0 leading-tight">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                      {selected.roleTitle}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      {selected.loginKey} · ready
                    </div>
                  </div>
                </div>
              )}

              <button
                id="login-submit-btn"
                type="submit"
                disabled={isLoading}
                className="w-full h-10 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-bold text-sm rounded-lg transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <>
                    <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
                    <span>Signing in…</span>
                  </>
                ) : (
                  <>
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <p className="pt-4 mt-4 border-t border-dashed border-slate-200 dark:border-slate-700 text-[11px] text-slate-400">
              Access is restricted by role. All activity is logged for compliance.
            </p>
          </section>
        </div>
      </main>

      {/* Footer */}
      <footer className="py-4 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-slate-400">
          <span>© 2026 Southern Regional Office · Bank KPI System</span>
          <span>Role-Based Access Control enforced</span>
        </div>
      </footer>
    </div>
  );
};
