import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { CreateExpenseDto, ExpenseCategoryKey, UpdateExpenseDto } from '../common';
import {
  CreateSpendingJournalDto, JournalExpensesResponseDto, JournalOverviewDto,
  JournalPaginationDto, ListSpendingJournalsQueryDto, ListSpendingJournalsResponseDto,
  SpendingJournalResponseDto, UpdateSpendingJournalDto,
} from '../common/dto/spending-journal.dto';
import { ExpenseService } from '../expense/expense.service';
import { Category, CategoryDocument } from '../schemas/category.schema';
import { Expense, ExpenseDocument } from '../schemas/expense.schema';
import { JournalStatus, SpendingJournal, SpendingJournalDocument } from '../schemas/spending-journal.schema';

interface CategoryAggregate {
  _id: { journalId: string; categoryId: string };
  totalPaise: number;
  count: number;
  firstDate: Date;
  lastDate: Date;
}

@Injectable()
export class SpendingJournalsService {
  constructor(
    @InjectModel(SpendingJournal.name) private readonly journals: Model<SpendingJournalDocument>,
    @InjectModel(Expense.name) private readonly expenses: Model<ExpenseDocument>,
    @InjectModel(Category.name) private readonly categories: Model<CategoryDocument>,
    private readonly expenseService: ExpenseService,
  ) {}

  async create(dto: CreateSpendingJournalDto, ownerUserId: string) {
    const journal = await this.journals.create({
      ownerUserId, name: dto.name, description: dto.description || undefined,
      status: dto.status ?? JournalStatus.Open,
    });
    return (await this.summarize([journal], ownerUserId))[0];
  }

  async update(id: string, dto: UpdateSpendingJournalDto, ownerUserId: string) {
    const journal = await this.findOwned(id, ownerUserId);
    if (dto.name !== undefined) journal.name = dto.name;
    if (dto.description !== undefined) journal.description = dto.description || undefined;
    if (dto.status != null) journal.status = dto.status;
    await journal.save();
    return (await this.summarize([journal], ownerUserId))[0];
  }

