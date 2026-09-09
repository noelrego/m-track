import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { ExpenseModule } from '../expense/expense.module';
import { Expense, ExpenseSchema } from '../schemas/expense.schema';
import { Category, CategorySchema } from '../schemas/category.schema';
import { SpendingJournal, SpendingJournalSchema } from '../schemas/spending-journal.schema';
import { SpendingJournalsController } from './spending-journals.controller';
import { SpendingJournalsService } from './spending-journals.service';

@Module({
  imports: [ExpenseModule, MongooseModule.forFeature([
    { name: SpendingJournal.name, schema: SpendingJournalSchema },
    { name: Expense.name, schema: ExpenseSchema },
    { name: Category.name, schema: CategorySchema },
  ])],
  controllers: [SpendingJournalsController],
  providers: [SpendingJournalsService],
})
export class SpendingJournalsModule {}
