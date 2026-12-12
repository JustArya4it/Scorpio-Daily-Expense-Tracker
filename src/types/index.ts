export type PaymentMode = 'UPI' | 'Cash' | 'Card' | 'NetBanking';

export type ExpenseCategory =
  | 'Food & Dining'
  | 'Travel & Fuel'
  | 'Groceries'
  | 'Shopping'
  | 'Health & Medical'
  | 'Entertainment'
  | 'Utilities'
  | 'Education'
  | 'Personal Care'
  | 'Lend Money'
  | 'Send Money'
  | 'Other'
  | (string & {});

export type LendStatus = 'Pending' | 'Returned';

export type HealthSubCategory = 'Doctor Consultation' | 'Pharmacy & Medicines' | 'Lab Tests' | 'Hospitalization' | 'Equipment' | 'Other' | (string & {});

export interface ReceiptItemTag {
  id: string;
  label: string;
  quantity?: string;
  amount?: string;
}

export interface ReceiptAttachment {
  id: string;
  name: string;
  dataUrl: string; // Base64 data URL
  ocrText?: string;
  detectedItems?: ReceiptItemTag[];
  sizeBytes?: number;
  uploadedAt: string;
}

export interface ExpenseRecord {
  id?: number;
  amount: number;
  date: string; // YYYY-MM-DD
  category: ExpenseCategory;
  isHealth: boolean;
  healthSubCategory?: HealthSubCategory;
  paymentMode: PaymentMode;
  paidTo?: string;
  tag?: string;
  notes?: string;
  isRecurring?: boolean;
  recurringInterval?: 'monthly' | 'weekly';
  lentTo?: string;
  sentTo?: string;
  returnDate?: string; // YYYY-MM-DD
  lendStatus?: LendStatus;
  returnedDate?: string; // YYYY-MM-DD
  notifyOnReturn?: boolean;
  receipts: ReceiptAttachment[];
  createdAt: string;
  updatedAt: string;
}

export type BillStatus = 'Pending' | 'Paid' | 'Overdue';
export type BillType = 'Credit Card' | 'Electricity' | 'Water' | 'Gas' | 'Internet/Broadband' | 'Mobile' | 'Insurance' | 'Rent' | 'Other' | (string & {});

export interface BillRecord {
  id?: number;
  billerName: string;
  billType: BillType;
  tag?: string; // e.g. 'Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'
  statementDate?: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  totalDue: number;
  minDue?: number;
  status: BillStatus;
  paymentDate?: string;
  paymentMode?: PaymentMode;
  paidTo?: string;
  notes?: string;
  isRecurring?: boolean;
  recurringInterval?: 'monthly' | 'weekly';
  receipts: ReceiptAttachment[];
  createdAt: string;
  updatedAt: string;
}

export type LoanStatus = 'Active' | 'Closed';

export interface EMILog {
  id: string;
  date: string;
  amountPaid: number;
  paymentMode: PaymentMode;
  proofReceipts: ReceiptAttachment[];
  notes?: string;
}

export interface LoanRecord {
  id?: number;
  loanName: string;
  lender: string;
  tag?: string;
  principal: number;
  interestRate: number; // in %
  tenureMonths: number;
  emiAmount: number;
  dueDayOfMonth: number; // 1-31
  remainingBalance: number;
  startDate: string;
  status: LoanStatus;
  notes?: string;
  emiLogs: EMILog[];
  createdAt: string;
  updatedAt: string;
}

export type DepositType = 'FD' | 'RD';
export type DepositStatus = 'Active' | 'Matured' | 'Closed';

export interface DepositRecord {
  id?: number;
  type: DepositType;
  bankName: string;
  accountOrReceiptNumber?: string;
  tag?: string; // e.g. 'Self', 'Dad', 'Mom', 'Spouse', 'Child', 'Family'
  depositAmount: number; // Installment for RD, Lump sum for FD
  interestRate: number; // in %
  startDate: string;
  maturityDate: string;
  expectedMaturityValue: number;
  autoRenewal: boolean;
  status: DepositStatus;
  notes?: string;
  certificates: ReceiptAttachment[];
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  email: string;
  name: string;
  picture?: string;
  isGuest: boolean;
}

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error' | 'offline';

export interface SyncStatus {
  state: SyncState;
  lastSyncedAt: string | null;
  error?: string;
}

export interface BudgetConfig {
  monthlyBudgets?: Record<string, number>; // keyed by YYYY-MM
  yearlyBudgets?: Record<string, number>;  // keyed by YYYY
  monthlyLimit?: number;                   // legacy fallback
  yearlyLimit?: number;                    // legacy fallback
  updatedAt: string;
}

export type FamilyRelationship = 'Family' | 'Friend';