  async list(query: ListSpendingJournalsQueryDto, ownerUserId: string): Promise<ListSpendingJournalsResponseDto> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const filter = { ownerUserId, ...(query.status ? { status: query.status } : {}) };
    const [journals, total] = await Promise.all([
      this.journals.find(filter).sort({ createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).exec(),
      this.journals.countDocuments(filter).exec(),
    ]);
    return {
      journals: await this.summarize(journals, ownerUserId),
      total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async options(ownerUserId: string) {
    const journals = await this.journals.find({ ownerUserId, status: JournalStatus.Open }).select('name status').sort({ name: 1, _id: 1 }).exec();
    if (!journals.length) return [];
    const counts = await this.expenses.aggregate<{ _id: string; count: number }>([
      { $match: { ownerUserId, journalId: { $in: journals.map(journal => journal.id) } } },
      { $group: { _id: '$journalId', count: { $sum: 1 } } },
    ]);
    const entries = new Map(counts.map(row => [row._id, row.count]));
    return journals.map(({ id, name, status }) => ({ id, name, status, expenseCount: entries.get(id) ?? 0 }));
  }

  async overview(ownerUserId: string): Promise<JournalOverviewDto> {
    const [counts, totals] = await Promise.all([
      this.journals.aggregate<{ _id: JournalStatus; count: number }>([
        { $match: { ownerUserId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]).exec(),
      this.expenses.aggregate<{ totalPaise: number; expenseCount: number }>([
        { $match: { ownerUserId, journalId: { $type: 'string' } } },
        { $group: { _id: null, totalPaise: { $sum: '$amountPaise' }, expenseCount: { $sum: 1 } } },
      ]).exec(),
    ]);
    return {
      totalJournals: counts.reduce((sum, group) => sum + group.count, 0),
      openJournals: counts.find((group) => group._id === JournalStatus.Open)?.count ?? 0,
      completedJournals: counts.find((group) => group._id === JournalStatus.Completed)?.count ?? 0,
      totalPaise: totals[0]?.totalPaise ?? 0,
      expenseCount: totals[0]?.expenseCount ?? 0,
    };
  }

  async listExpenses(id: string, query: JournalPaginationDto, ownerUserId: string): Promise<JournalExpensesResponseDto> {
    const journal = await this.findOwned(id, ownerUserId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 10;
    const [summaries, expenses] = await Promise.all([
      this.summarize([journal], ownerUserId),
      this.expenses.find({ ownerUserId, journalId: id })
        .sort({ spentAt: -1, createdAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).exec(),
    ]);
    const summary = summaries[0];
    return {
      journal: summary, expenses: await this.expenseService.toExpenseResponses(expenses, ownerUserId),
      total: summary.expenseCount, page, limit,
      totalPages: Math.max(1, Math.ceil(summary.expenseCount / limit)),
    };
  }

  async createExpense(id: string, dto: CreateExpenseDto, ownerUserId: string) {
    await this.findOwned(id, ownerUserId);
    return this.expenseService.createExpense({ ...dto, journalId: id }, ownerUserId);
  }

  async updateExpense(id: string, expenseId: string, dto: UpdateExpenseDto, ownerUserId: string) {
    await this.findOwnedExpense(id, expenseId, ownerUserId);
    return this.expenseService.updateExpense(expenseId, { ...dto, journalId: id }, ownerUserId);
  }

  async deleteExpense(id: string, expenseId: string, ownerUserId: string) {
    await this.findOwnedExpense(id, expenseId, ownerUserId);
    return this.expenseService.deleteExpense(expenseId, ownerUserId);
  }

  private async findOwned(id: string, ownerUserId: string) {
    if (!isValidObjectId(id)) throw new NotFoundException('Spending journal not found');
    const journal = await this.journals.findOne({ _id: id, ownerUserId }).exec();
    if (!journal) throw new NotFoundException('Spending journal not found');
    return journal;
  }

  private async findOwnedExpense(id: string, expenseId: string, ownerUserId: string) {
    await this.findOwned(id, ownerUserId);
    if (!isValidObjectId(expenseId) || !await this.expenses.exists({ _id: expenseId, journalId: id, ownerUserId })) {
      throw new NotFoundException('Journal expense not found');
    }
  }

  private async summarize(journals: SpendingJournalDocument[], ownerUserId: string): Promise<SpendingJournalResponseDto[]> {
    if (!journals.length) return [];
    // One aggregation for the visible parent page, independent of child pagination.
    const aggregates = await this.expenses.aggregate<CategoryAggregate>([
      { $match: { ownerUserId, journalId: { $in: journals.map((journal) => journal.id) } } },
      { $group: {
        _id: { journalId: '$journalId', categoryId: '$categoryId' },
        totalPaise: { $sum: '$amountPaise' }, count: { $sum: 1 },
        firstDate: { $min: '$spentAt' }, lastDate: { $max: '$spentAt' },
      } },
    ]).exec();
    const categoryIds = [...new Set(aggregates.map((aggregate) => aggregate._id.categoryId))];
    const categories = await this.categories.find({
      normalizedName: { $ne: ExpenseCategoryKey.Emis },
      $or: [{ isActive: true }, { _id: { $in: categoryIds } }],
    }).exec();
    const categoryMap = new Map(categories.map((category) => [category.id, category]));
    const grouped = new Map<string, CategoryAggregate[]>();
    for (const aggregate of aggregates) {
      const id = aggregate._id.journalId;
      const rows = grouped.get(id) ?? [];
      rows.push(aggregate);
      grouped.set(id, rows);
    }
    return journals.map((journal) => {
      const rows = grouped.get(journal.id) ?? [];
      return {
        id: journal.id, name: journal.name, description: journal.description,
        status: journal.status, createdAt: journal.createdAt.toISOString(),
        totalPaise: rows.reduce((sum, row) => sum + row.totalPaise, 0),
        expenseCount: rows.reduce((sum, row) => sum + row.count, 0),
        firstExpenseDate: rows.length ? new Date(Math.min(...rows.map((row) => row.firstDate.getTime()))).toISOString().slice(0, 10) : undefined,
        lastExpenseDate: rows.length ? new Date(Math.max(...rows.map((row) => row.lastDate.getTime()))).toISOString().slice(0, 10) : undefined,
        categories: [...rows.map((row) => ({
          categoryId: row._id.categoryId,
          name: categoryMap.get(row._id.categoryId)?.name ?? 'Unknown category',
          normalizedName: categoryMap.get(row._id.categoryId)?.normalizedName,
          totalPaise: row.totalPaise, count: row.count,
        })), ...categories.filter((category) => !rows.some((row) => row._id.categoryId === category.id)).map((category) => ({
          categoryId: category.id, name: category.name, normalizedName: category.normalizedName,
          totalPaise: 0, count: 0,
        }))].sort((a, b) => b.totalPaise - a.totalPaise || a.name.localeCompare(b.name)),
      };
    });
  }
}
