import React, { useState } from 'react';
import { ArrowRight, Database, CheckCircle2, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { migrateGuestDataToUser } from '../../db';

export const MigrationModal: React.FC = () => {
  const { user, isMigrationModalOpen, setIsMigrationModalOpen } = useAuth();
  const [migrating, setMigrating] = useState(false);
  const [result, setResult] = useState<{ expenses: number; bills: number; loans: number; deposits: number } | null>(null);

  if (!isMigrationModalOpen || user.isGuest) return null;

  const handleMigrate = async () => {
    setMigrating(true);
    try {
      const stats = await migrateGuestDataToUser(user.email, true);
      setResult(stats);
      setTimeout(() => {
        setIsMigrationModalOpen(false);
        setResult(null);
        window.location.reload(); // Refresh local Dexie views
      }, 1800);
    } catch (err) {
      console.error('Migration failed:', err);
      alert('Failed to migrate data: ' + err);
    } finally {
      setMigrating(false);
    }
  };

  const handleSkip = () => {
    setIsMigrationModalOpen(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
      <div className="relative w-full max-w-md bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 p-6 space-y-5">
        <button
          onClick={handleSkip}
          className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-3">
          <div className="p-3 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white">Import Guest Records?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">Migrate your offline guest data to your Gmail</p>
          </div>
        </div>

        {result ? (
          <div className="p-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
            <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">Data Imported Successfully!</p>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Migrated {result.expenses} expenses, {result.bills} bills, {result.loans} loans, and {result.deposits} deposits.
            </p>
          </div>
        ) : (
          <div className="space-y-3 text-sm text-slate-600 dark:text-slate-300">
            <p>
              We detected existing financial records created in <strong>Guest Mode</strong> on this device.
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Would you like to import them into your Gmail account (<strong>{user.email}</strong>) and enable cloud sync?
            </p>

            <div className="pt-3 flex items-center justify-end gap-3">
              <button
                onClick={handleSkip}
                disabled={migrating}
                className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition"
              >
                No, Start Fresh
              </button>
              <button
                onClick={handleMigrate}
                disabled={migrating}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition shadow-md shadow-emerald-600/20"
              >
                <span>{migrating ? 'Importing...' : 'Yes, Import Data'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
