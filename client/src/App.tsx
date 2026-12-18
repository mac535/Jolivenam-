import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { Sidebar } from './components/layout/Sidebar.tsx';
import { Navbar } from './components/layout/Navbar.tsx';
import { DashboardPage } from './pages/DashboardPage.tsx';
import { ApplicationsPage } from './pages/ApplicationsPage.tsx';
import { ResumePage } from './pages/ResumePage.tsx';
import { SourcesPage } from './pages/SourcesPage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { api } from './services/api.ts';
import type { Resume, Source } from './types/index.ts';

export const App: React.FC = () => {
  const [activeResume, setActiveResume] = useState<Resume | null>(null);
  const [candidateProfile, setCandidateProfile] = useState<any>(null);
  const [sources, setSources] = useState<Source[]>([]);
  const [isScanning, setIsScanning] = useState(false);
  const [isMatching, setIsMatching] = useState(false);
  const [showScanModal, setShowScanModal] = useState(false);
  const [stats, setStats] = useState({
    totalJobs: 0,
    appliedCount: 0,
    activeScan: false,
  });

  const loadInitialData = async () => {
    try {
      const [resActive, profile, srcList, jobStats, appStats, scanStatus] = await Promise.all([
        api.getActiveResume(),
        api.getCandidateProfile().catch(() => null),
        api.getSources(),
        api.getJobStats(),
        api.getApplicationStats(),
        api.getActiveScan(),
      ]);

      setActiveResume(resActive);
      setCandidateProfile(profile);
      setSources(srcList);
      setIsScanning(scanStatus.active);
      setStats({
        totalJobs: jobStats.total,
        appliedCount: appStats.applied + appStats.screening + appStats.interviewing,
        activeScan: scanStatus.active,
      });
    } catch (err) {
      console.error('Error loading initial app data:', err);
    }
  };

  useEffect(() => {
    loadInitialData();
    // Poll scan status every 6 seconds
    const interval = setInterval(async () => {
      try {
        const scanRes = await api.getActiveScan();
        setIsScanning(scanRes.active);
        setStats((prev) => ({ ...prev, activeScan: scanRes.active }));
      } catch (e) {
        // ignore
      }
    }, 6000);
    return () => clearInterval(interval);
  }, []);

  const handleTriggerScan = async (sourceId?: string) => {
    try {
      setIsScanning(true);
      await api.triggerScan(sourceId);
      setShowScanModal(false);
      // Refresh stats
      const [jobStats, appStats] = await Promise.all([
        api.getJobStats(),
        api.getApplicationStats(),
      ]);
      setStats({
        totalJobs: jobStats.total,
        appliedCount: appStats.applied + appStats.screening + appStats.interviewing,
        activeScan: true,
      });
    } catch (err: any) {
      alert(`Scan could not be started: ${err.message}`);
      setIsScanning(false);
    }
  };

  const handleBatchMatch = async () => {
    try {
      setIsMatching(true);
      const res = await api.evaluateBatch(undefined, 30);
      alert(res.message || 'Batch matching against active resume complete!');
      await loadInitialData();
    } catch (err: any) {
      alert(`Batch matching failed: ${err.message}`);
    } finally {
      setIsMatching(false);
    }
  };

  return (
    <BrowserRouter>
      <div className="app-container">
        {/* Left Sidebar */}
        <Sidebar stats={stats} />

        {/* Main Content Area */}
        <div className="main-content">
          <Navbar
            activeResume={activeResume}
            candidateName={candidateProfile?.name || 'Maria Alex Chakola'}
            onOpenScanModal={() => setShowScanModal(true)}
            onBatchMatch={handleBatchMatch}
            isScanning={isScanning}
            isMatching={isMatching}
          />

          <main>
            <Routes>
              <Route
                path="/"
                element={
                  <DashboardPage
                    sources={sources}
                    isScanning={isScanning}
                    onTriggerScan={handleTriggerScan}
                    showScanModal={showScanModal}
                    onCloseScanModal={() => setShowScanModal(false)}
                    candidateName={candidateProfile?.name || 'Maria Alex Chakola'}
                    isMatching={isMatching}
                    onBatchMatch={handleBatchMatch}
                  />
                }
              />
              <Route path="/applications" element={<ApplicationsPage />} />
              <Route path="/resume" element={<ResumePage />} />
              <Route
                path="/sources"
                element={
                  <SourcesPage
                    onTriggerScan={handleTriggerScan}
                    isScanning={isScanning}
                  />
                }
              />
              <Route path="/settings" element={<SettingsPage />} />
            </Routes>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
};
