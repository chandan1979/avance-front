import { createElement, lazy, Suspense, useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import Icon from "../../shared/components/Icon";
import ErrorBoundary from "../../app/ErrorBoundary";
import { canAccessPage } from "../../shared/utils/permissions";
import "./AdminLayout.css";
import "./AdminLayout.responsive.css";

const readRoute = () => window.location.hash.replace(/^#\/?/, "") || "dashboard";
const WORKSPACE_PAGES = new Map([
  ["dashboard", lazy(() => import("../../features/dashboard/DashboardPage"))],
  ["leads", lazy(() => import("../../features/leads/LeadsPage"))],
  ["assign-leads", lazy(() => import("../../features/leads/AssignLeadsPage"))],
  ["users", lazy(() => import("../../features/users/UsersPage"))],
  ["import-customers", lazy(() => import("../../features/customers/CustomersPage"))],
  ["calls", lazy(() => import("../../features/calls/CallsPage"))],
  ["batch-details", lazy(() => import("../../features/batch/BatchPage"))],
  ["property-projects", lazy(() => import("../../features/property-projects/PropertyProjectsPage"))],
  ["audit-logs", lazy(() => import("../../features/audit-logs/AuditLogsPage"))],
  ["reports", lazy(() => import("../../features/reports/ReportsPage"))],
  ["profile", lazy(() => import("../../features/profile/ProfilePage"))],
  ["settings", lazy(() => import("../../features/settings/SettingsPage"))],
  ["help", lazy(() => import("../../features/help-support/HelpSupportPage"))],
]);

function AdminLayout({ onLogout }) {
  const [requestedRoute, setRequestedRoute] = useState(readRoute);
  const [requestedPage, query] = requestedRoute.split("?");
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("sidebar_collapsed") === "true"; } catch { return false; }
  });
  const toggleSidebar = () => setCollapsed((current) => {
    const next = !current;
    try { localStorage.setItem("sidebar_collapsed", String(next)); } catch { /* ignore */ }
    return next;
  });
  // Mobile / tablet: the sidebar becomes a slide-in drawer opened from the top menu button.
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const closeMobileNav = () => setMobileNavOpen(false);
  const navigate = (page, { addProject = false } = {}) => {
    if (!WORKSPACE_PAGES.has(page) || !canAccessPage(page)) return;
    const route = page === "property-projects" && addProject ? `${page}?add=1` : page;
    window.location.hash = `/${route}`;
    setRequestedRoute(route);
    setMobileNavOpen(false);
  };
  useEffect(() => {
    const syncPage = () => {
      setRequestedRoute(readRoute());
      setMobileNavOpen(false);
    };
    window.addEventListener("hashchange", syncPage);
    return () => window.removeEventListener("hashchange", syncPage);
  }, []);
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    const onKey = (event) => { if (event.key === "Escape") setMobileNavOpen(false); };
    const onResize = () => { if (window.innerWidth > 980) setMobileNavOpen(false); };
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", onResize);
    document.body.classList.add("mobile-nav-locked");
    return () => {
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onResize);
      document.body.classList.remove("mobile-nav-locked");
    };
  }, [mobileNavOpen]);
  const activePage = WORKSPACE_PAGES.has(requestedPage) && canAccessPage(requestedPage)
    ? requestedPage
    : "dashboard";
  return (
    <div className={`dashboard-shell${collapsed ? " sidebar-collapsed" : ""}`}>
      <header className="mobile-topbar">
        <button type="button" className="mobile-menu-button" aria-label="Open menu" aria-controls="app-sidebar" aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(true)}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>
        </button>
        <span className="mobile-topbar-logo"><span className="overt-logo-core"/></span>
        <strong>Overt Voice</strong>
      </header>
      <div className={`sidebar-backdrop${mobileNavOpen ? " visible" : ""}`} onClick={closeMobileNav} aria-hidden="true" />
      <Sidebar activePage={activePage} onNavigate={navigate} collapsed={collapsed} onToggleCollapse={toggleSidebar} mobileOpen={mobileNavOpen} onCloseMobile={closeMobileNav} />

      <main className="dashboard-main">
        <ErrorBoundary key={activePage}>
          <Suspense fallback={<p role="status">Loading page…</p>}>
            {createElement(WORKSPACE_PAGES.get(activePage), {
              Icon, onNavigate: navigate, onLogout,
              openAddProject: activePage === "property-projects" && new URLSearchParams(query).get("add") === "1",
            })}
          </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}

export default AdminLayout;