export interface FamilySummaryData {
  version: string;
  ownerEmail: string;
  ownerName: string;
  ownerPicture?: string;
  authorizedEmails: string[];
  agreed: boolean;
  agreedAt: string;
  generatedAt: string;
  includeBudgetStatus: boolean;
  currentMonthKey: string;
  currentYearKey: string;
  currentMonthTotal: number;
  currentMonthHealth: number;
  currentMonthCount: number;
  currentYearTotal: number;
  currentYearHealth: number;
  currentYearCount: number;
  allTimeTotal: number;
  monthlyTotals: Record<string, number>;
  categoryTotalsCurrentMonth: Record<string, number>;
  categoryTotalsCurrentYear: Record<string, number>;
  currentMonthBudgetLimit?: number;
  currentYearBudgetLimit?: number;
}

export interface FamilyMemberConnection {
  id: string;
  email: string;
  name: string;
  picture?: string;
  relationship: FamilyRelationship;
  status: 'pending' | 'active' | 'revoked';
  source?: 'drive' | 'code' | 'local';
  addedAt: string;
  lastFetchedAt?: string;
  driveFileId?: string;
  summary?: FamilySummaryData;
}

export interface GrantedFamilyShare {
  id: string;
  viewerEmail: string;
  viewerName?: string;
  viewerPicture?: string;
  relationship: FamilyRelationship;
  agreed: boolean;
  agreedAt: string;
  includeBudgetStatus: boolean;
  permissionId?: string;
}

export interface FamilyPermissionRequest {
  id: string;
  requesterEmail: string;
  requesterName: string;
  requesterPicture?: string;
  targetEmail: string;
  relationship: FamilyRelationship;
  requestedAt: string;
  source?: 'drive' | 'link' | 'local';
  driveFileId?: string;
}

export interface FamilyConfig {
  connections: FamilyMemberConnection[];
  grantedShares: GrantedFamilyShare[];
  dismissedRequestIds?: string[];
  summaryFileId?: string;
  requestFileId?: string;
  updatedAt: string;
}

export interface FamilyMessage {
  id: string;
  senderEmail: string;
  senderName: string;
  senderPicture?: string;
  recipientEmail: string;
  recipientName?: string;
  text: string;
  sentAt: string; // ISO timestamp
  source?: 'drive' | 'local';
}

export type VideoCallSignalStatus = 'ringing' | 'answered' | 'declined' | 'ended';

export interface VideoCallSignal {
  callId: string;
  callerEmail: string;
  callerName: string;
  callerPicture?: string;
  calleeEmail: string;
  calleeName?: string;
  status: VideoCallSignalStatus;
  offerSdp?: string;
  answerSdp?: string;
  updatedAt: string; // ISO timestamp
}

export interface ActiveVideoCallState {
  role: 'caller' | 'callee';
  callId: string;
  peerEmail: string;
  peerName: string;
  peerPicture?: string;
  status: 'starting' | 'ringing' | 'connecting' | 'connected' | 'declined' | 'ended' | 'error';
  offerSdp?: string;
  error?: string;
}

export interface ExportDataPayload {
  version: string;
  exportedAt: string;
  userEmail: string;
  expenses: ExpenseRecord[];
  bills: BillRecord[];
  loans: LoanRecord[];
  deposits: DepositRecord[];
  budget?: BudgetConfig;
  familyConfig?: FamilyConfig;
}

export interface ImportStats {
  newExpenses: number;
  newBills: number;
  newLoans: number;
  newDeposits: number;
  totalNew: number;
  recentExpenses?: ExpenseRecord[];
}

export type RetroGameId =
  | 'go'
  | 'connect4'
  | 'dotsboxes'
  | 'memory'
  | 'snakesladders'
  | 'ludo'
  | 'pong'
  | 'snake'
  | 'breakout'
  | '2048'
  | 'tetris'
  | 'mazemuncher'
  | 'spaceblaster';

export type GameSessionStatus = 'pending' | 'active' | 'finished' | 'declined';

export interface RemoteGameSession {
  sessionId: string;
  gameId: RetroGameId;
  hostEmail: string;
  hostName: string;
  hostPicture?: string;
  guestEmail: string;
  guestName?: string;
  turnEmail: string;
  status: GameSessionStatus;
  stateJson: string;
  moveCount: number;
  winnerEmail?: string;
  createdAt: string;
  updatedAt: string;
  source?: 'drive' | 'local';
}

export type GameHighScores = Partial<Record<RetroGameId, number>>;

export interface SyncNotification {
  id: string;
  title: string;
  message: string;
  stats: ImportStats;
  recentExpenses?: ExpenseRecord[];
  timestamp: string;
  kind?: 'sync' | 'permission_request' | 'lend_reminder' | 'family_message' | 'game_invite';
  actionRoute?: string;
}
