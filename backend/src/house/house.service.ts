import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isObjectIdOrHexString, Model } from 'mongoose';
import {
  AddPaymentDto,
  BillDto,
  EditBillDto,
  EditPaymentDto,
  ReceiptTargetDto,
  StageDto,
} from './house.dto';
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
    const [project, bills, pending] = await Promise.all([
      this.projects.findOne({ owner }).select('budgetPaise stage progress -_id').lean(),
      this.bills.find({ owner }).sort({ date: -1, _id: -1 }).select('-owner -__v').lean(),
      this.receipts.find({ owner, pendingRemoval: true }).select('_id').lean(),
    ]);
    // Retry only explicitly requested removals interrupted after unlinking.
    const overview = { project: project ?? {}, bills };
    try {
      await this.release(
        owner,
        pending.map((file) => String(file._id)),
      );
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      return { ...overview, cleanupPending: true };
    }
    return overview;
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
    if (!(await this.linked(owner, id))) throw new NotFoundException();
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
    const receipt = new this.receipts({ owner, mime, data: file.buffer });
    try {
      await receipt.save();
      return await save(receipt.id);
    } catch (error) {
      await this.release(owner, [receipt.id]);
      throw error;
    }
  }

  async create(owner: string, dto: BillDto, file?: Upload, paymentFile?: Upload) {
    const { payment, ...bill } = dto;
    if (paymentFile && !payment) throw new BadRequestException('A payment receipt requires a payment.');
    this.checkAllocations(bill);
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
          const saved = await this.bills.create({ ...bill, owner, revision: 0, receipt, payments });
          return { _id: saved._id };
        }),
      );
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return this.bills.findOne(key).select('_id');
      throw error;
    }
  }

  async pay(owner: string, id: string, input: AddPaymentDto, file?: Upload) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException();
    const { revision, ...dto } = input;
    const key = { owner, _id: id };
    const bill = await this.bills.findOne(key).select('payments.requestId revision').lean();
    if (!bill) throw new NotFoundException();
    if (bill.payments.some((p) => p.requestId === dto.requestId)) return { _id: id };
    if (revision !== undefined && (bill.revision ?? 0) !== revision) this.conflict();
    return this.attach(owner, file, async (receipt) => {
      // Check the remaining balance in the same atomic write as the append.
      const result = await this.bills.updateOne(
        {
          ...(revision === undefined ? key : this.guard(owner, id, revision)),
          'payments.requestId': { $ne: dto.requestId },
          $expr: {
            $lte: [{ $add: [{ $sum: '$payments.amountPaise' }, dto.amountPaise] }, '$totalPaise'],
          },
        },
        { $push: { payments: { ...dto, receipt } }, $inc: { revision: 1 } },
      );
      if (!result.matchedCount) {
        const current = await this.bills.findOne(key).select('payments.requestId revision').lean();
        if (current?.payments.some((p) => p.requestId === dto.requestId)) {
          await this.release(owner, [receipt]);
          return { _id: id };
        }
        if (revision !== undefined && (!current || (current.revision ?? 0) !== revision))
          this.conflict();
        throw new BadRequestException('Payment exceeds the balance due.');
      }
      return { _id: id };
    });
  }

  private checkAllocations(bill: Pick<BillDto, 'allocations' | 'totalPaise'>) {
    if (bill.allocations.reduce((sum, line) => sum + line.amountPaise, 0) !== bill.totalPaise)
      throw new BadRequestException('The split must match the bill total.');
  }

  private conflict(): never {
    throw new ConflictException('This bill changed. Reload and review it before trying again.');
  }

  // Existing bills predate revisions. Every change, including an append, advances the same counter.
  private guard(owner: string, id: string, revision: number) {
    return { owner, _id: id, revision: revision === 0 ? { $in: [null, 0] } : revision };
  }

  private async snapshot(owner: string, id: string, revision: number) {
    if (!isObjectIdOrHexString(id)) throw new NotFoundException();
    const bill = await this.bills.findOne({ owner, _id: id }).lean();
    if (!bill) throw new NotFoundException('Bill no longer available.');
    if ((bill.revision ?? 0) !== revision) this.conflict();
    return bill;
  }

  private paymentIndex(bill: Bill, paymentId: string) {
    const index = bill.payments.findIndex((p) => p.requestId === paymentId);
    if (index === -1) throw new NotFoundException('Payment not found.');
    return index;
  }

  private async change(
    owner: string,
    id: string,
    revision: number,
    fields: Record<string, unknown>,
    retired: (string | undefined | null)[] = [],
  ) {
    const set: Record<string, unknown> = {};
    const unset: Record<string, 1> = {};
    for (const [key, value] of Object.entries(fields)) {
      if (value === undefined) unset[key] = 1;
      else set[key] = value;
    }
    await this.prepareRemoval(owner, retired);
    const result = await this.bills.updateOne(
      this.guard(owner, id, revision),
      { $set: set, $unset: unset, $inc: { revision: 1 } },
      { runValidators: true },
    );
    if (!result.matchedCount) this.conflict();
    await this.release(owner, retired);
    return { _id: id };
  }

  async editBill(owner: string, id: string, dto: EditBillDto) {
    const bill = await this.snapshot(owner, id, dto.revision);
    this.checkAllocations(dto);
    const paid = bill.payments.reduce((sum, p) => sum + p.amountPaise, 0);
    if (dto.totalPaise < paid)
      throw new BadRequestException(
        'Total is below payments already recorded. Correct the payments first.',
      );
    return this.change(owner, id, dto.revision, {
      description: dto.description,
      totalPaise: dto.totalPaise,
      date: dto.date,
      allocations: dto.allocations,
      vendor: dto.vendor,
      notes: dto.notes,
      dueDate: dto.dueDate,
      reference: dto.reference,
    });
  }

  async editPayment(owner: string, id: string, paymentId: string, dto: EditPaymentDto) {
    const bill = await this.snapshot(owner, id, dto.revision);
    const index = this.paymentIndex(bill, paymentId);
    const others = bill.payments.reduce((sum, p, i) => sum + (index === i ? 0 : p.amountPaise), 0);
    if (others + dto.amountPaise > bill.totalPaise)
      throw new BadRequestException('Payments cannot exceed the bill total.');
    const prefix = 'payments.' + index + '.';
    return this.change(owner, id, dto.revision, {
      [prefix + 'amountPaise']: dto.amountPaise,
      [prefix + 'method']: dto.method,
      [prefix + 'date']: dto.date,
      [prefix + 'reference']: dto.reference,
    });
  }

  async removePayments(owner: string, id: string, revision: number, paymentId?: string) {
    const bill = await this.snapshot(owner, id, revision);
    const index = paymentId === undefined ? undefined : this.paymentIndex(bill, paymentId);
    const removed = index === undefined ? bill.payments : [bill.payments[index]];
    const payments = index === undefined ? [] : bill.payments.filter((_, i) => i !== index);
    return this.change(
      owner,
      id,
      revision,
      { payments },
      removed.map((p) => p.receipt),
    );
  }

  async deleteBill(owner: string, id: string, revision: number) {
    const bill = await this.snapshot(owner, id, revision);
    const retired = [bill.receipt, ...bill.payments.map((p) => p.receipt)];
    await this.prepareRemoval(owner, retired);
    const result = await this.bills.deleteOne(this.guard(owner, id, revision));
    if (!result.deletedCount) this.conflict();
    await this.release(owner, retired);
    return { _id: id };
  }

  async changeReceipt(owner: string, id: string, dto: ReceiptTargetDto, file?: Upload) {
    const bill = await this.snapshot(owner, id, dto.revision);
    const index = dto.paymentId ? this.paymentIndex(bill, dto.paymentId) : undefined;
    const path = index === undefined ? 'receipt' : 'payments.' + index + '.receipt';
    const old = index === undefined ? bill.receipt : bill.payments[index].receipt;
    if (!file && !old) throw new NotFoundException('No receipt attached.');
    return this.attach(owner, file, (receipt) =>
      this.change(owner, id, dto.revision, { [path]: receipt }, [old]),
    );
  }

  private linked(owner: string, receipt: string) {
    return this.bills.exists({ owner, $or: [{ receipt }, { 'payments.receipt': receipt }] });
  }

  // This marker is a retry hint only. It never authorizes deletion while a link exists,
  // including when an edit loses the revision race. No legacy file is swept by age.
  private async prepareRemoval(owner: string, candidates: (string | null | undefined)[]) {
    const ids = candidates.filter((id) => id && isObjectIdOrHexString(id));
    if (ids.length) {
      await this.receipts.updateMany(
        { owner, _id: { $in: ids } },
        { $set: { pendingRemoval: true } },
        { timestamps: false },
      );
    }
  }

  // No client can submit a stored file ID. New links always use fresh IDs. On standalone
  // MongoDB unlink first, then reclaim only unreferenced files, including failed uploads.
  private async release(owner: string, candidates: (string | null | undefined)[]) {
    for (const id of new Set(candidates)) {
      if (!id || !isObjectIdOrHexString(id)) continue;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          if (!(await this.linked(owner, id))) await this.receipts.deleteOne({ owner, _id: id });
          break;
        } catch {
          if (attempt)
            throw new ServiceUnavailableException(
              'Receipt cleanup could not finish. Reload to check the saved bill before retrying.',
            );
        }
      }
    }
  }
}
