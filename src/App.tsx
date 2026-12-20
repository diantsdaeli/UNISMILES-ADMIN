import React from 'react';
import { LogOut, Search } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { Dashboard } from './pages/Dashboard';
import { TemplateManagement } from './pages/TemplateManagement';
import { AIAgent } from './pages/AIAgent';
import { NotificationBell } from './components/NotificationBell';
import { ThemeToggle } from './components/ThemeToggle';
import { Waves } from './components/Waves';
import { useTheme } from './lib/theme';
import { SessionRepository } from './pages/SessionRepository';
import { KioskManager } from './pages/KioskManager';
import { Analytics } from './pages/Analytics';
import { SettingsPage } from './pages/Settings';
import { UserManager } from './pages/UserManager';
import { Auth } from './pages/Auth';
import { Stickers } from './pages/Stickers';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';

import { AuthProvider, useAuth, ErrorBoundary } from './components/AuthProvider';
import { ProtectedRoute } from './components/ProtectedRoute';
import { Toaster, toast } from 'sonner';

import { TemplateProvider } from './TemplateContext';
import { KioskProvider } from './KioskContext';
import { AgentProvider } from './AgentContext';
import { SessionProvider } from './SessionContext';

function SuperAdminRoute({ children }: { children: React.ReactNode }) {
  const { isSuperAdmin, loading, sessionVerified } = useAuth();

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-well">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-primary">Memverifikasi Sesi...</p>
        </div>
      </div>
    );
  }

  if (!sessionVerified || !isSuperAdmin) {
    toast.error('Akses Ditolak: Halaman ini hanya dapat diakses oleh Super Admin.');
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function AppContent() {
  const { user, role, loading, sessionVerified, isSuperAdmin, logout } = useAuth();
  const location = useLocation();

  const handleLogout = () => {
    logout();
  };

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center bg-well">
        <div className="flex flex-col items-center gap-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-primary">Memverifikasi Sesi...</p>
        </div>
      </div>
    );
  }

  if (!user || !sessionVerified) {
    return <Auth />;
  }

  return (
    <div className="relative isolate flex h-screen overflow-hidden">
      <div className="absolute inset-0 -z-10 opacity-60"><Waves /></div>
      <Sidebar role={role} />
      
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Top Header */}
        <header className="h-20 flex-shrink-0 px-8 flex items-center justify-between gap-6 z-40">
          <div className="relative w-full max-w-96 group">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted group-focus-within:text-primary transition-colors" />
            <input
              aria-label="Cari"
              placeholder="Search anything..."
              className="w-full h-11 bg-card border border-line rounded-full pl-11 pr-4 outline-none focus:border-sky transition-colors text-sm text-foreground placeholder:text-muted"
            />
          </div>

          <div className="flex items-center gap-5">
            <div className="hidden md:flex items-center gap-2 text-sm text-muted whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              System online
            </div>

            <ThemeToggle />
            <NotificationBell />

            <div className="relative group/avatar">
              <button type="button" aria-haspopup="true" className="flex items-center gap-3 text-left cursor-pointer">
                <span className="w-10 h-10 rounded-full bg-primary text-primary-foreground text-sm font-semibold flex items-center justify-center">
                  {(user.displayName || user.full_name || 'A').charAt(0).toUpperCase()}
                </span>
                <span className="hidden lg:block">
                  <span className="block text-sm font-semibold whitespace-nowrap">{user.displayName || user.full_name || 'Admin'}</span>
                  <span className="block text-xs text-muted whitespace-nowrap">
                    {isSuperAdmin ? 'Super Admin' : (user.partner_name ? `Mitra: ${user.partner_name}` : 'Admin Mitra')}
                  </span>
                </span>
              </button>
              <div className="absolute right-0 top-full pt-2 w-48 hidden group-hover/avatar:block group-focus-within/avatar:block">
                <div className="glass-panel p-2 shadow-soft">
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-sm font-semibold text-secondary hover:bg-well rounded-full transition-colors cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>
        <div className="star-rule mx-8 flex-shrink-0" aria-hidden />

        {/* Content Area */}
        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard onNavigate={() => {}} />} />
            <Route path="/templates" element={<TemplateManagement />} />
            <Route path="/templates/stickers" element={<Stickers />} />
            <Route path="/ai-gen" element={<AIAgent />} />
            <Route path="/storyboard" element={<Navigate to="/templates" replace />} />
            <Route path="/sessions" element={<SessionRepository />} />
            <Route path="/kiosks" element={<KioskManager />} />
            <Route 
              path="/analytics" 
              element={
                <SuperAdminRoute>
                  <Analytics />
                </SuperAdminRoute>
              } 
            />
            <Route 
              path="/users" 
              element={
                <SuperAdminRoute>
                  <UserManager />
                </SuperAdminRoute>
              } 
            />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function App() {
  const theme = useTheme();
  return (
    <ErrorBoundary>
      <Toaster position="top-right" expand={false} richColors theme={theme} />
      <AuthProvider>
        <TemplateProvider>
          <KioskProvider>
            <SessionProvider>
              <AgentProvider>
                <AppContent />
              </AgentProvider>
            </SessionProvider>
          </KioskProvider>
        </TemplateProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}

