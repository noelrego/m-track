import { Schema, type InferSchemaType } from 'mongoose';

export const projectSchema = new Schema(
  {
    owner: { type: String, required: true, unique: true },
    budgetPaise: Number,
    stage: String,
    progress: { type: Map, of: Number },
  },
  { collection: 'house_projects', timestamps: true },
);

const entry = {
  requestId: { type: String, required: true },
  date: { type: String, required: true },
  reference: String,
  receipt: String,
};
const payment = new Schema(
  {
    ...entry,
    amountPaise: { type: Number, required: true },
    method: { type: String, required: true },
  },
  { _id: false },
);
const allocation = new Schema(
  {
    area: String,
    type: String,
    detail: String,
    amountPaise: Number,
  },
  { _id: false },
);

export const billSchema = new Schema(
  {
    ...entry,
    owner: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    totalPaise: { type: Number, required: true },
    vendor: { type: String, trim: true },
    dueDate: String,
    notes: String,
    revision: Number,
    allocations: [allocation],
    payments: [payment],
  },
  { collection: 'house_bills', timestamps: true },
);
billSchema.index({ owner: 1, requestId: 1 }, { unique: true });
billSchema.index({ owner: 1, date: -1, _id: -1 });

export const receiptSchema = new Schema(
  {
    owner: { type: String, required: true },
    pendingRemoval: { type: Boolean, index: true, sparse: true },
    mime: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { collection: 'house_receipts', timestamps: true },
);

export type Project = InferSchemaType<typeof projectSchema>;
export type Bill = InferSchemaType<typeof billSchema>;
export type Receipt = InferSchemaType<typeof receiptSchema>;
