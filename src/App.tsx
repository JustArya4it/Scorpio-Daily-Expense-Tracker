import React, { useEffect, useRef } from 'react';
import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { AuthProvider } from './context/AuthContext';
import { AppLockProvider } from './context/AppLockContext';
import { DatabaseProvider } from './context/DatabaseContext';
import { Layout } from './components/layout/Layout';
import { AppLockScreen } from './components/common/AppLockScreen';
import { Dashboard } from './pages/Dashboard';
import { Expenses } from './pages/Expenses';
import { HealthTracker } from './pages/HealthTracker';
import { Bills } from './pages/Bills';
import { Loans } from './pages/Loans';
import { Deposits } from './pages/Deposits';
import { ReceiptVault } from './pages/ReceiptVault';
import { FamilySharing } from './pages/FamilySharing';
import { RetroGames } from './pages/RetroGames';
import { Settings } from './pages/Settings';
import { BugLogs } from './pages/BugLogs';

const ScrollManager: React.FC = () => {
  const { pathname } = useLocation();
  const positionsRef = useRef<Record<string, number>>({});
  const prevPathRef = useRef<string>(pathname);

  useEffect(() => {
    const prev = prevPathRef.current;
    const mainEl = document.querySelector('main');
    if (prev !== pathname) {
      positionsRef.current[prev] = mainEl ? mainEl.scrollTop : window.scrollY;
      prevPathRef.current = pathname;
      const saved = positionsRef.current[pathname] ?? 0;
      requestAnimationFrame(() => {
        if (mainEl) {
          mainEl.scrollTop = saved;
        } else {
          window.scrollTo(0, saved);
        }
      });
    }
  }, [pathname]);

  useEffect(() => {
    const observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        m.addedNodes.forEach(node => {
          if (node instanceof HTMLElement) {
            const modals = node.matches('.fixed.inset-0')
              ? [node]
              : Array.from(node.querySelectorAll<HTMLElement>('.fixed.inset-0'));
            modals.forEach(el => {
              const resetScroll = () => {
                el.scrollTop = 0;
                el.querySelectorAll<HTMLElement>('[class*="overflow-y-auto"], [class*="overflow-auto"]').forEach(c => {
                  c.scrollTop = 0;
                });
              };
              resetScroll();
              requestAnimationFrame(resetScroll);
            });
          }
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  return null;
};

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppLockProvider>
          <DatabaseProvider>
            <HashRouter>
              <ScrollManager />
              <Routes>
                <Route path="/" element={<Layout />}>
                  <Route index element={<Dashboard />} />
                  <Route path="expenses" element={<Expenses />} />
                  <Route path="health" element={<HealthTracker />} />
                  <Route path="bills" element={<Bills />} />
                  <Route path="loans" element={<Loans />} />
                  <Route path="deposits" element={<Deposits />} />
                  <Route path="vault" element={<ReceiptVault />} />
                  <Route path="family" element={<FamilySharing />} />
                  <Route path="games" element={<RetroGames />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="bugs" element={<BugLogs />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </HashRouter>
          </DatabaseProvider>
          <AppLockScreen />
        </AppLockProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};

export default App;
