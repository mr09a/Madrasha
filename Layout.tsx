import React, { useState } from 'react';
import {
  LayoutDashboard,
  Users,
  BookOpen,
  ClipboardList,
  PenSquare,
  Award,
  ArrowUpRight,
  Printer,
  UserCheck,
  DatabaseBackup,
  History,
  Settings,
  LogOut,
  Menu,
  X,
  Moon,
  Sun,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { DEFAULT_LOGO_PATH } from '../lib/supabase';
import { PWAInstallButton } from './PWAInstallButton';

export type NavTab =
  | 'dashboard'
  | 'students'
  | 'classes'
  | 'exams'
  | 'marks'
  | 'results'
  | 'printing'
  | 'promotion'
  | 'teachers'
  | 'backup'
  | 'audit'
  | 'settings';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { id: 'students', label: 'শিক্ষার্থী', icon: Users },
  { id: 'classes', label: 'শ্রেণি ও বিষয়', icon: BookOpen, adminOnly: true },
  { id: 'exams', label: 'পরীক্ষা ব্যবস্থাপনা', icon: ClipboardList },
  { id: 'marks', label: 'নম্বর প্রদান', icon: PenSquare },
  { id: 'results', label: 'ফলাফল ও গ্রেডিং', icon: Award },
  { id: 'printing', label: 'মার্কশিট ও প্রিন্ট', icon: Printer },
  { id: 'promotion', label: 'প্রমোশন সিস্টেম', icon: ArrowUpRight, adminOnly: true },
  { id: 'teachers', label: 'শিক্ষক ব্যবস্থাপনা', icon: UserCheck, adminOnly: true },
  { id: 'backup', label: 'ব্যাকআপ ও রিস্টোর', icon: DatabaseBackup, adminOnly: true },
  { id: 'audit', label: 'অডিট লগ', icon: History, adminOnly: true },
  { id: 'settings', label: 'প্রতিষ্ঠান সেটিংস', icon: Settings, adminOnly: true },
];

interface LayoutProps {
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  darkMode: boolean;
  onToggleDark: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activeTab,
  onSelectTab,
  darkMode,
  onToggleDark,
  children,
}) => {
  const { profile, settings, isAdmin, signOut } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => !item.adminOnly || isAdmin);
  const currentTitle = visibleNav.find((n) => n.id === activeTab)?.label ?? 'ড্যাশবোর্ড';
  const logoSrc = DEFAULT_LOGO_PATH;

  const mobileQuickTabs: NavTab[] = ['dashboard', 'students', 'marks', 'results'];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Desktop Fixed Deep Navy Sidebar matching official logo */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col border-r border-brand-800 bg-brand-700 text-white lg:flex">
        <div className="flex items-center gap-3 border-b border-gold-500/25 px-5 py-4">
          <div className="shrink-0 rounded-full bg-white p-0.5 ring-2 ring-gold-500">
            <img
              src={logoSrc}
              alt="আন নাহদা মাদ্রাসা লোগো"
              className="h-10 w-10 rounded-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">আন নাহদা মাদ্রাসা</p>
            <p className="truncate text-xs text-gold-400">
              শিক্ষাবর্ষ {settings?.current_academic_year || '2026'}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[42px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-forest-700 text-white ring-1 ring-gold-500/60'
                    : 'text-brand-100 hover:bg-brand-800 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-gold-400' : ''}`} />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-brand-800 bg-brand-800/50 p-4">
          <div className="mb-3 min-w-0">
            <p className="truncate text-sm font-semibold text-white">{profile?.full_name}</p>
            <p className="truncate text-xs text-brand-200">
              {isAdmin ? 'প্রধান অ্যাডমিন' : 'শিক্ষক'} · {profile?.email}
            </p>
          </div>
          <button
            type="button"
            onClick={signOut}
            className="flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-brand-500/50 bg-brand-800 px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-rose-700"
          >
            <LogOut className="h-4 w-4" />
            লগআউট
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-col lg:pl-[260px]">
        {/* Top Bar (Strict 3-zone layout) */}
        <header className="no-print sticky top-0 z-20 flex h-14 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur-xs sm:px-6 dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="মেনু খুলুন"
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-brand-700 lg:hidden dark:border-slate-700 dark:text-slate-200"
            >
              <Menu className="h-5 w-5" />
            </button>
            <img
              src={logoSrc}
              alt="লোগো"
              className="h-8 w-8 shrink-0 rounded-full border border-slate-200 bg-white object-contain p-0.5 lg:hidden"
            />
            <h1 className="truncate text-base font-bold text-brand-700 sm:text-lg dark:text-slate-100">
              {currentTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleDark}
              aria-label={darkMode ? 'লাইট মোড' : 'ডার্ক মোড'}
              className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Viewport Content */}
        <main className="flex-1 px-4 py-5 pb-24 sm:px-6 lg:px-8 lg:py-6 lg:pb-8">
          <div className="mx-auto max-w-[1200px]">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="মোবাইল ন্যাভিগেশন"
        className="no-print fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white lg:hidden dark:border-slate-800 dark:bg-slate-900"
      >
        {visibleNav
          .filter((item) => mobileQuickTabs.includes(item.id))
          .map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium ${
                  active
                    ? 'font-bold text-brand-700 dark:text-gold-400'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium text-slate-500 dark:text-slate-400"
        >
          <Menu className="h-4 w-4" />
          <span>আরও</span>
        </button>
      </nav>

      {/* Mobile Drawer in Official Navy Theme */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-brand-700 text-white shadow-xl">
            <div className="flex items-center justify-between border-b border-gold-500/25 px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <div className="rounded-full bg-white p-0.5 ring-1 ring-gold-500">
                  <img src={logoSrc} alt="লোগো" className="h-8 w-8 rounded-full object-contain" />
                </div>
                <span className="truncate text-sm font-bold text-white">আন নাহদা মাদ্রাসা</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-brand-100 hover:bg-brand-800"
                aria-label="মেনু বন্ধ করুন"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`flex min-h-[44px] w-full items-center gap-3 rounded-lg px-3.5 py-2 text-left text-sm font-medium ${
                      active
                        ? 'bg-forest-700 text-white ring-1 ring-gold-500/60'
                        : 'text-brand-100 hover:bg-brand-800'
                    }`}
                  >
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-gold-400' : ''}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="border-t border-brand-800 bg-brand-800/50 p-4">
              <p className="truncate text-sm font-semibold text-white">{profile?.full_name}</p>
              <p className="mb-3 truncate text-xs text-brand-200">
                {isAdmin ? 'প্রধান অ্যাডমিন' : 'শিক্ষক'}
              </p>
              <button
                type="button"
                onClick={signOut}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-brand-500/50 bg-brand-800 text-sm font-medium text-white hover:bg-rose-700"
              >
                <LogOut className="h-4 w-4" />
                লগআউট
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
