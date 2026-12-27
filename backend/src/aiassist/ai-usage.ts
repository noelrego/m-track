import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Schema } from 'mongoose';

interface Usage {
  _id: string;
  count: number;
  expiresAt: Date;
}

export const usageSchema = new Schema<Usage>(
  {
    _id: String,
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { collection: 'ai_daily_usage', versionKey: false },
);

@Injectable()
export class AiUsage {
  constructor(
    @InjectModel('AiDailyUsage') private readonly usage: Model<Usage>,
    private readonly config: ConfigService,
  ) {}

  async reserve(userId: string, now = new Date()) {
    const configured = Number(this.config.get<string>('AI_ASSIST_DAILY_LIMIT'));
    const limit = Number.isSafeInteger(configured) && configured > 0 ? configured : 20;
    const day = now.toISOString().slice(0, 10);
    const expiresAt = new Date(day + 'T00:00:00Z');
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 1);

    // A fixed UTC day key works across API replicas and does not depend on TTL cleanup timing.
    const _id = userId + ':' + day;
    try {
      await this.usage.updateOne(
        { _id, count: { $lt: limit } },
        { $inc: { count: 1 }, $setOnInsert: { expiresAt } },
        { upsert: true },
      );
    } catch (error) {
      if ((error as { code?: number }).code !== 11000) throw error;
      // An initial insert may have raced another request. Retry without upserting.
      const retry = await this.usage.updateOne({ _id, count: { $lt: limit } }, { $inc: { count: 1 } });
      if (!retry.matchedCount) {
        throw new HttpException(
          'Daily AI Assist limit reached. Try again after 00:00 UTC.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
  }
}
