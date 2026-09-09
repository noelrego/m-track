import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

export enum JournalStatus {
  Open = 'open',
  Completed = 'completed',
}

export type SpendingJournalDocument = HydratedDocument<SpendingJournal>;

@Schema({ collection: 'spending_journals', timestamps: true })
export class SpendingJournal {
  @Prop({ type: String, required: true })
  ownerUserId: string;

  @Prop({ required: true, trim: true, maxlength: 100 })
  name: string;

  @Prop({ trim: true, maxlength: 500 })
  description?: string;

  @Prop({ type: String, enum: JournalStatus, default: JournalStatus.Open })
  status: JournalStatus;

  createdAt: Date;
  updatedAt: Date;
}

export const SpendingJournalSchema = SchemaFactory.createForClass(SpendingJournal);
SpendingJournalSchema.index({ ownerUserId: 1, createdAt: -1, _id: -1 });
