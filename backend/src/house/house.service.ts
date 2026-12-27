import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model } from 'mongoose';
import { BillDto, PaymentDto, StageDto } from './house.dto';
import { Bill, Project, Receipt } from './house.schema';

export type Upload = { buffer: Buffer };
const formats = [
  ['image/jpeg', 'ffd8ff'],
  ['image/png', '89504e470d0a1a0a'],
  ['application/pdf', '255044462d'],
];

@Injectable()
export class HouseService {
  constructor(
    @InjectModel('HouseProject') private projects: Model<Project>,
    @InjectModel('HouseBill') private bills: Model<Bill>,
    @InjectModel('HouseReceipt') private receipts: Model<Receipt>,
  ) {}

  async overview(owner: string) {
    const [project, bills] = await Promise.all([
      this.projects.findOne({ owner }).select('budgetPaise stage progress -_id').lean(),
      this.bills.find({ owner }).sort({ date: -1, _id: -1 }).select('-owner -__v').lean(),
    ]);
    return { project: project ?? {}, bills };
  }

  updateProject(owner: string, change: number | StageDto) {
    const fields =
      typeof change === 'number'
        ? { budgetPaise: change }
        : { stage: change.stage, [`progress.${change.stage}`]: change.progress };
    return this.projects
      .findOneAndUpdate({ owner }, { $set: fields }, { upsert: true, returnDocument: 'after' })
      .select('budgetPaise stage progress -_id')
      .lean();
  }

  async receipt(owner: string, id: string) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException();
    const file = await this.receipts.findOne({ owner, _id: id });
    if (!file) throw new NotFoundException();
    return file;
  }

  // Keep binary data out of the dashboard query and Mongo's per-bill size limit.
  private async attach<T>(
    owner: string,
    file: Upload | undefined,
    save: (receipt?: string) => Promise<T>,
  ) {
    if (!file) return save();
    const prefix = file.buffer.subarray(0, 8).toString('hex');
    const mime = formats.find(([, start]) => prefix.startsWith(start))?.[0];
    if (!mime) throw new BadRequestException('Attach a JPG, PNG or PDF receipt.');
    const receipt = await this.receipts.create({ owner, mime, data: file.buffer });
    try {
      return await save(receipt.id);
    } catch (error) {
      await receipt.deleteOne();
      throw error;
    }
  }

  async create(owner: string, dto: BillDto, file?: Upload, paymentFile?: Upload) {
    const { payment, ...bill } = dto;
    if (paymentFile && !payment) throw new BadRequestException('A payment receipt requires a payment.');
    if (bill.allocations.reduce((sum, line) => sum + line.amountPaise, 0) !== bill.totalPaise) {
      throw new BadRequestException('The split must match the bill total.');
    }
    if (payment && payment.amountPaise > bill.totalPaise) {
      throw new BadRequestException('Payment exceeds the bill total.');
    }
    const key = { owner, requestId: bill.requestId };
    const existing = await this.bills.findOne(key).select('_id');
    if (existing) return existing;
    try {
      return await this.attach(owner, file, (receipt) =>
        this.attach(owner, paymentFile, async (proof) => {
          const payments = payment ? [{ ...payment, receipt: proof }] : [];
          const saved = await this.bills.create({ ...bill, owner, receipt, payments });
          return { _id: saved._id };
        }),
      );
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return this.bills.findOne(key).select('_id');
      throw error;
    }
  }

  async pay(owner: string, id: string, dto: PaymentDto, file?: Upload) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException();
    const key = { owner, _id: id };
    const bill = await this.bills.findOne(key).select('payments.requestId').lean();
    if (!bill) throw new NotFoundException();
    if (bill.payments.some((p) => p.requestId === dto.requestId)) return { _id: id };
    return this.attach(owner, file, async (receipt) => {
      // Check the remaining balance in the same atomic write as the append.
      const result = await this.bills.updateOne(
        {
          ...key,
          'payments.requestId': { $ne: dto.requestId },
          $expr: {
            $lte: [{ $add: [{ $sum: '$payments.amountPaise' }, dto.amountPaise] }, '$totalPaise'],
          },
        },
        { $push: { payments: { ...dto, receipt } } },
      );
      if (!result.matchedCount)
        throw new BadRequestException('Balance changed. Refresh and check the amount due.');
      return { _id: id };
    });
  }
}
