import "./Sidebar.css";
import { canAccessPage } from "../../shared/utils/permissions";

const icons = {
  dashboard: <><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/></>,
  users: <><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/></>,
  phone: <path d="M22 16.92v3a2 2 0 0 1-2.18 2A19.8 19.8 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.9.33 1.78.62 2.63a2 2 0 0 1-.45 2.11L8 9.73a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.85.29 1.73.5 2.63.62A2 2 0 0 1 22 16.92z"/>,
  file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
  settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l-2.83 2.83a1.7 1.7 0 0 0-1.88-.34A1.7 1.7 0 0 0 14 21h-4a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.88.34l-2.83-2.83A1.7 1.7 0 0 0 4.6 15 1.7 1.7 0 0 0 3 14v-4a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88l2.83-2.83A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3h4a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l2.83 2.83A1.7 1.7 0 0 0 19.4 9 1.7 1.7 0 0 0 21 10v4a1.7 1.7 0 0 0-1.6 1Z"/></>,
  audit: <><path d="M12 3 4 6v6c0 4.5 3.2 8.3 8 9.5 4.8-1.2 8-5 8-9.5V6Z"/><path d="m9 12 2 2 4-4"/></>,
  help: <><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4M12 18h.01"/></>,
};

function SidebarIcon({ name }) {
  return <svg className="sidebar-icon" viewBox="0 0 24 24" aria-hidden="true">{icons[name]}</svg>;
}

function SidebarItem({ icon, label, page, activePage, onNavigate }) {
  return <button type="button" className={`side-item ${activePage === page ? "active" : ""}`} title={label} aria-label={label} onClick={() => onNavigate(page)}><SidebarIcon name={icon}/><span>{label}</span></button>;
}

export default function Sidebar({ activePage, onNavigate, collapsed = false, onToggleCollapse, mobileOpen = false, onCloseMobile }) {
  const items = [
    ["dashboard", "Dashboard", "dashboard"],
    ["users", "Leads", "leads"],
    ["users", "Assign Leads", "assign-leads"],
    ["users", "Users", "users"],
    ["users", "Customers", "import-customers"],
    ["phone", "Calls", "calls"],
    ["file", "Reports", "reports"],
    ["file", "Batch", "batch-details"],
    ["file", "Property Projects", "property-projects"],
    ["audit", "Audit Logs", "audit-logs"],
  ].filter(([, , page]) => canAccessPage(page));
  return <aside id="app-sidebar" className={`sidebar${mobileOpen ? " mobile-open" : ""}`} aria-label="Main navigation">
    <div className="dash-brand"><span className="dash-logo"><span className="overt-logo-core"/></span><strong>Overt Voice</strong><button className="collapse-button" type="button" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!collapsed} title={collapsed ? "Expand sidebar" : "Collapse sidebar"} onClick={onToggleCollapse}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button className="sidebar-close-button" type="button" aria-label="Close menu" onClick={onCloseMobile}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
    <nav className="side-nav"><p className="nav-label">WORKSPACE</p>{items.map(([icon,label,page]) => <SidebarItem key={page} icon={icon} label={label} page={page} activePage={activePage} onNavigate={onNavigate}/>)}</nav>
    <div className="sidebar-footer"><SidebarItem icon="settings" label="Settings" page="settings" activePage={activePage} onNavigate={onNavigate}/><SidebarItem icon="help" label="Help & Support" page="help" activePage={activePage} onNavigate={onNavigate}/></div>
  </aside>;
}
