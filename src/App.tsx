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
  const currentPathRef = useRef<string>(pathname);
  const isRestoringRef = useRef<boolean>(false);

  useEffect(() => {
    const mainEl = document.querySelector('main');
    const onScroll = () => {
      if (isRestoringRef.current) return;
      const top = mainEl ? mainEl.scrollTop : window.scrollY;
      positionsRef.current[currentPathRef.current] = top;
    };
    if (mainEl) {
      mainEl.addEventListener('scroll', onScroll, { passive: true });
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (mainEl) {
        mainEl.removeEventListener('scroll', onScroll);
      }
      window.removeEventListener('scroll', onScroll);
    };
  }, []);

  useEffect(() => {
    isRestoringRef.current = true;
    currentPathRef.current = pathname;
    const saved = positionsRef.current[pathname] ?? 0;
    const applyScroll = () => {
      const mainEl = document.querySelector('main');
      if (mainEl) {
        mainEl.scrollTop = saved;
      } else {
        window.scrollTo(0, saved);
      }
    };
    applyScroll();
    const raf = requestAnimationFrame(applyScroll);
    const t = setTimeout(() => {
      applyScroll();
      isRestoringRef.current = false;
    }, 150);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, [pathname]);

  useEffect(() => {
    const resetModalScroll = (el: HTMLElement) => {
      const run = () => {
        el.scrollTop = 0;
        el.querySelectorAll<HTMLElement>('[class*="overflow-y-auto"], [class*="overflow-auto"]').forEach(c => {
          c.scrollTop = 0;
        });
      };
      run();
      requestAnimationFrame(run);
      setTimeout(run, 50);
    };

    const observer = new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === 'childList') {
          m.addedNodes.forEach(node => {
            if (node instanceof HTMLElement) {
              const modals = node.matches('.fixed.inset-0')
                ? [node]
                : Array.from(node.querySelectorAll<HTMLElement>('.fixed.inset-0'));
              modals.forEach(resetModalScroll);
            }
          });
        } else if (m.type === 'attributes' && m.target instanceof HTMLElement && m.target.matches('.fixed.inset-0')) {
          if (!m.target.classList.contains('hidden') && m.target.style.display !== 'none') {
            resetModalScroll(m.target);
          }
        }
      }
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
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
