import {
  Body,
  CanActivate,
  ExecutionContext,
  Injectable,
  UseGuards,
  UnsupportedMediaTypeException,
  Controller,
  Delete,
  Get,
  Header,
  Param,
  Patch,
  Post,
  Put,
  Req,
  StreamableFile,
} from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiTags } from '@nestjs/swagger';
import { AuthenticatedRequest, RequireFeature } from '../common';
import {
  AddPaymentDto,
  BillDto,
  BudgetDto,
  EditBillDto,
  EditPaymentDto,
  ReceiptTargetDto,
  PutReceiptDto,
  RevisionDto,
  StageDto,
} from './house.dto';
import { HouseService } from './house.service';

@Injectable()
class RejectUploads implements CanActivate {
  canActivate(context: ExecutionContext) {
    if (context.switchToHttp().getRequest().is('multipart/*'))
      throw new UnsupportedMediaTypeException(
        'Receipts now stay on your device. Reload SpendWise before attaching files.',
      );
    return true;
  }
}

@UseGuards(RejectUploads)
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
  create(@Req() req: AuthenticatedRequest, @Body() dto: BillDto) {
    return this.house.create(req.user!.sub, dto);
  }

  @Post('bills/:id/payments')
  pay(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: AddPaymentDto) {
    return this.house.pay(req.user!.sub, id, dto);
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
  putReceipt(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: PutReceiptDto) {
    return this.house.changeReceipt(req.user!.sub, id, dto, dto.receipt);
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
