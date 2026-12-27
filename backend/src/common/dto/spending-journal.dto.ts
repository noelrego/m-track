import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEnum, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { JournalStatus } from '../../schemas/spending-journal.schema';
import { ExpenseResponseDto, ListExpensesQueryDto } from './expense.dto';

export class CreateSpendingJournalDto {
  @ApiProperty({ example: 'Dubai trip', maxLength: 100 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsString()
  @Length(1, 100)
  @Matches(/^[^<>]*$/)
  name: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @Transform(({ value }) => typeof value === 'string' ? value.trim() : value)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  @Matches(/^[^<>]*$/)
  description?: string;

  @ApiPropertyOptional({ enum: JournalStatus, default: JournalStatus.Open })
  @IsOptional()
  @IsEnum(JournalStatus)
  status?: JournalStatus;
}

export class UpdateSpendingJournalDto extends PartialType(CreateSpendingJournalDto, { skipNullProperties: false }) {}

export class JournalPaginationDto extends PickType(ListExpensesQueryDto, ['page', 'limit'] as const) {}

export class ListSpendingJournalsQueryDto extends JournalPaginationDto {
  @ApiPropertyOptional({ enum: JournalStatus })
  @IsOptional()
  @IsEnum(JournalStatus)
  status?: JournalStatus;
}

export class JournalCategoryTotalDto {
  @ApiProperty()
  categoryId: string;
  @ApiProperty()
  name: string;
  @ApiPropertyOptional()
  normalizedName?: string;
  @ApiProperty()
  totalPaise: number;
  @ApiProperty()
  count: number;
}

export class SpendingJournalOptionDto {
  @ApiProperty()
  id: string;
  @ApiProperty()
  name: string;
  @ApiProperty({ enum: JournalStatus })
  status: JournalStatus;
  @ApiProperty()
  expenseCount: number;
}

export class SpendingJournalResponseDto extends SpendingJournalOptionDto {
  @ApiPropertyOptional()
  description?: string;
  @ApiProperty({ description: 'All linked expenses across all dates, in paise.' })
  totalPaise: number;
  @ApiProperty({ type: [JournalCategoryTotalDto] })
  categories: JournalCategoryTotalDto[];
  @ApiPropertyOptional()
  firstExpenseDate?: string;
  @ApiPropertyOptional()
  lastExpenseDate?: string;
  @ApiProperty()
  createdAt: string;
}

export class ListSpendingJournalsResponseDto {
  @ApiProperty({ type: [SpendingJournalResponseDto] })
  journals: SpendingJournalResponseDto[];
  @ApiProperty()
  total: number;
  @ApiProperty()
  page: number;
  @ApiProperty()
  limit: number;
  @ApiProperty()
  totalPages: number;
}

export class JournalExpensesResponseDto {
  @ApiProperty({ type: SpendingJournalResponseDto })
  journal: SpendingJournalResponseDto;
  @ApiProperty({ type: [ExpenseResponseDto] })
  expenses: ExpenseResponseDto[];
  @ApiProperty()
  total: number;
  @ApiProperty()
  page: number;
  @ApiProperty()
  limit: number;
  @ApiProperty()
  totalPages: number;
}

export class JournalOverviewDto {
  @ApiProperty()
  totalJournals: number;
  @ApiProperty()
  openJournals: number;
  @ApiProperty()
  completedJournals: number;
  @ApiProperty()
  totalPaise: number;
  @ApiProperty()
  expenseCount: number;
}
