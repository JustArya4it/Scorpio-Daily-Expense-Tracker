import React from 'react';
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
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

export const App: React.FC = () => {
  return (
    <ThemeProvider>
      <AuthProvider>
        <AppLockProvider>
          <DatabaseProvider>
            <HashRouter>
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
