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
  @Matches(/^\d{4}-\d{2}-\d{2}$/) @IsDateString({ strict: true }) date: string;
  @ValidateIf(optional) @IsString() @MaxLength(120) reference?: string;
}

class PaymentFields extends DatedEntry {
  @IsInt() @Min(1) @Max(maxPaise) amountPaise: number;
  @IsIn(methods) method: string;
}

// Immutable random handle, integrity digest and allowlisted extension. No device paths.
const localReceipt = /^local-[a-f0-9]{32}-[a-f0-9]{64}\.(jpg|png|pdf|webp)$/;

export class PaymentDto extends PaymentFields {
  @ValidateIf(optional) @Matches(localReceipt) receipt?: string;
  @IsUUID('4') requestId: string;
}

export class AddPaymentDto extends PaymentDto {
  @ValidateIf(optional) @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) revision?: number;
}

class BillFields extends DatedEntry {
  @IsString() @Matches(/\S/) @MaxLength(150) description: string;
  @IsInt() @Min(1) @Max(maxPaise) totalPaise: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(30)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => AllocationDto)
  allocations: AllocationDto[];
  @ValidateIf(optional) @IsString() @MaxLength(100) vendor?: string;
  @ValidateIf(optional) @IsString() @MaxLength(1500) notes?: string;
  @ValidateIf(optional)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  @IsDateString({ strict: true })
  dueDate?: string;
}

export class BillDto extends BillFields {
  @ValidateIf(optional) @Matches(localReceipt) receipt?: string;
  @IsUUID('4') requestId: string;
  @ValidateIf(optional) @IsObject() @ValidateNested() @Type(() => PaymentDto) payment?: PaymentDto;
}

export class EditBillDto extends BillFields {
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) revision: number;
}

export class EditPaymentDto extends PaymentFields {
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) revision: number;
}

export class RevisionDto {
  @IsInt() @Min(0) @Max(Number.MAX_SAFE_INTEGER) revision: number;
}

export class ReceiptTargetDto extends RevisionDto {
  @ValidateIf(optional) @IsUUID('4') paymentId?: string;
}

export class PutReceiptDto extends ReceiptTargetDto {
  @Matches(localReceipt) receipt: string;
}
