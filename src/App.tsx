import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronRight, Hexagon, Loader2, LogOut, Menu, Settings, ShieldAlert, User } from 'lucide-react';
import { setInMemoryAuthToken, signOut } from '../lib/auth-client';
import { LoginScreen } from './components/auth/LoginScreen';
import { FoundationShowcase } from './components/FoundationShowcase';
import { ModuleMenuPlaceholder } from './components/ModuleMenuPlaceholder';
import { ProfileSettingsModal } from './components/ProfileSettingsModal';
import { BusinessIdentityPage } from './components/business-management/BusinessIdentityPage';
import { BusinessTaxPage } from './components/business-management/BusinessTaxPage';
import { BusinessDirectoryPage } from './components/business-management/BusinessDirectoryPage';
import { OrganizationMappingPage } from './components/business-management/OrganizationMappingPage';
import { BranchLocationPage } from './components/business-management/BranchLocationPage';
import { WarehousePage } from './components/business-management/WarehousePage';
import { UsersPage } from './components/business-management/UsersPage';
import { RolesPermissionsPage } from './components/business-management/RolesPermissionsPage';
import { PlatformDashboardPage } from './components/platform/PlatformDashboardPage';
import { PlatformTenantsPage } from './components/platform/PlatformTenantsPage';
import { PlatformPackagesPage } from './components/platform/PlatformPackagesPage';
import { PlatformSettingsPage } from './components/platform/PlatformSettingsPage';
import { EmployeePage } from './components/hr/EmployeePage';
import { DepartmentPage } from './components/hr/DepartmentPage';
import { PositionPage } from './components/hr/PositionPage';
import { CategoryPage } from './components/products/CategoryPage';
import { UnitPage } from './components/products/UnitPage';
import { ProductPage } from './components/products/ProductPage';
import { VehiclePage } from './components/products/VehiclePage';
import { PriceListPage } from './components/products/PriceListPage';
import { InventoryPage } from './components/inventory/InventoryPage';
import { CrmPage } from './components/crm/CrmPage';
import { SalesPage } from './components/sales/SalesPage';
import { PurchasingPage } from './components/purchasing/PurchasingPage';
import { OpsPage } from './components/ops/OpsPage';
import { FinancePage } from './components/finance/FinancePage';
import { AccountingPage } from './components/accounting/AccountingPage';
import { ReportsPage } from './components/reports/ReportsPage';
import { MainDashboard } from './components/dashboard/MainDashboard';
import { canUserAccessMenu, findActiveNavMeta, findParentGroupId, navSections } from './config/navigation';
import { Button, PageHeader, StatusBadge, ToastBanner, setGlobalToastConfig } from './components/ui';
import type { DomainContextShell, PlatformBranding, TenantShell, UserRole, UserShell } from './types/erp';

const DEFAULT_PLATFORM_BRANDING: PlatformBranding = {
  platformName: 'Zyvora Enterprise ERP',
  platformLogoUrl: '',
  platformTagline: 'Grow Smarter. Operate Better.',
  footerCopyright: 'Zyvora Enterprise ERP • Built for a Smarter Business',
};

