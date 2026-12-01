import React from 'react';
import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { MigrationModal } from '../common/MigrationModal';
import { SyncToastNotification } from '../common/SyncToastNotification';
import { FamilyPermissionRequestModal } from '../common/FamilyPermissionRequestModal';

export const Layout: React.FC = () => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200">
      <Navbar />
      <SyncToastNotification />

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
    </div>
  );
};
