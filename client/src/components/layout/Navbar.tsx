import React from 'react';
import { NavLink } from 'react-router-dom';
import type { Resume } from '../../types/index.ts';

interface NavbarProps {
  activeResume: Resume | null;
  candidateName?: string;
  onOpenScanModal: () => void;
  onBatchMatch?: () => void;
  isScanning: boolean;
  isMatching?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeResume,
  candidateName,
  onOpenScanModal,
  onBatchMatch,
  isScanning,
  isMatching,
}) => {
  return (
    <header className="topbar">
      <div className="topbar-left">
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <span style={{ fontSize: '1.25rem' }}>💼</span>
          <div>
            <h1 style={{ fontSize: '1rem', fontWeight: 700, margin: 0 }}>
              Career Command Center
            </h1>
            <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
              Scrape All Sources Together • Match Separately on Demand
            </p>
          </div>
        </div>
      </div>

      <div className="topbar-right">
        {/* Active Candidate & Resume Indicator */}
        <NavLink
          to="/resume"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.35rem 0.85rem',
            borderRadius: 'var(--radius-full)',
            background: 'rgba(56, 189, 248, 0.08)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            fontSize: '0.8rem',
            textDecoration: 'none',
            color: 'inherit',
          }}
          title="Click to view or edit candidate profile and resume"
        >
          <span>👤</span>
          {activeResume ? (
            <span style={{ color: 'var(--text-main)' }}>
              Candidate: <strong style={{ color: 'var(--primary)' }}>{candidateName || 'Maria Alex Chakola'}</strong>{' '}
              <span style={{ color: 'var(--text-muted)' }}>({activeResume.filename})</span>
            </span>
          ) : (
            <span style={{ color: 'var(--score-medium)' }}>
              ⚠️ Click to upload your resume
            </span>
          )}
        </NavLink>

        {/* 1. Scrape All Sources Together */}
        <button
          className="btn btn-secondary btn-sm"
          onClick={onOpenScanModal}
          disabled={isScanning}
          id="btn-trigger-scan"
          title="Scrape and aggregate all vacancies across internet sources without matching"
        >
          <span className={isScanning ? 'spinning' : ''}>🌐</span>
          <span>{isScanning ? 'Scraping Sources...' : 'Scrape All Sources'}</span>
        </button>

        {/* 2. Run Matching Separately */}
        {onBatchMatch && (
          <button
            className="btn btn-primary btn-sm"
            onClick={onBatchMatch}
            disabled={isMatching || isScanning}
            id="btn-batch-match-nav"
            title="Evaluate AI matches separately for all discovered vacancies against your active resume"
          >
            <span className={isMatching ? 'spinning' : ''}>⚡</span>
            <span>{isMatching ? 'Matching Jobs...' : 'Match All Jobs'}</span>
          </button>
        )}
      </div>
    </header>
  );
};
