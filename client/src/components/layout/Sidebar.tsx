import React from 'react';
import { NavLink } from 'react-router-dom';

interface SidebarProps {
  stats?: {
    totalJobs: number;
    appliedCount: number;
    activeScan: boolean;
  };
}

export const Sidebar: React.FC<SidebarProps> = ({ stats }) => {
  return (
    <aside className="sidebar">
      <div className="brand-header">
        <div className="brand-icon">⚡</div>
        <div>
          <div className="brand-title">JoliAnveshikkam</div>
          <div className="brand-subtitle">AI Job Hunter</div>
        </div>
      </div>

      <nav className="nav-menu">
        <NavLink
          to="/"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
          end
        >
          <span>🎯</span>
          <span>Jobs Dashboard</span>
          {stats?.totalJobs !== undefined && stats.totalJobs > 0 && (
            <span className="nav-badge">{stats.totalJobs}</span>
          )}
        </NavLink>

        <NavLink
          to="/applications"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <span>📌</span>
          <span>Application Tracker</span>
          {stats?.appliedCount !== undefined && stats.appliedCount > 0 && (
            <span className="nav-badge highlight">{stats.appliedCount}</span>
          )}
        </NavLink>

        <NavLink
          to="/resume"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <span>📄</span>
          <span>Resume & Profile</span>
        </NavLink>

        <NavLink
          to="/sources"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <span>🌐</span>
          <span>Sources & Scans</span>
          {stats?.activeScan && (
            <span className="nav-badge" style={{ color: 'var(--primary)' }}>
              ● Live
            </span>
          )}
        </NavLink>

        <NavLink
          to="/settings"
          className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
        >
          <span>⚙️</span>
          <span>AI Settings & Rubric</span>
        </NavLink>
      </nav>

      <div style={{ marginTop: 'auto', paddingTop: '1.5rem', borderTop: '1px solid var(--border-subtle)' }}>
        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
          Final Year IT Hunter v1.0
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.8rem', color: 'var(--score-high)' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: 'var(--score-high)', display: 'inline-block' }}></span>
          <span>Automated Agent Active</span>
        </div>
      </div>
    </aside>
  );
};
