import * as XLSX from 'xlsx';
import type { ExpenseRecord } from '../types';

export function exportExpensesToExcel(expenses: ExpenseRecord[], filename: string = 'Scorpio_Expenses_Report.xlsx') {
  const data = expenses.map(exp => ({
    'ID': exp.id || '',
    'Date': exp.date,
    'Amount (₹)': exp.amount,
    'Category': exp.category,
    'Tag / For Whom': exp.tag || '-',
    'Is Health Expense': exp.isHealth ? 'YES' : 'NO',
    'Health Subcategory': exp.healthSubCategory || '-',
    'Payment Mode': exp.paymentMode,
    'Notes': exp.notes || '',
    'Receipts Count': exp.receipts ? exp.receipts.length : 0,
    'Created At': exp.createdAt
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Expenses');
  XLSX.writeFile(workbook, filename);
}

export function exportExpensesToCSV(expenses: ExpenseRecord[], filename: string = 'Scorpio_Expenses_Report.csv') {
  const data = expenses.map(exp => ({
    'ID': exp.id || '',
    'Date': exp.date,
    'Amount (₹)': exp.amount,
    'Category': exp.category,
    'Tag / For Whom': exp.tag || '-',
    'Is Health Expense': exp.isHealth ? 'YES' : 'NO',
    'Health Subcategory': exp.healthSubCategory || '-',
    'Payment Mode': exp.paymentMode,
    'Notes': (exp.notes || '').replace(/[\n\r,]/g, ' '),
    'Receipts Count': exp.receipts ? exp.receipts.length : 0,
    'Created At': exp.createdAt
  }));

  const worksheet = XLSX.utils.json_to_sheet(data);
  const csvOutput = XLSX.utils.sheet_to_csv(worksheet);
  const blob = new Blob([csvOutput], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
