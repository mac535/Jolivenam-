import React, { useState } from 'react';
import type { Source } from '../../types/index.ts';

interface ScanModalProps {
  sources: Source[];
  onClose: () => void;
  onTriggerScan: (sourceId?: string) => Promise<void>;
  isScanning: boolean;
}

export const ScanModal: React.FC<ScanModalProps> = ({
  sources,
  onClose,
  onTriggerScan,
  isScanning,
}) => {
  const [selectedSource, setSelectedSource] = useState<string>('all');
  const [hasStarted, setHasStarted] = useState(false);

  const handleStart = async () => {
    setHasStarted(true);
    await onTriggerScan(selectedSource === 'all' ? undefined : selectedSource);
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '560px' }}
        onClick={(e) => e.stopPropagation()}
        id="scan-trigger-modal"
      >
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <span style={{ fontSize: '1.25rem' }}>🔄</span>
            <div>
              <h3 style={{ fontSize: '1.1rem', fontWeight: 700, margin: 0 }}>
                Trigger Job Discovery Scan
              </h3>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', margin: 0 }}>
                Query active internet sources & government portals
              </p>
            </div>
          </div>
          <button className="btn btn-ghost btn-sm" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div className="input-group">
            <label className="label">Select Target Source</label>
            <select
              className="select"
              value={selectedSource}
              onChange={(e) => setSelectedSource(e.target.value)}
              disabled={isScanning}
            >
              <option value="all">🌐 All Configured & Enabled Sources (Recommended)</option>
              {sources.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.type}) {s.enabled ? '' : '— Currently Disabled'}
                </option>
              ))}
            </select>
          </div>

          <div
            style={{
              background: 'var(--bg-secondary)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-md)',
              padding: '1rem',
              fontSize: '0.825rem',
              color: 'var(--text-secondary)',
              lineHeight: 1.5,
            }}
          >
            <div style={{ fontWeight: 600, color: 'var(--text-main)', marginBottom: '0.35rem' }}>
              ℹ️ Discovery Process:
            </div>
            <ul style={{ paddingLeft: '1.2rem', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
              <li>Discovers fresh vacancies across configured platforms & PSU recruitment boards.</li>
              <li>Automatically performs deduplication using URL matching & company/title normalisation.</li>
              <li>Consolidates multi-source vacancies so you retain direct ATS and portal links.</li>
              <li>If an active resume exists, matches will be evaluated in the background.</li>
            </ul>
          </div>

          {isScanning && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.85rem',
                background: 'rgba(56, 189, 248, 0.1)',
                border: '1px solid rgba(56, 189, 248, 0.3)',
                borderRadius: 'var(--radius-md)',
              }}
            >
              <span className="spinning" style={{ fontSize: '1.25rem' }}>🔄</span>
              <div>
                <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--primary)' }}>
                  Scan in Progress...
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  You can close this modal. The scan will continue running in the background.
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="btn btn-secondary" onClick={onClose}>
            {hasStarted ? 'Done' : 'Cancel'}
          </button>
          <button
            className="btn btn-primary"
            onClick={handleStart}
            disabled={isScanning}
            id="btn-confirm-start-scan"
          >
            {isScanning ? 'Scanning...' : '🚀 Start Discovery Now'}
          </button>
        </div>
      </div>
    </div>
  );
};
