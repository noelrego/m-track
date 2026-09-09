import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, CreateExpenseDto, ExpenseResponseDto, UpdateExpenseDto } from '../common';
import {
  CreateSpendingJournalDto, JournalExpensesResponseDto, JournalOverviewDto, JournalPaginationDto,
  ListSpendingJournalsQueryDto, ListSpendingJournalsResponseDto, SpendingJournalOptionDto,
  SpendingJournalResponseDto, UpdateSpendingJournalDto,
} from '../common/dto/spending-journal.dto';
import { SpendingJournalsService } from './spending-journals.service';

@ApiTags('Spending journals')
@ApiBearerAuth()
@Controller('spending-journals')
export class SpendingJournalsController {
  constructor(private readonly journals: SpendingJournalsService) {}

  @Post()
  @ApiOperation({ summary: 'Create a personal spending journal for a trip or occasion' })
  @ApiCreatedResponse({ type: SpendingJournalResponseDto })
  create(@Body() dto: CreateSpendingJournalDto, @Req() req: AuthenticatedRequest) {
    return this.journals.create(dto, req.user!.sub);
  }

  @Get()
  @ApiOkResponse({ type: ListSpendingJournalsResponseDto })
  list(@Query() query: ListSpendingJournalsQueryDto, @Req() req: AuthenticatedRequest) {
    return this.journals.list(query, req.user!.sub);
  }

  @Get('overview')
  @ApiOkResponse({ type: JournalOverviewDto })
  overview(@Req() req: AuthenticatedRequest) {
    return this.journals.overview(req.user!.sub);
  }

  @Get('options')
  @ApiOkResponse({ type: [SpendingJournalOptionDto] })
  options(@Req() req: AuthenticatedRequest) {
    return this.journals.options(req.user!.sub);
  }

  @Patch(':journalId')
  @ApiOperation({ summary: 'Rename, complete or reopen a journal without changing its expenses' })
  @ApiOkResponse({ type: SpendingJournalResponseDto })
  update(@Param('journalId') id: string, @Body() dto: UpdateSpendingJournalDto, @Req() req: AuthenticatedRequest) {
    return this.journals.update(id, dto, req.user!.sub);
  }

  @Get(':journalId/expenses')
  @ApiOperation({ summary: 'Paginated journal expenses across all months, with full category totals' })
  @ApiOkResponse({ type: JournalExpensesResponseDto })
  expenses(@Param('journalId') id: string, @Query() query: JournalPaginationDto, @Req() req: AuthenticatedRequest) {
    return this.journals.listExpenses(id, query, req.user!.sub);
  }

  @Post(':journalId/expenses')
  @ApiCreatedResponse({ type: ExpenseResponseDto })
  createExpense(@Param('journalId') id: string, @Body() dto: CreateExpenseDto, @Req() req: AuthenticatedRequest) {
    return this.journals.createExpense(id, dto, req.user!.sub);
  }

  @Patch(':journalId/expenses/:expenseId')
  @ApiOkResponse({ type: ExpenseResponseDto })
  updateExpense(@Param('journalId') id: string, @Param('expenseId') expenseId: string, @Body() dto: UpdateExpenseDto, @Req() req: AuthenticatedRequest) {
    return this.journals.updateExpense(id, expenseId, dto, req.user!.sub);
  }

  @Delete(':journalId/expenses/:expenseId')
  deleteExpense(@Param('journalId') id: string, @Param('expenseId') expenseId: string, @Req() req: AuthenticatedRequest) {
    return this.journals.deleteExpense(id, expenseId, req.user!.sub);
  }
}
