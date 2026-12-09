import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import {
  Activity,
  ArrowRight,
  Award,
  Bell,
  BookOpenCheck,
  CalendarClock,
  CheckSquare,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Cpu,
  FileCheck2,
  GitBranch,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { ROLE_MAP, ROLE_NAVIGATION } from '../../constants/workflow';
import { getNavBadgeCount } from '../../utils/notifications';
import { DossierAuditRail } from './DossierAuditRail';
import { WorkflowStepper } from './WorkflowStepper';

const NAV_ICONS = {
  LayoutDashboard,
  Compass,
  FileCheck2,
  BookOpenCheck,
  CalendarClock,
  QrCode,
  ClipboardCheck,
  CheckSquare,
  Award,
  GitBranch,
  Activity,
  ClipboardList,
  Cpu,
};

const ROLE_INITIALS = {
  mahasiswa: 'MH',
  dosen_wali: 'DW',
  dospem_lain: 'DP',
  prodi: 'PR',
  penguji: 'PG',
  sistem: 'SI',
};

const SIDEBAR_STORAGE_KEY = 'sisri_sidebar_collapsed';

function readInitialSidebarCollapsed() {
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function SidebarNavContent({ user, navItems, notifications = [], collapsed = false, onNavigate, onLogout }) {
  const roleMeta = ROLE_MAP[user?.role] || ROLE_MAP.mahasiswa;
  const roleInitial = ROLE_INITIALS[user?.role] || 'SR';

  return (
    <div className="flex flex-col h-full">
      {collapsed ? (
        <div
          className="py-3.5 px-2 border-b border-hairline flex items-center justify-center"
          title={`${roleMeta.laneLabel} — ${user?.name || 'Pengguna SISRI'}`}
        >
          <span className="w-9 h-9 rounded-md bg-utm-soft text-utm text-xs font-heading font-semibold flex items-center justify-center">
            {roleInitial}
          </span>
        </div>
      ) : (
        <div className="px-4 py-3.5 border-b border-hairline space-y-1.5">
          <span className="inline-flex items-center px-2 py-0.5 rounded-sm bg-utm-soft text-utm text-xs font-label font-semibold">
            {roleMeta.laneLabel}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-heading font-semibold text-ink truncate">
              {user?.name || 'Pengguna SISRI'}
            </p>
            <p className="text-xs font-mono tabular-nums text-muted truncate">
              {user?.nim || user?.nip || user?.username || '-'}
            </p>
          </div>
        </div>
      )}

      <nav
        aria-label="Navigasi Portal SISRI"
        className={`flex-1 py-3 space-y-1 overflow-y-auto ${collapsed ? 'px-2' : 'px-3'}`}
      >
        {navItems.map((item) => {
          const Icon = NAV_ICONS[item.icon] || LayoutDashboard;
          const badgeCount = getNavBadgeCount(item.to, notifications);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              aria-label={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `relative flex items-center rounded-md text-[13px] font-label font-medium transition-colors duration-150 ease-snappy ${
                  collapsed
                    ? 'w-10 h-10 mx-auto justify-center'
                    : 'justify-between gap-2 px-3 py-2'
                } ${
                  isActive
                    ? 'bg-utm-soft text-utm font-semibold'
                    : 'text-muted hover:text-ink hover:bg-elevated'
                }`
              }
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {!collapsed && badgeCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-sm bg-utm text-white font-mono tabular-nums text-[11px] font-semibold leading-none shrink-0">
                  {badgeCount}
                </span>
              )}
              {collapsed && badgeCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-utm"
                />
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className={`border-t border-hairline ${collapsed ? 'p-2' : 'p-3'}`}>
        <button
          type="button"
          onClick={onLogout}
          title={collapsed ? 'Keluar ke Halaman Login' : undefined}
          aria-label="Keluar ke Halaman Login"
          className={`flex items-center rounded-md text-[13px] font-label font-medium text-muted hover:text-semantic-danger hover:bg-semantic-danger-bg/60 transition-colors duration-150 ${
            collapsed
              ? 'w-10 h-10 mx-auto justify-center'
              : 'w-full gap-2 px-3 py-2'
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {!collapsed && <span>Keluar ke Halaman Login</span>}
        </button>
      </div>
    </div>
  );
}

export function AppShell({
  children,
  title,
  subtitle,
  hideStepper = false,
  hideAuditRail = true,
}) {
  const {
    user,
    activeCase,
    notifications = [],
    loading,
    selectCase,
    resetDemo,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readInitialSidebarCollapsed);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifContainerRef = useRef(null);

  useEffect(() => {
    if (!notifOpen) return undefined;
    const handlePointerDown = (event) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [notifOpen]);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };

  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileNavOpen]);

  const roleKey = user?.role || 'mahasiswa';
  const roleLinks = ROLE_NAVIGATION[roleKey] || [];
  const navItems = [
    { to: '/dashboard', label: 'Ringkasan Portal', icon: 'LayoutDashboard' },
    ...roleLinks,
  ];

  const handleConfirmReset = async () => {
    setIsResetting(true);
    try {
      await resetDemo();
      setResetDialogOpen(false);
      toast.success('Data demo berhasil diatur ulang ke kondisi awal.');
    } catch {
      toast.error('Gagal mengatur ulang data demo.');
    } finally {
      setIsResetting(false);
    }
  };

  const handleLogout = () => {
    setMobileNavOpen(false);
    logout();
    navigate('/login');
  };

  const handleStageClick = (stage) => {
    if (roleKey === 'mahasiswa' && stage.route) {
      navigate(stage.route);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <header className="sticky top-0 z-20 bg-surface border-b border-hairline">
        <div className="h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={mobileNavOpen}
              className="lg:hidden p-2 rounded-md border border-hairline bg-surface text-ink hover:bg-elevated"
            >
              <Menu className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleSidebar}
              aria-label={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
              aria-expanded={!sidebarCollapsed}
              title={sidebarCollapsed ? 'Perluas sidebar' : 'Perkecil sidebar'}
              className="hidden lg:inline-flex items-center justify-center w-9 h-9 rounded-md border border-hairline bg-surface text-muted hover:text-ink hover:bg-elevated transition-colors duration-150"
            >
              {sidebarCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <PanelLeftClose className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <Link
              to="/dashboard"
              aria-label="SISRI Terintegrasi"
              className="flex items-center gap-2.5 min-w-0 rounded-md focus-visible:outline-none"
            >
              <div className="w-9 h-9 rounded-md bg-utm text-white flex items-center justify-center shrink-0">
                <GraduationCap className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <div className="hidden sm:block min-w-0">
                <p className="font-heading font-semibold text-sm sm:text-[15px] leading-tight text-ink truncate">
                  SISRI Terintegrasi
                </p>
                <p className="hidden xl:block text-xs text-muted truncate">
                  Teknik Informatika UTM (Model To-Be)
                </p>
              </div>
            </Link>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div ref={notifContainerRef} className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label={`Notifikasi pengajuan (${notifications.length})`}
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center w-9 h-9 rounded-md border border-hairline bg-surface text-muted hover:text-ink hover:border-utm transition-colors duration-150"
              >
                <Bell className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                {notifications.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-utm text-white font-mono tabular-nums text-[10px] font-semibold flex items-center justify-center">
                    {notifications.length}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="region"
                  aria-label="Daftar notifikasi pengajuan"
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] bg-surface border border-hairline rounded-lg shadow-subtle z-30 overflow-hidden"
                >
                  <div className="px-3.5 py-2.5 border-b border-hairline flex items-center justify-between gap-2 bg-elevated">
                    <span className="text-xs font-label font-semibold text-ink">
                      Notifikasi Pengajuan ({notifications.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      aria-label="Tutup notifikasi"
                      className="text-muted hover:text-ink p-0.5 rounded-sm"
                    >
                      <X className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <div className="p-4 text-center text-xs text-muted">
                      Tidak ada pengajuan baru yang menunggu tindakan Anda.
                    </div>
                  ) : (
                    <ul className="divide-y divide-hairline max-h-80 overflow-y-auto">
                      {notifications.map((notif) => (
                        <li key={notif.id}>
                          <button
                            type="button"
                            onClick={async () => {
                              setNotifOpen(false);
                              if (notif.caseId) await selectCase(notif.caseId);
                              if (notif.route) navigate(notif.route);
                            }}
                            className="w-full text-left px-3.5 py-3 hover:bg-canvas transition-colors space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-label font-semibold text-utm">
                                {notif.title}
                              </span>
                              <span className="px-1.5 py-0.5 rounded-sm bg-utm-soft text-utm text-[10px] font-label font-medium shrink-0">
                                {notif.badge}
                              </span>
                            </div>
                            <p className="text-xs text-ink leading-snug">{notif.message}</p>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <Dialog.Root open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
              <Dialog.Trigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label font-medium text-muted hover:text-ink hover:border-slate-300 transition-colors duration-150"
                >
                  <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden md:inline">Reset Demo</span>
                </button>
              </Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
                <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4">
                  <div className="space-y-1.5">
                    <Dialog.Title className="text-base font-heading font-semibold text-ink">
                      Atur Ulang Data Demo?
                    </Dialog.Title>
                    <Dialog.Description className="text-sm text-muted">
                      Progres skripsi, jadwal ujian, dan log akun contoh akan dikembalikan ke kondisi awal demonstrasi.
                    </Dialog.Description>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        disabled={isResetting}
                        className="px-3.5 py-2 rounded-md border border-hairline bg-surface text-[13px] font-label font-medium text-ink hover:bg-elevated"
                      >
                        Batal
                      </button>
                    </Dialog.Close>
                    <button
                      type="button"
                      disabled={isResetting}
                      onClick={handleConfirmReset}
                      className="px-3.5 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60"
                    >
                      {isResetting ? 'Mengatur Ulang...' : 'Ya, Reset Data Demo'}
                    </button>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </div>
      </header>

      <div className="flex-1 flex min-h-0">
        <aside
          aria-label="Sidebar navigasi"
          data-collapsed={sidebarCollapsed ? 'true' : 'false'}
          className={`hidden lg:flex lg:flex-col lg:shrink-0 bg-surface border-r border-hairline transition-[width] duration-200 ease-snappy ${
            sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-60'
          }`}
        >
          <SidebarNavContent
            user={user}
            navItems={navItems}
            notifications={notifications}
            collapsed={sidebarCollapsed}
            onLogout={handleLogout}
          />
        </aside>

        {mobileNavOpen && (
          <div className="fixed inset-0 z-40 lg:hidden flex">
            <div
              className="fixed inset-0 bg-ink/40"
              aria-hidden="true"
              onClick={() => setMobileNavOpen(false)}
            />
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Menu navigasi"
              className="relative z-50 w-64 max-w-[85vw] h-full bg-surface border-r border-hairline flex flex-col"
            >
              <div className="h-14 px-4 flex items-center justify-between border-b border-hairline">
                <span className="font-heading font-semibold text-sm text-ink">
                  Menu Navigasi
                </span>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(false)}
                  aria-label="Tutup menu navigasi"
                  className="p-1.5 rounded-md text-muted hover:text-ink hover:bg-elevated"
                >
                  <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
              <div className="flex-1 min-h-0">
                <SidebarNavContent
                  user={user}
                  navItems={navItems}
                  notifications={notifications}
                  onNavigate={() => setMobileNavOpen(false)}
                  onLogout={handleLogout}
                />
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0">
          <div className="max-w-[1160px] mx-auto px-4 sm:px-6 py-5 space-y-5">
            {notifications.length > 0 && user?.role !== 'mahasiswa' && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 rounded-md bg-semantic-warning-bg border border-amber-200 text-xs text-semantic-warning"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Bell className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span className="truncate">
                    <strong>{notifications[0].title}:</strong> {notifications[0].message}
                    {notifications.length > 1 ? ` (+${notifications.length - 1} lainnya)` : ''}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const first = notifications[0];
                    if (first.caseId) await selectCase(first.caseId);
                    if (first.route) navigate(first.route);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-sm bg-utm text-white font-label font-medium hover:bg-utm-hover shrink-0"
                >
                  <span>Tinjau Sekarang</span>
                  <ArrowRight className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}

            {(title || subtitle) && (
              <div className="space-y-1">
                {title && (
                  <h1 className="text-xl sm:text-2xl font-heading font-semibold tracking-tight text-ink">
                    {title}
                  </h1>
                )}
                {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
              </div>
            )}

            {!hideStepper && roleKey === 'mahasiswa' && activeCase && (
              <WorkflowStepper
                currentStage={activeCase.currentStage}
                stageNumber={activeCase.stageNumber}
                stageStatus={activeCase.stageStatus}
                onStageClick={handleStageClick}
              />
            )}

            {hideAuditRail ? (
              <div className="min-w-0">{children ?? <Outlet />}</div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-5 items-start">
                <div className="min-w-0">{children ?? <Outlet />}</div>
                <DossierAuditRail activeCase={activeCase} loading={loading} />
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

export default AppShell;
