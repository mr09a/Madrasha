import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { LoginPage } from './components/LoginPage';
import { Layout, type NavTab } from './components/Layout';
import { OfflineIndicator } from './components/PWAInstallButton';
import { DashboardView } from './modules/DashboardView';
import { StudentsModule } from './modules/StudentsModule';
import { ClassesSubjectsModule } from './modules/ClassesSubjectsModule';
import { ExamsModule } from './modules/ExamsModule';
import { MarksEntryModule } from './modules/MarksEntryModule';
import { ResultsGradingModule } from './modules/ResultsGradingModule';
import { PrintingModule } from './modules/PrintingModule';
import { PromotionModule } from './modules/PromotionModule';
import { TeachersModule } from './modules/TeachersModule';
import { AuditLogsModule, BackupModule } from './modules/BackupAuditModule';
import { SettingsModule } from './modules/SettingsModule';

const AppContent: React.FC = () => {
  const { profile, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('annahda_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('annahda_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage failure
    }
  }, [darkMode]);

  if (loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-slate-50 text-slate-700 dark:bg-slate-950 dark:text-slate-200">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700 dark:text-gold-400" />
        <p className="text-sm font-medium">আন নাহদা মাদ্রাসা লোড হচ্ছে...</p>
      </div>
    );
  }

  if (!profile) {
    return (
      <>
        <LoginPage />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <>
      <Layout
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode((prev) => !prev)}
      >
        {activeTab === 'dashboard' && <DashboardView onNavigate={setActiveTab} />}
        {activeTab === 'students' && <StudentsModule />}
        {activeTab === 'classes' && <ClassesSubjectsModule />}
        {activeTab === 'exams' && <ExamsModule />}
        {activeTab === 'marks' && <MarksEntryModule />}
        {activeTab === 'results' && <ResultsGradingModule />}
        {activeTab === 'printing' && <PrintingModule />}
        {activeTab === 'promotion' && <PromotionModule />}
        {activeTab === 'teachers' && <TeachersModule />}
        {activeTab === 'backup' && <BackupModule />}
        {activeTab === 'audit' && <AuditLogsModule />}
        {activeTab === 'settings' && <SettingsModule />}
      </Layout>
      <OfflineIndicator />
    </>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <AppContent />
      </AuthProvider>
    </ToastProvider>
  );
}