export default function App() {
  const [activePage, setActivePage] = useState<string>('dashboard');
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [authStatus, setAuthStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading');
  const [hasUsers, setHasUsers] = useState<boolean>(true);
  const [allowSelfSignup, setAllowSelfSignup] = useState<boolean>(true);
  const [domainContext, setDomainContext] = useState<DomainContextShell | null>(null);
  const [domainError, setDomainError] = useState<string>('');
  const [signingOut, setSigningOut] = useState(false);
  const [platformBranding, setPlatformBranding] = useState<PlatformBranding>(DEFAULT_PLATFORM_BRANDING);
  const [sidebarLogoError, setSidebarLogoError] = useState(false);
  const [business, setBusiness] = useState<TenantShell>({
    id: '9f4c2a80-7b1e-4d3a-9e8c-1b2a3c4d5e6f',
    tenantId: '11111111-1111-4111-8111-111111111111',
    code: 'BUS001001',
    name: 'Hizaki Wedding Planner',
    tier: 'ENTERPRISE',
  });
  const [user, setUser] = useState<UserShell>({
    name: '',
    email: '',
    initials: 'U',
    role: 'STAFF',
    permissions: ['business_profile:read', 'org_structure:read'],
  });
  const [availableRoles, setAvailableRoles] = useState<string[]>([
    'OWNER',
    'SUPER_ADMIN',
    'ADMIN',
    'STAFF',
    'VIEWER',
  ]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [profileSettingsOpen, setProfileSettingsOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const loadAvailableRoles = useCallback(async () => {
    try {
      const res = await fetch('/api/access-control/roles', { credentials: 'include' });
      if (!res.ok) return;
      const payload = await res.json();
      if (Array.isArray(payload?.data) && payload.data.length > 0) {
        setAvailableRoles(payload.data.map((r: { code: string }) => r.code));
      }
    } catch {
      // Keep default role list if actor lacks roles:read or request fails
    }
  }, []);

  const loadShellContext = useCallback(async () => {
    try {
      const res = await fetch('/api/shell/context', { credentials: 'include' });
      if (!res.ok) {
        setAuthStatus('unauthenticated');
        return;
      }
      const payload = await res.json();
      if (payload?.platformBranding) {
        setPlatformBranding({
          platformName: payload.platformBranding.platformName || DEFAULT_PLATFORM_BRANDING.platformName,
          platformLogoUrl: payload.platformBranding.platformLogoUrl || '',
          platformTagline: payload.platformBranding.platformTagline || DEFAULT_PLATFORM_BRANDING.platformTagline,
          footerCopyright: payload.platformBranding.footerCopyright || DEFAULT_PLATFORM_BRANDING.footerCopyright,
          toastStyle: payload.platformBranding.toastStyle,
          toastPosition: payload.platformBranding.toastPosition,
          toastDuration: payload.platformBranding.toastDuration,
        });
        if (
          payload.platformBranding.toastStyle ||
          payload.platformBranding.toastPosition ||
          payload.platformBranding.toastDuration !== undefined
        ) {
          setGlobalToastConfig({
            style: payload.platformBranding.toastStyle,
            position: payload.platformBranding.toastPosition,
            duration: payload.platformBranding.toastDuration,
          });
        }
        setSidebarLogoError(false);
      }
      if (typeof payload?.hasUsers === 'boolean') {
        setHasUsers(payload.hasUsers);
      }
      if (typeof payload?.allowSelfSignup === 'boolean') {
        setAllowSelfSignup(payload.allowSelfSignup);
      }
      setDomainContext(payload?.domainContext ?? null);
      setDomainError(typeof payload?.domainError === 'string' ? payload.domainError : '');
      if (!payload?.authenticated || !payload?.user) {
        setAuthStatus('unauthenticated');
        return;
      }
      if (payload.tenant) {
        setBusiness(payload.tenant);
      }
      setUser(payload.user);
      setAvatarError(false);
      setAuthStatus('authenticated');
      if (payload.user?.role === 'SUPER_ADMIN') {
        void loadAvailableRoles();
      }
    } catch {
      setAuthStatus('unauthenticated');
    }
  }, [loadAvailableRoles]);

  useEffect(() => {
    void loadShellContext();
  }, [loadShellContext]);

  useEffect(() => {
    document.title = platformBranding.platformName || DEFAULT_PLATFORM_BRANDING.platformName;
  }, [platformBranding.platformName]);

  useEffect(() => {
    setAvatarError(false);
  }, [user.avatarUrl]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  useEffect(() => {
    if (authStatus === 'authenticated' && activePage !== 'dashboard') {
      if (!canUserAccessMenu(activePage, user.role, user.permissions)) {
        setActivePage('dashboard');
        setOpenGroupId(null);
      }
    }
  }, [authStatus, user.role, user.permissions, activePage]);

  async function handleSignOut() {
    setSigningOut(true);
    setProfileMenuOpen(false);
    setProfileSettingsOpen(false);
    try {
      await signOut();
    } catch {
      // Clear client session state even if request fails
    } finally {
      setInMemoryAuthToken(null);
      setSigningOut(false);
      setHasUsers(true);
      setAuthStatus('unauthenticated');
      setActivePage('dashboard');
      setOpenGroupId(null);
      setToastMessage(null);
    }
  }

  async function handleRoleSwitch(nextRole: UserRole) {
    try {
      const res = await fetch('/api/shell/active-role', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role: nextRole }),
      });
      if (!res.ok) return;
      const payload = await res.json();
      if (payload?.user) {
        setUser(payload.user);
        if (payload.user.role === 'SUPER_ADMIN') {
          void loadAvailableRoles();
        }
      }
    } catch {
      // Ignore transient network errors
    }
  }

  function toggleGroup(groupId: string) {
    if (sidebarCollapsed) {
      setSidebarCollapsed(false);
      setOpenGroupId(groupId);
      return;
    }
    setOpenGroupId((prev) => (prev === groupId ? null : groupId));
  }

  function navigateTo(page: string) {
    setActivePage(page);
    setOpenGroupId(findParentGroupId(page));
  }

  const activeNavMeta = findActiveNavMeta(activePage);

  if (authStatus === 'loading') {
    return (
      <div className="min-h-screen bg-[#F4F7FA] flex items-center justify-center p-6">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
          <Loader2 className="w-4 h-4 animate-spin text-[#0D5C7A]" />
          <span>Memeriksa sesi autentikasi...</span>
        </div>
      </div>
    );
  }

  if (authStatus === 'unauthenticated') {
    return (
      <LoginScreen
        hasUsers={hasUsers}
        allowSelfSignup={allowSelfSignup}
        platformBranding={platformBranding}
        domainContext={domainContext}
        domainError={domainError}
        onClearDomainSession={async () => {
          await handleSignOut();
          await loadShellContext();
        }}
        onAuthenticated={async () => {
          await loadShellContext();
          setActivePage('dashboard');
          setOpenGroupId(null);
          setToastMessage(`Berhasil masuk ke ${platformBranding.platformName || 'Zyvora Enterprise ERP'}.`);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F4F7FA] text-slate-900">
      {/* Mobile Sidebar Backdrop */}
      {!sidebarCollapsed && (
        <div
          className="fixed inset-0 bg-slate-900/30 z-45 md:hidden backdrop-blur-xs"
          onClick={() => setSidebarCollapsed(true)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`${
          sidebarCollapsed ? '-translate-x-full md:translate-x-0 md:w-[72px]' : 'translate-x-0 w-[272px]'
        } fixed md:sticky top-0 h-screen z-50 shrink-0 bg-white border-r border-slate-200 flex flex-col transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] overflow-hidden no-print shadow-xl md:shadow-none`}
      >
        <div
          className={`h-14 flex items-center border-b border-slate-100 shrink-0 ${
            sidebarCollapsed ? 'justify-center px-2' : 'px-4 gap-2.5'
          }`}
        >
          {platformBranding.platformLogoUrl && !sidebarLogoError ? (
            <img
              src={platformBranding.platformLogoUrl}
              alt={platformBranding.platformName}
              onError={() => setSidebarLogoError(true)}
              title={platformBranding.platformName}
              className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-100 p-0.5 shrink-0"
            />
          ) : (
            <div
              className="w-8 h-8 rounded-lg bg-[#0D5C7A] text-white flex items-center justify-center shrink-0"
              title={platformBranding.platformName}
            >
              <Hexagon className="w-4 h-4" />
            </div>
          )}
          {!sidebarCollapsed && (
            <div className="leading-tight min-w-0 whitespace-nowrap">
              {platformBranding.platformName === 'Zyvora Enterprise ERP' ? (
                <>
                  <span className="text-sm font-bold text-slate-900 block truncate">Zyvora</span>
                  <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase block">
                    ENTERPRISE ERP
                  </span>
                </>
              ) : (
                <>
                  <span className="text-sm font-bold text-slate-900 block truncate">
                    {platformBranding.platformName}
                  </span>
                  <span className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase block">
                    ENTERPRISE ERP
                  </span>
                </>
              )}
            </div>
          )}
        </div>

        <div className="sidebar-scroll flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 space-y-1">
          {(() => {
            const canSeeMenu = (menuId: string) => canUserAccessMenu(menuId, user.role, user.permissions);

            return navSections
              .filter((section) => !section.requiredRole || section.requiredRole === user.role)
              .flatMap((section) => section.groups)
              .filter((grp) => !grp.requiredRole || grp.requiredRole === user.role)
              .map((grp) => {
                if (grp.page && !canSeeMenu(grp.page)) return null;
                const visibleChildren = grp.children
                  ? grp.children.filter((c) => canSeeMenu(c.id))
                  : undefined;
                if (visibleChildren && visibleChildren.length === 0) return null;

                const isDirectActive = grp.page && activePage === grp.page;
                const hasActiveChild = visibleChildren?.some(
                  (c) =>
                    c.id === activePage ||
                    (c.id === 'bm-le-entity-info' && activePage.startsWith('bm-le-'))
                );
                const isExpanded = !sidebarCollapsed && openGroupId === grp.id;

                if (grp.page) {
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => {
                        navigateTo(grp.page!);
                        if (window.innerWidth < 768) setSidebarCollapsed(true);
                      }}
                      title={sidebarCollapsed ? grp.label : undefined}
                      aria-label={grp.label}
                      className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        sidebarCollapsed ? 'justify-center h-10 px-0' : 'justify-between px-3 py-2'
                      } ${
                        isDirectActive
                          ? 'bg-[#E6F4FA] text-[#0D5C7A] font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className={`flex items-center min-w-0 ${sidebarCollapsed ? '' : 'gap-2.5'}`}>
                        <span className="shrink-0">{grp.icon}</span>
                        {!sidebarCollapsed && <span className="truncate">{grp.label}</span>}
                      </span>
                    </button>
                  );
                }

                return (
                  <div key={grp.id} className="space-y-0.5">
                    <button
                      type="button"
                      onClick={() => toggleGroup(grp.id)}
                      title={sidebarCollapsed ? grp.label : undefined}
                      aria-label={grp.label}
                      aria-expanded={isExpanded}
                      className={`w-full flex items-center rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                        sidebarCollapsed ? 'justify-center h-10 px-0' : 'justify-between px-3 py-2'
                      } ${
                        hasActiveChild || isExpanded
                          ? 'bg-[#E6F4FA] text-[#0D5C7A] font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className={`flex items-center min-w-0 ${sidebarCollapsed ? '' : 'gap-2.5'}`}>
                        <span className="shrink-0">{grp.icon}</span>
                        {!sidebarCollapsed && <span className="truncate">{grp.label}</span>}
                      </span>
                      {!sidebarCollapsed && (
                        <ChevronRight
                          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                            isExpanded ? 'rotate-90 text-[#0D5C7A]' : 'rotate-0'
                          }`}
                        />
                      )}
                    </button>
                    {!sidebarCollapsed && visibleChildren && (
                      <div
                        key={`${grp.id}-panel`}
                        aria-hidden={!isExpanded}
                        className={`grid transition-[grid-template-rows,opacity] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                          isExpanded
                            ? 'grid-rows-[1fr] opacity-100'
                            : 'grid-rows-[0fr] opacity-0 pointer-events-none'
                        }`}
                      >
                        <div className="overflow-hidden">
                          <div
                            className={`ml-4 pl-3 border-l border-slate-200 space-y-0.5 py-1 transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                              isExpanded ? 'translate-y-0' : '-translate-y-1.5'
                            }`}
                          >
                            {visibleChildren.map((child) => {
                              const active =
                                activePage === child.id ||
                                (child.id === 'bm-le-entity-info' &&
                                  activePage.startsWith('bm-le-'));
                              return (
                                <button
                                  key={child.id}
                                  type="button"
                                  tabIndex={isExpanded ? 0 : -1}
                                  onClick={() => {
                                    navigateTo(child.id);
                                    if (window.innerWidth < 768) setSidebarCollapsed(true);
                                  }}
                                  title={child.label}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors duration-200 truncate ${
                                    active
                                      ? 'bg-[#EFF8FC] text-[#0D5C7A] font-semibold'
                                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                                  }`}
                                >
                                  {child.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              });
          })()}
        </div>


      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-14 bg-white border-b border-slate-200 px-4 sm:px-5 flex items-center justify-between gap-3 sm:gap-4 shrink-0 no-print">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 transition-colors"
            aria-label="Toggle Sidebar"
            aria-expanded={!sidebarCollapsed}
            title={sidebarCollapsed ? 'Perluas Sidebar' : 'Kecilkan Sidebar'}
          >
            <Menu className="w-4 h-4" />
          </button>

          <div className="relative" ref={profileMenuRef}>
            <button
              type="button"
              onClick={() => setProfileMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={profileMenuOpen}
              className="flex items-center gap-2.5 pl-2.5 pr-1.5 py-1 rounded-xl border border-transparent hover:border-slate-200 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D5C7A]/25"
            >
              <span className="text-xs font-semibold text-slate-700 truncate max-w-[140px] sm:max-w-[220px] whitespace-nowrap">
                {user.name || 'Pengguna'}
              </span>
              <span className="w-8 h-8 rounded-full border border-sky-200 bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center overflow-hidden shrink-0">
                {user.avatarUrl && !avatarError ? (
                  <img
                    src={user.avatarUrl}
                    alt={user.name || 'Foto Profil'}
                    onError={() => setAvatarError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-4 h-4" />
                )}
              </span>
            </button>

            {profileMenuOpen && (
              <div
                role="menu"
                aria-label="Menu Profil Pengguna"
                className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-lg shadow-slate-900/10 py-1.5 z-50"
              >
                <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
                  <span className="w-10 h-10 rounded-full border border-sky-200 bg-[#E6F4FA] text-[#0D5C7A] flex items-center justify-center overflow-hidden shrink-0">
                    {user.avatarUrl && !avatarError ? (
                      <img
                        src={user.avatarUrl}
                        alt={user.name || 'Foto Profil'}
                        onError={() => setAvatarError(true)}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <User className="w-5 h-5" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {user.name || 'Pengguna'}
                    </p>
                    <div className="flex items-center">
                      <StatusBadge label={user.role} tone="info" />
                    </div>
                  </div>
                </div>

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      setProfileSettingsOpen(true);
                    }}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#0D5C7A] transition-colors text-left"
                  >
                    <Settings className="w-3.5 h-3.5 shrink-0" />
                    <span>Pengaturan</span>
                  </button>
                </div>

                <div className="my-1 border-t border-slate-100" />

                <div className="py-1">
                  <button
                    type="button"
                    role="menuitem"
                    disabled={signingOut}
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-2.5 px-4 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 transition-colors text-left disabled:opacity-50"
                  >
                    {signingOut ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    ) : (
                      <LogOut className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span>{signingOut ? 'Keluar...' : 'Keluar'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </header>

        <ToastBanner message={toastMessage} onClose={() => setToastMessage(null)} />

        <ProfileSettingsModal
          open={profileSettingsOpen}
          onClose={() => setProfileSettingsOpen(false)}
          user={user}
          tenantId={business.tenantId}
          businessId={business.id}
          onProfileUpdated={(updatedUser) => {
            setUser(updatedUser);
            setAvatarError(false);
            setToastMessage('Pengaturan profil berhasil diperbarui.');
          }}
          onNotify={(message) => setToastMessage(message)}
        />

        <main className="flex-1 p-4 sm:p-5 lg:p-6 max-w-[1440px] w-full mx-auto">
          {!canUserAccessMenu(activePage, user.role, user.permissions) ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3 max-w-lg mx-auto mt-8">
              <div className="w-12 h-12 mx-auto rounded-full bg-amber-50 text-amber-600 flex items-center justify-center">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Akses Terbatas</h3>
              <p className="text-xs text-slate-500">
                Peran Anda ({user.role}) tidak memiliki hak akses untuk membuka atau mengelola menu ini. Menu telah disembunyikan dari navigasi Anda.
              </p>
              <Button variant="primary" size="sm" onClick={() => navigateTo('dashboard')}>
                Kembali ke Dashboard
              </Button>
            </div>
          ) : (
            <>
              {activePage === 'ui-foundation' && <FoundationShowcase />}

          {activePage === 'bm-pb-profile' && (
            <BusinessIdentityPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onBusinessUpdated={(updated) =>
                setBusiness((prev) => ({
                  ...prev,
                  id: updated.id,
                  tenantId: updated.tenantId,
                  code: updated.code,
                  name: updated.name,
                }))
              }
            />
          )}

          {activePage === 'bm-pb-tax-config' && (
            <BusinessTaxPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onSelectBusiness={(selected) =>
                setBusiness((prev) => ({
                  ...prev,
                  id: selected.id,
                  tenantId: selected.tenantId,
                  code: selected.code,
                  name: selected.name,
                }))
              }
            />
          )}

          {activePage === 'bm-pb-mapping' && (
            <OrganizationMappingPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onSelectBusiness={(selected) =>
                setBusiness((prev) => ({
                  ...prev,
                  id: selected.id,
                  tenantId: selected.tenantId,
                  code: selected.code,
                  name: selected.name,
                }))
              }
            />
          )}

          {activePage === 'bm-pb-branches' && (
            <BranchLocationPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onSelectBusiness={(selected) =>
                setBusiness((prev) => ({
                  ...prev,
                  id: selected.id,
                  tenantId: selected.tenantId,
                  code: selected.code,
                  name: selected.name,
                }))
              }
            />
          )}

          {activePage === 'platform-dashboard' && (
            <PlatformDashboardPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              onNavigate={navigateTo}
            />
          )}

          {activePage === 'platform-tenants' && (
            <PlatformTenantsPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              onTenantUpdated={() => {
                void loadShellContext();
              }}
            />
          )}

          {activePage === 'platform-users' && (
            <UsersPage
              tenantId={business.tenantId}
              businessId={business.id}
              currentUserId={user.id}
              userRole={user.role}
              permissions={user.permissions}
              onUserUpdated={() => {
                void loadShellContext();
              }}
            />
          )}

          {activePage === 'platform-access' && (
            <RolesPermissionsPage
              tenantId={business.tenantId}
              businessId={business.id}
              currentUserRole={user.role}
              permissions={user.permissions}
              onPermissionsChanged={() => {
                void loadShellContext();
                void loadAvailableRoles();
              }}
            />
          )}

          {activePage === 'platform-packages' && (
            <PlatformPackagesPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
            />
          )}

          {activePage === 'platform-settings' && (
            <PlatformSettingsPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              onSettingsUpdated={() => {
                void loadShellContext();
              }}
            />
          )}



          {activePage === 'hr-karyawan' && (
            <EmployeePage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'hr-departemen' && (
            <DepartmentPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'hr-jabatan' && (
            <PositionPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'dashboard' && (
            <div className="space-y-5">
              <PageHeader breadcrumbs={['Dashboard']} />
              <MainDashboard
                user={{ ...user, id: user.id || '' }}
                tenantId={business.tenantId}
                businessId={business.id}
                onNavigate={navigateTo}
                onNotify={(msg) => setToastMessage(msg)}
              />
            </div>
          )}

          {activePage === 'prod-produk' && (
            <ProductPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'prod-kendaraan' && (
            <VehiclePage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'prod-kategori' && (
            <CategoryPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'prod-satuan' && (
            <UnitPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage === 'prod-harga' && (
            <PriceListPage
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage.startsWith('inv-') && (
            <InventoryPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
            />
          )}

          {activePage.startsWith('rep-') && (
            <ReportsPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {activePage.startsWith('crm-') && (
            <CrmPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {activePage.startsWith('sales-') && (
            <SalesPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {activePage.startsWith('ops-') && (
            <OpsPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {(activePage === 'fin-kas-bank' ||
            activePage === 'fin-penerimaan-pembayaran' ||
            activePage === 'fin-penerimaan' ||
            activePage === 'fin-pembayaran-hutang' ||
            activePage === 'fin-pengeluaran-operasional' ||
            activePage === 'fin-pengeluaran' ||
            activePage === 'fin-piutang' ||
            activePage === 'fin-master-kas' ||
            activePage === 'fin-utang' ||
            activePage === 'fin-transfer-dana' ||
            activePage === 'fin-report-transaksi' ||
            activePage === 'fin-rekonsiliasi-bank') && (
            <FinancePage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {activePage.startsWith('acc-') && (
            <AccountingPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {(activePage === 'purch-permintaan' ||
            activePage === 'purch-pesanan' ||
            activePage === 'purch-penerimaan' ||
            activePage === 'purch-tagihan') && (
            <PurchasingPage
              pageId={activePage}
              tenantId={business.tenantId}
              businessId={business.id}
              userRole={user.role}
              permissions={user.permissions}
              onNavigate={navigateTo}
            />
          )}

          {![
            'dashboard',
            'ui-foundation',
            'bm-pb-profile',
            'bm-pb-tax-config',
            'bm-pb-mapping',
            'bm-pb-branches',
            'platform-dashboard',
            'platform-tenants',
            'platform-users',
            'platform-access',
            'platform-packages',
            'platform-settings',
            'hr-karyawan',
            'hr-departemen',
            'hr-jabatan',
            'prod-produk',
            'prod-kendaraan',
            'prod-kategori',
            'prod-satuan',
            'prod-harga',
            'inv-ringkasan',
            'inv-gudang',
            'inv-penerimaan',
            'inv-pengeluaran',
            'inv-transfer',
            'inv-penyesuaian',
            'inv-opname',
            'inv-valuation',
            'crm-pelanggan',
            'crm-prospek',
            'crm-supplier',
            'crm-aktivitas',
            'crm-followup',
            'sales-penawaran',
            'sales-pesanan',
            'sales-faktur',
            'sales-pengiriman',
            'purch-permintaan',
            'purch-pesanan',
            'purch-penerimaan',
            'purch-tagihan',
            'ops-kalender',
            'ops-jadwal',
            'ops-resource',
            'ops-checkin',
            'ops-penyelesaian',
            'fin-kas-bank',
            'fin-penerimaan-pembayaran',
            'fin-penerimaan',
            'fin-pembayaran-hutang',
            'fin-pengeluaran-operasional',
            'fin-pengeluaran',
            'fin-piutang',
            'fin-master-kas',
            'fin-utang',
            'fin-transfer-dana',
            'fin-report-transaksi',
            'fin-rekonsiliasi-bank',
            'acc-daftar-akun',
            'acc-jurnal-umum',
            'acc-buku-besar',
            'acc-neraca-saldo',
            'acc-aset-tetap',
            'acc-penyusutan',
            'acc-tutup-buku',
            'rep-penjualan',
            'rep-pembelian',
            'rep-persediaan',
            'rep-booking',
            'rep-keuangan',
            'rep-pajak',
            'rep-profitabilitas',
            'rep-hr',
          ].includes(activePage) &&
            activeNavMeta && (
              <ModuleMenuPlaceholder meta={activeNavMeta} onNavigate={navigateTo} />
            )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
