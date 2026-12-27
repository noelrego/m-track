import {
  BadRequestException,
  Body,
  CallHandler,
  Controller,
  Delete,
  ExecutionContext,
  Get,
  Header,
  Injectable,
  NestInterceptor,
  Param,
  Patch,
  Post,
  Put,
  Req,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiForbiddenResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, RequireFeature } from '../common';
import {
  AddPaymentDto,
  BillDto,
  BudgetDto,
  EditBillDto,
  EditPaymentDto,
  ReceiptTargetDto,
  RevisionDto,
  StageDto,
} from './house.dto';
import { HouseService, Upload } from './house.service';

// Multipart submissions carry the same validated JSON as submissions without files.
@Injectable()
class ReadMultipart implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest();
    if (req.is('multipart/form-data')) {
      try {
        req.body = JSON.parse(req.body.payload);
        if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) throw new Error();
      } catch {
        throw new BadRequestException('Invalid receipt details.');
      }
    }
    return next.handle();
  }
}
const limits = { fileSize: 8 * 1024 * 1024, fields: 1 };
const BillFiles = FileFieldsInterceptor(
  [
    { name: 'receipt', maxCount: 1 },
    { name: 'paymentReceipt', maxCount: 1 },
  ],
  { limits: { ...limits, files: 2 } },
);

@ApiTags('House construction')
@ApiBearerAuth()
@ApiForbiddenResponse({ description: 'House construction is disabled for this account.' })
@RequireFeature('houseConstruction')
@Controller('house')
export class HouseController {
  constructor(private readonly house: HouseService) {}

  @Get()
  overview(@Req() req: AuthenticatedRequest) {
    return this.house.overview(req.user!.sub);
  }

  @Patch('budget')
  budget(@Req() req: AuthenticatedRequest, @Body() dto: BudgetDto) {
    return this.house.updateProject(req.user!.sub, dto.budgetPaise);
  }

  @Patch('stage')
  stage(@Req() req: AuthenticatedRequest, @Body() dto: StageDto) {
    return this.house.updateProject(req.user!.sub, dto);
  }

  @Post('bills')
  @UseInterceptors(BillFiles, ReadMultipart)
  create(
    @Req() req: AuthenticatedRequest,
    @Body() dto: BillDto,
    @UploadedFiles() files?: { receipt?: Upload[]; paymentReceipt?: Upload[] },
  ) {
    return this.house.create(req.user!.sub, dto, files?.receipt?.[0], files?.paymentReceipt?.[0]);
  }

  @Post('bills/:id/payments')
  @UseInterceptors(FileInterceptor('receipt', { limits: { ...limits, files: 1 } }), ReadMultipart)
  pay(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: AddPaymentDto,
    @UploadedFile() file?: Upload,
  ) {
    return this.house.pay(req.user!.sub, id, dto, file);
  }

  @Put('bills/:id')
  editBill(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: EditBillDto) {
    return this.house.editBill(req.user!.sub, id, dto);
  }

  @Delete('bills/:id')
  deleteBill(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: RevisionDto) {
    return this.house.deleteBill(req.user!.sub, id, dto.revision);
  }

  @Put('bills/:id/payments/:paymentId')
  editPayment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: EditPaymentDto,
  ) {
    return this.house.editPayment(req.user!.sub, id, paymentId, dto);
  }

  @Delete('bills/:id/payments/:paymentId')
  deletePayment(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Param('paymentId') paymentId: string,
    @Body() dto: RevisionDto,
  ) {
    return this.house.removePayments(req.user!.sub, id, dto.revision, paymentId);
  }

  @Delete('bills/:id/payments')
  clearPayments(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: RevisionDto) {
    return this.house.removePayments(req.user!.sub, id, dto.revision);
  }

  @Put('bills/:id/receipt')
  @UseInterceptors(FileInterceptor('receipt', { limits: { ...limits, files: 1 } }), ReadMultipart)
  putReceipt(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReceiptTargetDto,
    @UploadedFile() file?: Upload,
  ) {
    if (!file) throw new BadRequestException('Select a receipt.');
    return this.house.changeReceipt(req.user!.sub, id, dto, file);
  }

  @Delete('bills/:id/receipt')
  removeReceipt(
    @Req() req: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() dto: ReceiptTargetDto,
  ) {
    return this.house.changeReceipt(req.user!.sub, id, dto);
  }

  @Get('receipts/:id')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  async receipt(@Req() req: AuthenticatedRequest, @Param('id') id: string) {
    const file = await this.house.receipt(req.user!.sub, id);
    return new StreamableFile(file.data, { type: file.mime, disposition: 'attachment' });
  }
}
