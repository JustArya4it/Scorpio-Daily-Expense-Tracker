import React, { useEffect } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { MigrationModal } from '../common/MigrationModal';
import { SyncToastNotification } from '../common/SyncToastNotification';
import { FamilyPermissionRequestModal } from '../common/FamilyPermissionRequestModal';
import { SharedUpiDestinationModal } from '../common/SharedUpiDestinationModal';
import { FamilyVideoCallModal } from '../common/FamilyVideoCallModal';
import { useDatabase } from '../../context/DatabaseContext';
import { useAppLock } from '../../context/AppLockContext';
import { initGlobalBugLogger, recordBreadcrumb } from '../../utils/bugLogger';

export const Layout: React.FC = () => {
  const { pendingSharedExpense, processingSharedExpense } = useDatabase();
  const { isLocked } = useAppLock();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    initGlobalBugLogger();
  }, []);

  useEffect(() => {
    recordBreadcrumb(location.pathname + location.search);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (!pendingSharedExpense || isLocked) return;
    const dest = pendingSharedExpense.targetDestination || 'expenses';
    const targetPath = dest === 'health' ? '/health' : dest === 'bills' ? '/bills' : '/expenses';
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  }, [pendingSharedExpense, isLocked, location.pathname, navigate]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <Navbar />
      <SyncToastNotification />
      {processingSharedExpense && !isLocked && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 z-50 px-4 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold shadow-lg flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Reading shared ICICI / UPI receipt...
        </div>
      )}

      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar />
        
        {/* Main Content View with padding for bottom nav on mobile */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 overflow-y-auto w-full">
          <Outlet />
        </main>
      </div>

      <BottomNav />
      <MigrationModal />
      <FamilyPermissionRequestModal />
      <SharedUpiDestinationModal />
      <FamilyVideoCallModal />
    </div>
  );
};
