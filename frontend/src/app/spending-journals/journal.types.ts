import type { ExpenseCategoryKey } from '../../common';
import type { ExpenseItem } from '../expenses/expenses.types';

export type JournalStatus = 'open' | 'completed';

export interface JournalOption {
  expenseCount?: number;
  id: string;
  name: string;
  status: JournalStatus;
}

export interface SpendingJournal extends JournalOption {
  description?: string;
  totalPaise: number;
  expenseCount: number;
  firstExpenseDate?: string;
  lastExpenseDate?: string;
  createdAt: string;
  categories: {
    categoryId: string;
    name: string;
    normalizedName?: ExpenseCategoryKey;
    totalPaise: number;
    count: number;
  }[];
}

export interface JournalOverview {
  totalJournals: number;
  openJournals: number;
  completedJournals: number;
  totalPaise: number;
  expenseCount: number;
}

interface Pagination {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface JournalListResponse extends Pagination {
  journals: SpendingJournal[];
}

export interface JournalExpensesResponse extends Pagination {
  journal: SpendingJournal;
  expenses: ExpenseItem[];
}
