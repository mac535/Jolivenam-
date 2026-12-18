import React, { useState, useEffect } from 'react';
import { api } from '../services/api.ts';
import type { Source, Scan } from '../types/index.ts';

interface SourcesPageProps {
  onTriggerScan: (sourceId?: string) => Promise<void>;
  isScanning: boolean;
}

export const SourcesPage: React.FC<SourcesPageProps> = ({ onTriggerScan, isScanning }) => {
  const [sources, setSources] = useState<Source[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [srcData, scanData] = await Promise.all([
        api.getSources(),
        api.getScans(25),
      ]);
      setSources(srcData);
      setScans(scanData);
    } catch (err) {
      console.error('Failed to fetch sources/scans:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, []);

  const handleToggle = async (id: string, currentEnabled: boolean) => {
    setTogglingId(id);
    try {
      const updated = await api.toggleSource(id, !currentEnabled);
      setSources((prev) => prev.map((s) => (s.id === id ? updated : s)));
    } catch (err: any) {
      alert(`Failed to toggle source: ${err.message}`);
    } finally {
      setTogglingId(null);
    }
  };

  // Source descriptions & limitations
  const getSourceMetadata = (type: string) => {
    switch (type) {
      case 'jobdexo':
        return {
          icon: '💼',
          desc: 'Job search engine aggregator focusing on entry-level, fresher, and internship roles.',
          limitations: 'Subject to rate limiting; relies on query term freshness.',
        };
      case 'google':
        return {
          icon: '🔍',
          desc: 'Google Custom Search API discovery across tech company ATS domains (Greenhouse, Lever, Workday).',
          limitations: 'Requires GOOGLE_SEARCH_API_KEY & GOOGLE_SEARCH_ENGINE_ID in .env for active live queries; default 100 free queries/day.',
        };
      case 'linkedin':
        return {
          icon: '🌐',
          desc: 'Public LinkedIn Job discovery via compliant search queries & RSS for fresher/intern titles.',
          limitations: 'Compliant public endpoints only; does not require candidate LinkedIn credentials.',
        };
      case 'government':
        return {
          icon: '🏛️',
          desc: 'Official Indian Government & PSU Technical Vacancies (NCS, Sarkari Result, ISRO, DRDO, BEL, CDAC).',
          limitations: 'Notification PDFs often require manual verification of eligibility and cut-off dates.',
        };
      case 'company_career':
        return {
          icon: '🏢',
          desc: 'Direct company careers portals and startup hiring pages.',
          limitations: 'ATS formats vary across startups; direct URL parsing where available.',
        };
      default:
        return {
          icon: '📡',
          desc: 'Generic internet job discovery adapter.',
          limitations: 'Standard web rate limits.',
        };
    }
  };

  return (
    <div className="page-container">
      {/* Title */}
      <div style={{ marginBottom: '1.5rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--text-main)', letterSpacing: '-0.02em' }}>
            Job Discovery Sources & Scan History
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '0.25rem' }}>
            Manage search integrations, check API health status, and inspect background scan audit logs.
          </p>
        </div>

        <button
          className="btn btn-primary"
          onClick={() => onTriggerScan()}
          disabled={isScanning}
          id="btn-scan-all-sources"
        >
          <span className={isScanning ? 'spinning' : ''}>🔄</span>
          <span>{isScanning ? 'Scan Running...' : '🚀 Trigger Scan Across All Sources'}</span>
        </button>
      </div>

      {/* Sources Grid */}
      <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem', color: 'var(--text-main)' }}>
        Configured Sources & Connectors ({sources.length})
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem', marginBottom: '2.5rem' }}>
        {sources.map((src) => {
          const meta = getSourceMetadata(src.type);
          return (
            <div key={src.id} className="card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontSize: '1.5rem' }}>{meta.icon}</span>
                    <div>
                      <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0 }}>{src.name}</h3>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Type: {src.type}</div>
                    </div>
                  </div>

                  <button
                    className={`btn btn-sm ${src.enabled ? 'btn-success' : 'btn-secondary'}`}
                    style={{ fontSize: '0.75rem' }}
                    onClick={() => handleToggle(src.id, src.enabled)}
                    disabled={togglingId === src.id}
                  >
                    {src.enabled ? '● Enabled' : '○ Disabled'}
                  </button>
                </div>

                <p style={{ fontSize: '0.825rem', color: 'var(--text-secondary)', lineHeight: 1.45, margin: '0.75rem 0' }}>
                  {meta.desc}
                </p>

                <div
                  style={{
                    background: 'var(--bg-secondary)',
                    padding: '0.65rem 0.85rem',
                    borderRadius: 'var(--radius-sm)',
                    fontSize: '0.75rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <strong style={{ color: 'var(--score-medium)' }}>Limitations / Notes:</strong> {meta.limitations}
                </div>
              </div>

              <div
                style={{
                  borderTop: '1px solid var(--border-subtle)',
                  paddingTop: '0.75rem',
                  marginTop: '1rem',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '0.75rem',
                }}
              >
                <div style={{ color: 'var(--text-muted)' }}>
                  Last Scan: {src.lastScanAt ? new Date(src.lastScanAt).toLocaleString() : 'Never'}
                </div>

                <button
                  className="btn btn-ghost btn-sm"
                  style={{ fontSize: '0.75rem' }}
                  onClick={() => onTriggerScan(src.id)}
                  disabled={isScanning || !src.enabled}
                >
                  Scan This ↗
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Scan History Table */}
      <h2 style={{ fontSize: '1.2rem', fontWeight: 800, marginBottom: '1rem', color: 'var(--text-main)' }}>
        Recent Discovery Scans & Execution Logs
      </h2>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {scans.length === 0 ? (
          <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No scan execution logs yet. Click "Trigger Scan Across All Sources" above to perform your first scan.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-subtle)' }}>
                  <th style={{ padding: '0.85rem 1rem' }}>Source</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Status</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Started At</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Jobs Found</th>
                  <th style={{ padding: '0.85rem 1rem' }}>New Added</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Duplicates Deduplicated</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Errors</th>
                </tr>
              </thead>
              <tbody>
                {scans.map((scan) => (
                  <tr key={scan.id} style={{ borderBottom: '1px solid var(--border-subtle)' }}>
                    <td style={{ padding: '0.85rem 1rem', fontWeight: 600, color: 'var(--text-main)' }}>
                      {scan.sourceName || 'All Sources'}
                    </td>
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <span
                        className="badge"
                        style={{
                          background:
                            scan.status === 'completed'
                              ? 'rgba(16, 185, 129, 0.15)'
                              : scan.status === 'running'
                              ? 'rgba(56, 189, 248, 0.15)'
                              : 'rgba(239, 68, 68, 0.15)',
                          color:
                            scan.status === 'completed'
                              ? 'var(--score-high)'
                              : scan.status === 'running'
                              ? 'var(--primary)'
                              : 'var(--score-low)',
                        }}
                      >
                        {scan.status.toUpperCase()}
                      </span>
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)' }}>
                      {new Date(scan.startedAt).toLocaleString()}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', fontWeight: 700 }}>{scan.jobsFound}</td>
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--score-high)', fontWeight: 700 }}>
                      +{scan.jobsNew}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--accent-purple)' }}>
                      {scan.duplicatesRemoved}
                    </td>
                    <td style={{ padding: '0.85rem 1rem', color: scan.errors ? 'var(--score-low)' : 'var(--text-muted)' }}>
                      {scan.errors ? scan.errors : 'None'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
