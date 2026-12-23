import { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  FileCheck2,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  ScrollText,
  Settings,
  Shield,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { AuditLogsView } from './components/AuditLogsView';
import { DashboardHome } from './components/DashboardHome';
import { ChangePasswordCard } from './components/ForceChangePasswordModal';
import { LoginPage } from './components/LoginPage';
import {
  FacilitiesView,
  GateVerifyView,
  InfoView,
  PermitsView,
  StudentsView,
  SystemSettingsView,
} from './components/OperationsViews';
import { RolesPermissionsView } from './components/RolesPermissionsView';
import { UsersView } from './components/UsersView';
import { apiRequest, ApiError } from './lib/api';
import { hasPermission, ROLE_LABELS, type AuthUser, type StructureMeta } from './lib/types';

const CREST_LOGO = '/assets/aistudio/WhatsApp_Image_2026-12-21_at_09.19.10_53e92aa4.jpeg';

type NavKey =
  | 'dashboard'
  | 'users'
  | 'roles'
  | 'audit'
  | 'students'
  | 'permits'
  | 'gate'
  | 'facilities'
  | 'info'
  | 'settings'
  | 'security';

export default function App() {
  const [booting, setBooting] = useState(true);
  const [needsSetup, setNeedsSetup] = useState(false);
  const [appTitle, setAppTitle] = useState('LQBS Dormitory Management System');
  const [institutionName, setInstitutionName] = useState('Lampung Quranic Boarding School');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [structure, setStructure] = useState<StructureMeta | null>(null);
  const [activeTab, setActiveTab] = useState<NavKey>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const loadBootstrapAndSession = useCallback(async () => {
    setBooting(true);
    try {
      const status = await apiRequest<{ needsSetup: boolean; appTitle: string; institutionName: string }>(
        '/api/auth/bootstrap-status'
      );
      setNeedsSetup(status.needsSetup);
      setAppTitle(status.appTitle);
      setInstitutionName(status.institutionName);

      try {
        const me = await apiRequest<{ user: AuthUser }>('/api/auth/me');
        setUser(me.user);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          setUser(null);
        }
      }
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    loadBootstrapAndSession();
  }, [loadBootstrapAndSession]);

  useEffect(() => {
    if (user && !user.must_change_password) {
      apiRequest<StructureMeta>('/api/meta/structure')
        .then(setStructure)
        .catch(() => {});
    }
  }, [user]);

  async function handleLogout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // Ignore error during logout cleanup
    }
    setUser(null);
    setActiveTab('dashboard');
    setMobileMenuOpen(false);
    loadBootstrapAndSession();
  }

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F8F7] text-[#596861] text-sm">
        Memuat {appTitle}...
      </div>
    );
  }

  if (!user) {
    return (
      <LoginPage
        needsSetup={needsSetup}
        appTitle={appTitle}
        institutionName={institutionName}
        onAuthenticated={(loggedInUser) => {
          setNeedsSetup(false);
          setUser(loggedInUser);
          setActiveTab('dashboard');
        }}
      />
    );
  }

  if (user.must_change_password) {
    return (
      <ChangePasswordCard
        user={user}
        forced
        onSuccess={(updated) => {
          setUser(updated);
          notify('Password berhasil diperbarui. Selamat datang.');
        }}
        onLogout={handleLogout}
      />
    );
  }

  const allNavItems: Array<{ key: NavKey; label: string; icon: React.ReactNode; show: boolean }> = [
    { key: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" />, show: true },
    { key: 'users', label: 'Manajemen Pengguna', icon: <Users className="w-4 h-4" />, show: hasPermission(user, 'users.read') },
    { key: 'roles', label: 'Role & Permission', icon: <Shield className="w-4 h-4" />, show: hasPermission(user, 'roles.manage') },
    { key: 'students', label: user.roles.includes('SANTRI') ? 'Profil & Kamar' : user.roles.includes('ORANG_TUA') ? 'Anak Terhubung' : 'Santri & Pembinaan', icon: <Users className="w-4 h-4" />, show: hasPermission(user, 'students.read_assigned') || hasPermission(user, 'students.read_self') || hasPermission(user, 'parents.read_children') },
    { key: 'permits', label: 'Perizinan', icon: <FileCheck2 className="w-4 h-4" />, show: hasPermission(user, 'permits.read') },
    { key: 'gate', label: 'Verifikasi Gerbang', icon: <QrCode className="w-4 h-4" />, show: hasPermission(user, 'gate.verify') },
    { key: 'facilities', label: 'Sarpras & Laporan', icon: <Wrench className="w-4 h-4" />, show: hasPermission(user, 'facility_reports.create') || hasPermission(user, 'facility_reports.manage') || hasPermission(user, 'inventory.manage') },
    { key: 'info', label: 'Pengumuman & Jadwal', icon: <Calendar className="w-4 h-4" />, show: hasPermission(user, 'announcements.read') || hasPermission(user, 'schedules.read') },
    { key: 'audit', label: 'Audit Log', icon: <ScrollText className="w-4 h-4" />, show: hasPermission(user, 'audit.read') },
    { key: 'settings', label: 'Konfigurasi Sistem', icon: <Settings className="w-4 h-4" />, show: hasPermission(user, 'settings.manage') },
    { key: 'security', label: 'Keamanan Akun', icon: <KeyRound className="w-4 h-4" />, show: true },
  ];
  const navItems = allNavItems.filter((item) => item.show);

  const currentNavLabel = navItems.find((n) => n.key === activeTab)?.label ?? 'Dashboard';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#11221B] text-white">
      <div className="px-5 py-5 border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-white border border-white/20 p-0.5 shrink-0 flex items-center justify-center overflow-hidden">
            <img
              src={CREST_LOGO}
              alt="Logo LQBS"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="font-display text-sm font-semibold text-white truncate">LQBS Dormitory</p>
            <p className="text-[11px] text-white/60 truncate">Sistem Internal</p>
          </div>
        </div>
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 text-white/70 hover:text-white"
          aria-label="Tutup menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {navItems.map((item) => {
          const isActive = activeTab === item.key;
          return (
            <button
              key={item.key}
              onClick={() => {
                setActiveTab(item.key);
                setMobileMenuOpen(false);
              }}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#0F6B4C] text-white'
                  : 'text-white/75 hover:text-white hover:bg-white/8'
              }`}
            >
              <span className="shrink-0">{item.icon}</span>
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10">
        <div className="mb-3 px-1">
          <p className="text-sm font-medium text-white truncate">{user.full_name}</p>
          <p className="text-[11px] text-white/60 truncate">
            {user.roles.map((r) => ROLE_LABELS[r]).join(', ')}
          </p>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-white/15 text-xs font-medium text-white/85 hover:bg-white/10 hover:text-white transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          Keluar dari Sistem
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F6F8F7] text-[#14201B]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[80vw] h-full z-10">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E2E8E5] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#4A5952] hover:text-[#14201B]"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#73827B] hidden sm:inline whitespace-nowrap">LQBS</span>
              <span className="text-[#C5CFC9] hidden sm:inline">/</span>
              <span className="font-medium text-[#14201B] truncate">{currentNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden md:inline font-mono text-xs text-[#64746D] whitespace-nowrap">
              @{user.username}
            </span>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D4DDD8] text-xs font-medium text-[#374840] hover:bg-[#F3F6F4] transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1280px] w-full mx-auto">
          {toast && (
            <div
              role="status"
              className={`mb-5 rounded-lg border px-4 py-3 text-sm flex items-center justify-between gap-3 ${
                toast.type === 'error'
                  ? 'border-[#DC2626]/25 bg-[#FEF2F2] text-[#991B1B]'
                  : 'border-[#0F6B4C]/25 bg-[#EAF4F0] text-[#0D533C]'
              }`}
            >
              <span>{toast.message}</span>
              <button onClick={() => setToast(null)} className="text-current opacity-70 hover:opacity-100">
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {activeTab === 'dashboard' && (
            <DashboardHome user={user} onNavigate={(t) => setActiveTab(t as NavKey)} />
          )}
          {activeTab === 'users' && (
            <UsersView currentUser={user} structure={structure} onNotify={notify} />
          )}
          {activeTab === 'roles' && <RolesPermissionsView onNotify={notify} />}
          {activeTab === 'audit' && <AuditLogsView />}
          {activeTab === 'students' && <StudentsView user={user} onNotify={notify} />}
          {activeTab === 'permits' && <PermitsView user={user} onNotify={notify} />}
          {activeTab === 'gate' && <GateVerifyView onNotify={notify} />}
          {activeTab === 'facilities' && (
            <FacilitiesView user={user} structure={structure} onNotify={notify} />
          )}
          {activeTab === 'info' && <InfoView user={user} onNotify={notify} />}
          {activeTab === 'settings' && <SystemSettingsView onNotify={notify} />}
          {activeTab === 'security' && (
            <div className="space-y-5">
              <div className="pb-4 border-b border-[#E2E8E5]">
                <h1 className="font-display text-2xl font-semibold text-[#14201B] tracking-tight">
                  Keamanan Akun
                </h1>
                <p className="text-sm text-[#596861] mt-1">
                  Perbarui password akun internal Anda secara berkala.
                </p>
              </div>
              <ChangePasswordCard
                user={user}
                onSuccess={(updated, msg) => {
                  setUser(updated);
                  notify(msg || 'Password berhasil diperbarui.');
                }}
              />
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
