import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import * as Dialog from '@radix-ui/react-dialog';
import * as Select from '@radix-ui/react-select';
import {
  Activity,
  Award,
  BookOpenCheck,
  CalendarClock,
  Check,
  CheckSquare,
  ChevronDown,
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
import { PANEL_LABELS } from '../common/ExamPanel';
import { ROLE_MAP, ROLE_NAVIGATION } from '../../constants/workflow';
import { DossierAuditRail } from './DossierAuditRail';
import { RoleSwitcher } from './RoleSwitcher';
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

function SidebarNavContent({ user, navItems, collapsed = false, onNavigate, onLogout }) {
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
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              title={collapsed ? item.label : undefined}
              aria-label={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center rounded-md text-[13px] font-label font-medium transition-colors duration-150 ease-snappy ${
                  collapsed
                    ? 'w-10 h-10 mx-auto justify-center'
                    : 'gap-2.5 px-3 py-2'
                } ${
                  isActive
                    ? 'bg-utm-soft text-utm font-semibold'
                    : 'text-muted hover:text-ink hover:bg-elevated'
                }`
              }
            >
              <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              {!collapsed && <span className="truncate">{item.label}</span>}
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
  hideAuditRail = false,
}) {
  const {
    user,
    cases,
    activeCaseId,
    activeCase,
    loading,
    quickSwitchRole,
    selectCase,
    resetDemo,
    logout,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readInitialSidebarCollapsed);
  const [pendingRole, setPendingRole] = useState(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const caseSelectorRef = useRef(null);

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

  const examKind = activeCase?.currentStage === 'SEMPRO' ? 'SEMPRO' : 'SIDANG';
  const activeExam = activeCase?.ujianSessions?.findLast((session) => session.jenis === examKind);
  const majelis = activeExam?.majelis || activeCase?.majelis;
  const waliFirst = activeCase?.posisiDosenWali !== 'DP2';
  const demoOptions = [
    { ...ROLE_MAP.mahasiswa, accountRole: 'mahasiswa' },
    ...Object.entries(PANEL_LABELS).map(([key, label]) => {
      const person = majelis?.[key];
      const advisorRole = (key === 'dp1') === waliFirst ? 'dosen_wali' : 'dospem_lain';
      const accountRole = person?.role || (key.startsWith('dp') ? advisorRole : 'penguji');
      const waliBadge = person?.id && person.id === activeCase?.dosenWali?.id ? ' · Dosen Wali' : '';
      return {
        key, accountRole, userId: person?.id,
        homeRoute: key.startsWith('dp') ? '/dosen/majelis' : '/penguji/jadwal',
        label: person ? `${label} · ${person.name}${waliBadge}` : label,
        disabled: key === 'penguji_anggota' && !person,
      };
    }),
    { ...ROLE_MAP.prodi, label: 'Prodi / Koordinator', accountRole: 'prodi' },
    { ...ROLE_MAP.sistem, label: 'Sistem SISRI (API)', accountRole: 'sistem' },
  ];
  const selectedOption = demoOptions.find((item) => item.key === pendingRole);
  const currentOption = demoOptions.find((item) => item.userId && item.userId === user?.id)
    || demoOptions.find((item) => !item.disabled && !item.userId && item.accountRole === roleKey);

  const handleSelectorChange = (value) => {
    if (demoOptions.some((item) => item.key === value)) {
      setPendingRole(value);
    } else {
      selectCase(Number(value));
    }
  };

  const handleRoleSwitch = async () => {
    if (!selectedOption || loading) return;
    const roleMeta = selectedOption;
    try {
      await quickSwitchRole(roleMeta.accountRole, roleMeta.userId);
      setPendingRole(null);
      toast.success(`Beralih ke peran ${roleMeta.label}`, { id: 'role-switch' });
      if (location.pathname !== '/dashboard') {
        navigate(roleMeta.homeRoute);
      }
    } catch {
      toast.error('Gagal mengganti peran aktor.', { id: 'role-switch' });
    }
  };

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
            <Select.Root
              value={activeCaseId ? String(activeCaseId) : ''}
              onValueChange={handleSelectorChange}
              disabled={loading}
            >
              <Select.Trigger
                ref={caseSelectorRef}
                aria-label="Pilih kasus mahasiswa atau peran demo"
                className="inline-flex items-center justify-between gap-2 h-10 px-2.5 rounded-md border border-hairline bg-surface text-xs font-label text-ink hover:border-utm w-[48vw] sm:w-[260px]"
              >
                <span className="flex min-w-0 flex-col items-start">
                  <span className="max-w-full truncate font-medium">
                    {PANEL_LABELS[currentOption?.key] || ROLE_MAP[roleKey]?.label || roleKey}
                  </span>
                  <span className="max-w-full truncate text-[11px] text-muted">
                    <Select.Value placeholder="Pilih mahasiswa" />
                  </span>
                </span>
                <Select.Icon>
                  <ChevronDown className="w-3.5 h-3.5 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
                </Select.Icon>
              </Select.Trigger>
              <Select.Portal>
                <Select.Content
                  position="popper"
                  sideOffset={4}
                  className="z-30 bg-surface border border-hairline rounded-md shadow-subtle p-1 min-w-[240px] max-w-[calc(100vw-1rem)] max-h-[var(--radix-select-content-available-height)]"
                >
                  <Select.Viewport>
                    <Select.Group>
                      <Select.Label className="px-2.5 pt-2 pb-1 text-xs font-label font-medium text-muted">
                        Kasus mahasiswa
                      </Select.Label>
                      {cases.map((item) => (
                        <Select.Item
                          key={item.id}
                          value={String(item.id)}
                          className="relative flex items-center justify-between gap-2 px-2.5 py-2 pr-7 rounded-sm text-xs text-ink cursor-pointer select-none outline-none data-[highlighted]:bg-utm-soft data-[highlighted]:text-utm"
                        >
                          <Select.ItemText>
                            {item.mahasiswa?.name} ({item.mahasiswa?.nim})
                          </Select.ItemText>
                          <span className="font-mono text-xs text-subtle">
                            T{item.stageNumber}
                          </span>
                          <Select.ItemIndicator className="absolute right-2">
                            <Check className="w-3.5 h-3.5 text-utm" strokeWidth={1.75} />
                          </Select.ItemIndicator>
                        </Select.Item>
                      ))}
                      {cases.length === 0 && (
                        <div className="px-2.5 py-2 text-xs text-muted">Belum ada kasus mahasiswa</div>
                      )}
                    </Select.Group>
                    <Select.Separator className="my-1 border-t border-hairline" />
                    <RoleSwitcher options={demoOptions} activeRole={currentOption?.key} />
                  </Select.Viewport>
                </Select.Content>
              </Select.Portal>
            </Select.Root>

            <Dialog.Root
              open={pendingRole !== null}
              onOpenChange={(open) => {
                if (!open && !loading) setPendingRole(null);
              }}
            >
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/40" />
                <Dialog.Content
                  onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    caseSelectorRef.current?.focus();
                  }}
                  className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 bg-surface border border-hairline rounded-lg p-5 shadow-subtle space-y-4"
                >
                  <div className="space-y-1.5">
                    <Dialog.Title className="text-base font-heading font-semibold text-ink">
                      Beralih ke {selectedOption?.label}?
                    </Dialog.Title>
                    <Dialog.Description className="text-sm text-muted">
                      Sesi demo akan beralih ke akun dengan peran ini.
                    </Dialog.Description>
                  </div>
                  <div className="flex items-center justify-end gap-2 pt-2">
                    <Dialog.Close asChild>
                      <button
                        type="button"
                        disabled={loading}
                        className="px-3.5 py-2 rounded-md border border-hairline bg-surface text-[13px] font-label font-medium text-muted hover:text-ink hover:bg-elevated"
                      >
                        Batal
                      </button>
                    </Dialog.Close>
                    <button
                      type="button"
                      onClick={handleRoleSwitch}
                      disabled={loading}
                      className="px-3.5 py-2 rounded-md bg-utm hover:bg-utm-hover text-white text-[13px] font-label font-medium disabled:opacity-60"
                    >
                      {loading ? 'Mengalihkan...' : 'Beralih Peran'}
                    </button>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>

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
                  onNavigate={() => setMobileNavOpen(false)}
                  onLogout={handleLogout}
                />
              </div>
            </aside>
          </div>
        )}

        <main className="flex-1 min-w-0">
          <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-5 space-y-5">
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

            {!hideStepper && activeCase && (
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
