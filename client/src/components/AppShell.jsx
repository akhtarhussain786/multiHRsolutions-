import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Building2,
  CreditCard,
  FileCheck2,
  FilePlus2,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const NAV_ITEMS = [
  { to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/app/generator', label: 'Document Generator', icon: FilePlus2 },
  { to: '/app/employees', label: 'Employees Master', icon: Users },
  { to: '/app/templates', label: 'Job Profiles & Templates', icon: FileText },
  { to: '/app/cards', label: 'ID & Visiting Cards', icon: CreditCard },
  { to: '/app/verification', label: 'QR Verification Control', icon: QrCode },
  { to: '/app/history', label: 'Document History', icon: History },
  { to: '/app/companies', label: 'Company Setup', icon: Building2 },
  { to: '/app/settings', label: 'Settings & Backups', icon: Settings },
];

export function AppShell() {
  const { user, companies, activeCompany, activeCompanyId, selectCompany, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Primary Workspace Navigation">
        <div className="sidebar-brand">
          <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
            <FileCheck2 size={22} color="#2dd4bf" />
            <div>
              <h2>HR Docs Suite</h2>
              <p>Multi-Company Automation</p>
            </div>
          </div>
          <button
            type="button"
            className="sidebar-close-btn"
            aria-label="Close navigation menu"
            onClick={() => setSidebarOpen(false)}
          >
            <X size={20} />
          </button>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <div style={{ fontWeight: 600, color: '#fff' }}>{user?.fullName}</div>
          <div style={{ color: '#94a3b8', marginBottom: 8 }}>
            {user?.role === 'super_admin' ? 'Super Admin (All Companies)' : 'Company Operator'}
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-outline btn-sm"
            style={{ width: '100%', background: 'rgba(255,255,255,0.08)', color: '#fff', borderColor: 'rgba(255,255,255,0.2)' }}
          >
            <LogOut size={14} /> Sign Out
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              aria-label="Open navigation menu"
              onClick={() => setSidebarOpen(true)}
            >
              <Menu size={19} />
            </button>
            <label htmlFor="active-company-select" style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>
              COMPANY:
            </label>
            <select
              id="active-company-select"
              className="select company-select"
              value={activeCompanyId}
              onChange={(e) => selectCompany(e.target.value)}
            >
              {companies.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name} ({c.code}) {c.status !== 'active' ? `[${c.status.toUpperCase()}]` : ''}
                </option>
              ))}
            </select>
            {activeCompany && (
              <span
                className="badge"
                style={{
                  background: activeCompany.theme?.primaryColor || '#0f2d52',
                  color: '#fff',
                }}
              >
                Prefix: {activeCompany.numberingPrefix}
              </span>
            )}
          </div>

          <div className="topbar-badge-desktop" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="badge badge-slate">Employees Only • Isolated Data</span>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
