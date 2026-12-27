import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

export const areas = [
  'land',
  'design',
  'site',
  'foundation',
  'structure',
  'roof',
  'plumbing',
  'water',
  'electrical',
  'utilities',
  'finishes',
  'interiors',
  'outdoor',
];
const types = ['materials', 'labour', 'fees', 'equipment', 'other'];
const methods = ['Cash', 'UPI', 'Bank', 'Card', 'Other'];
const optional = (_: unknown, value: unknown) => value !== undefined;
const maxPaise = 1_000_000_000_000;

export class BudgetDto {
  @IsInt() @Min(1) @Max(maxPaise) budgetPaise: number;
}

export class StageDto {
  @IsIn(areas) stage: string;
  @IsInt() @Min(0) @Max(100) progress: number;
}

export class AllocationDto {
  @IsIn(areas) area: string;
  @IsIn(types) type: string;
  @ValidateIf(optional) @IsString() @MaxLength(60) detail?: string;
  @IsInt() @Min(1) @Max(maxPaise) amountPaise: number;
}

class DatedEntry {
  @IsUUID('4') requestId: string;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) date: string;
  @ValidateIf(optional) @IsString() @MaxLength(120) reference?: string;
}

export class PaymentDto extends DatedEntry {
  @IsInt() @Min(1) @Max(maxPaise) amountPaise: number;
  @IsIn(methods) method: string;
}

export class BillDto extends DatedEntry {
  @IsString() @Matches(/\S/) @MaxLength(150) description: string;
  @IsInt() @Min(1) @Max(maxPaise) totalPaise: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations: AllocationDto[];
  @ValidateIf(optional) @IsObject() @ValidateNested() @Type(() => PaymentDto) payment?: PaymentDto;
  @ValidateIf(optional) @IsString() @MaxLength(100) vendor?: string;
  @ValidateIf(optional) @IsString() @MaxLength(1500) notes?: string;
  @ValidateIf(optional)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate?: string;
}
