import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import {
  TrendingUp,
  CreditCard,
  Landmark,
  PiggyBank,
  AlertTriangle,
  Calendar,
  PlusCircle,
  Receipt,
  HeartPulse,
  ArrowUpRight,
  FolderArchive,
  CheckCircle2,
  Users,
  HandCoins
} from 'lucide-react';
import { useDatabase } from '../context/DatabaseContext';
import { formatCurrency, formatDate, getTodayDateString } from '../utils/formatters';
import {
  createInitialPeriod,
  getPeriodDisplayTitle,
  isDateInPeriod,
  type PeriodFilterState
} from '../utils/period';
import { PeriodFilter } from '../components/common/PeriodFilter';
import { BudgetSummaryCard } from '../components/common/BudgetSummaryCard';
import { BudgetDrawerModal, type BudgetEditTarget } from '../components/common/BudgetDrawerModal';
import { AtmosphereBackground } from '../components/common/AtmosphereBackground';

export const Dashboard: React.FC = () => {
  const { db, incomingRequests } = useDatabase();

  const expenses = useLiveQuery(() => db.expenses.toArray(), [db]);
  const bills = useLiveQuery(() => db.bills.toArray(), [db]);
  const loans = useLiveQuery(() => db.loans.toArray(), [db]);
  const deposits = useLiveQuery(() => db.deposits.toArray(), [db]);

  const [period, setPeriod] = useState<PeriodFilterState>(() => createInitialPeriod('CURRENT_MONTH'));
  const [isBudgetOpen, setIsBudgetOpen] = useState(false);
  const [budgetTarget, setBudgetTarget] = useState<BudgetEditTarget | null>(null);
  const today = getTodayDateString();

  const handleOpenBudget = (target?: BudgetEditTarget) => {
    setBudgetTarget(target || null);
    setIsBudgetOpen(true);
  };

  // Period-filtered Expenses
  const periodExpenses = useMemo(() => {
    if (!expenses) return [];
    return expenses.filter(exp => isDateInPeriod(exp.date, period));
  }, [expenses, period]);

  // Period Expense Calculation
  const periodTotalExpenses = useMemo(() => {
    return periodExpenses.reduce((sum, exp) => sum + (exp.amount || 0), 0);
  }, [periodExpenses]);

  // Health Spending in Selected Period
  const periodHealthExpenses = useMemo(() => {
    return periodExpenses
      .filter(exp => exp.isHealth || exp.category === 'Health & Medical')
      .reduce((sum, exp) => sum + (exp.amount || 0), 0);
  }, [periodExpenses]);

  // Upcoming Bills (Pending or Overdue)
  const upcomingBills = useMemo(() => {
    if (!bills) return [];
    return bills
      .filter(b => b.status !== 'Paid')
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 4);
  }, [bills]);

  // Active Loans & Total Remaining Balance
  const totalLoanBalance = useMemo(() => {
    if (!loans) return 0;
    return loans
      .filter(l => l.status === 'Active')
      .reduce((sum, l) => sum + (l.remainingBalance || 0), 0);
  }, [loans]);

  // Total Deposits Value
  const totalDepositsValue = useMemo(() => {
    if (!deposits) return 0;
    return deposits
      .filter(d => d.status === 'Active')
      .reduce((sum, d) => sum + (d.depositAmount || 0), 0);
  }, [deposits]);

  // Upcoming Deposit Maturities (within next 60 days)
  const upcomingMaturities = useMemo(() => {
    if (!deposits) return [];
    return deposits
      .filter(d => d.status === 'Active' && d.maturityDate >= today)
      .sort((a, b) => a.maturityDate.localeCompare(b.maturityDate))
      .slice(0, 3);
  }, [deposits, today]);

  // Pending Lend Money Returns
  const pendingLends = useMemo(() => {
    if (!expenses) return [];
    return expenses
      .filter(e => e.category === 'Lend Money' && e.lendStatus !== 'Returned')
      .sort((a, b) => (a.returnDate || '9999-12-31').localeCompare(b.returnDate || '9999-12-31'))
      .slice(0, 5);
  }, [expenses]);

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <div className="p-6 rounded-3xl bg-gradient-to-r from-emerald-600 via-teal-600 to-slate-900 text-white shadow-xl shadow-emerald-900/10 relative overflow-hidden">
        <AtmosphereBackground />
        <div className="relative z-10 space-y-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md text-[11px] font-semibold uppercase tracking-wider">
              Scorpio Daily Tracker
            </span>
            <span className="text-emerald-200 text-xs">• 100% Offline Vault</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
            Financial Health Overview
          </h2>
          <p className="text-emerald-100 text-xs sm:text-sm max-w-xl">
            Track daily expenses, manage upcoming bill dues, monitor loan EMIs, and safely backup receipts.
          </p>
        </div>

        {/* Quick action buttons */}
        <div className="relative z-10 pt-4 flex flex-wrap gap-2.5">
          <Link
            to="/expenses"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-slate-900 font-bold text-xs hover:bg-emerald-50 transition shadow-sm"
          >
            <PlusCircle className="w-4 h-4 text-emerald-600" />
            Add Expense
          </Link>
          <Link
            to="/bills"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-xs transition border border-white/20"
          >
            <CreditCard className="w-4 h-4" />
            Add Bill
          </Link>
          <Link
            to="/vault"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-xs transition border border-white/20"
          >
            <FolderArchive className="w-4 h-4" />
            Receipt Vault
          </Link>
          <Link
            to="/family"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-semibold text-xs transition border border-white/20"
          >
            <Users className="w-4 h-4" />
            Family
            {incomingRequests.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-slate-900 text-[10px] font-black tabular-nums">
                {incomingRequests.length}
              </span>
            )}
          </Link>
        </div>
      </div>

      {/* Period Selector */}
      <PeriodFilter
        value={period}
        onChange={setPeriod}
        includeAll={true}
        accentColor="emerald"
        label="Overview Period"
      />

      {/* Top 4 Metric Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* Selected Period Expense */}
        <Link
          to="/expenses"
          state={{ period }}
          className="block p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-emerald-400 dark:hover:border-emerald-700 hover:shadow-md active:scale-[0.99] transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider truncate group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
              {getPeriodDisplayTitle(period)}
            </span>
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tabular-nums">
              {formatCurrency(periodTotalExpenses)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums flex items-center justify-between gap-1">
              <span>
                Health: {formatCurrency(periodHealthExpenses)} • {periodExpenses.length}{' '}
                {periodExpenses.length === 1 ? 'entry' : 'entries'}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-500 shrink-0 transition" />
            </p>
          </div>
        </Link>

        {/* Pending Bills */}
        <Link
          to="/bills"
          className="block p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-amber-400 dark:hover:border-amber-700 hover:shadow-md active:scale-[0.99] transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider group-hover:text-amber-600 dark:group-hover:text-amber-400 transition">
              Unpaid Bills
            </span>
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <CreditCard className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {upcomingBills.length}
            </p>
            <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5 font-medium flex items-center justify-between gap-1">
              <span>Total Due: {formatCurrency(upcomingBills.reduce((s, b) => s + b.totalDue, 0))}</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-amber-500 shrink-0 transition" />
            </p>
          </div>
        </Link>

        {/* Total Loan Balance */}
        <Link
          to="/loans"
          className="block p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-blue-400 dark:hover:border-blue-700 hover:shadow-md active:scale-[0.99] transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider group-hover:text-blue-600 dark:group-hover:text-blue-400 transition">
              Active Loans
            </span>
            <div className="p-2 rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
              <Landmark className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {formatCurrency(totalLoanBalance)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between gap-1">
              <span>{loans?.filter(l => l.status === 'Active').length || 0} active loans</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-blue-500 shrink-0 transition" />
            </p>
          </div>
        </Link>

        {/* Total Deposits */}
        <Link
          to="/deposits"
          className="block p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:border-purple-400 dark:hover:border-purple-700 hover:shadow-md active:scale-[0.99] transition space-y-2 group"
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-semibold uppercase tracking-wider group-hover:text-purple-600 dark:group-hover:text-purple-400 transition">
              FD & RD Vault
            </span>
            <div className="p-2 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400">
              <PiggyBank className="w-4 h-4" />
            </div>
          </div>
          <div>
            <p className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
              {formatCurrency(totalDepositsValue)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 flex items-center justify-between gap-1">
              <span>{deposits?.filter(d => d.status === 'Active').length || 0} active deposits</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 group-hover:text-purple-500 shrink-0 transition" />
            </p>
          </div>
        </Link>
      </div>

      {/* Optional Monthly / Yearly Budget Status */}
      <BudgetSummaryCard
        expenses={expenses || []}
        activePeriodFilter={period}
        onEditBudget={handleOpenBudget}
      />

      {/* Pending Lend Money Return Reminders */}
      {pendingLends.length > 0 && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-amber-900/60 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <HandCoins className="w-4 h-4 text-amber-500" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                Lent Money Return Reminders
              </h3>
            </div>
            <Link to="/expenses" className="text-xs font-semibold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-0.5">
              Manage in Expenses <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="space-y-2.5">
            {pendingLends.map(lend => {
              const isOverdue = Boolean(lend.returnDate && lend.returnDate < today);
              const isDueToday = lend.returnDate === today;
              return (
                <div
                  key={lend.id || lend.createdAt}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {lend.lentTo || 'Borrower'}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          isOverdue
                            ? 'bg-red-100 dark:bg-red-950/70 text-red-700 dark:text-red-300'
                            : isDueToday
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                            : 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300'
                        }`}
                      >
                        {isOverdue ? 'Overdue' : isDueToday ? 'Due Today' : 'Pending Return'}
                      </span>
                    </div>
                    <p className={`text-xs mt-0.5 flex items-center gap-1 ${isOverdue ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
                      {isOverdue && <AlertTriangle className="w-3 h-3" />}
                      {lend.returnDate ? `Return by ${formatDate(lend.returnDate)}` : 'No return date set'}
                    </p>
                  </div>
                  <p className="font-bold text-sm text-amber-600 dark:text-amber-400 tabular-nums">
                    {formatCurrency(lend.amount)}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Grid: Upcoming Dues & Recent Expenses */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        
        {/* Upcoming Due Dates */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-500" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                Upcoming Obligations & Dues
              </h3>
            </div>
            <Link to="/bills" className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5">
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingBills.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">All Bills Settled!</p>
              <p className="text-[11px] text-slate-500">No overdue or pending bills currently.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingBills.map(bill => {
                const isOverdue = bill.dueDate < today;
                return (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {bill.billerName}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {bill.billType}
                        </span>
                      </div>
                      <p className={`text-xs mt-0.5 flex items-center gap-1 ${isOverdue ? 'text-red-500 font-semibold' : 'text-slate-500'}`}>
                        {isOverdue && <AlertTriangle className="w-3 h-3" />}
                        Due: {formatDate(bill.dueDate)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">
                        {formatCurrency(bill.totalDue)}
                      </p>
                      {bill.minDue && bill.minDue > 0 && (
                        <p className="text-[10px] text-slate-400">Min: {formatCurrency(bill.minDue)}</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Upcoming FD/RD Maturities */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PiggyBank className="w-4 h-4 text-purple-500" />
              <h3 className="font-bold text-slate-900 dark:text-white text-sm sm:text-base">
                Upcoming Deposit Maturities
              </h3>
            </div>
            <Link to="/deposits" className="text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline flex items-center gap-0.5">
              View All <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {upcomingMaturities.length === 0 ? (
            <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-100 dark:border-slate-800/80 space-y-2">
              <PiggyBank className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">No Imminent Maturities</p>
              <p className="text-[11px] text-slate-500">Your savings are safely compounding.</p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {upcomingMaturities.map(dep => (
                <div
                  key={dep.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white">
                        {dep.bankName}
                      </span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-purple-50 dark:bg-purple-950/60 text-purple-600 dark:text-purple-300">
                        {dep.type}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Maturity: {formatDate(dep.maturityDate)} ({dep.interestRate}%)
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                      {formatCurrency(dep.expectedMaturityValue)}
                    </p>
                    <p className="text-[10px] text-slate-400">Principal: {formatCurrency(dep.depositAmount)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Budget Drawer */}
      <BudgetDrawerModal
        isOpen={isBudgetOpen}
        onClose={() => setIsBudgetOpen(false)}
        expenses={expenses || []}
        initialTarget={budgetTarget}
      />
    </div>
  );
};
