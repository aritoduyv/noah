import mongoose, { Schema } from 'mongoose';
import { IAggregationCounter } from '../interfaces/IAggregationCounter';

const AggregationCounterRefSchema = new Schema({
  aggregationKey: { type: String, required: true },
  taskType: { type: String, required: true },
  updateOnStatus: [{ type: String, required: false }],
  resultMapping: { type: String, required: false }
}, { _id: false });

const AggregationCounterSchema = new Schema<IAggregationCounter>({
  requestId: { type: String, required: true, index: true },
  stepId: { type: String, required: true },
  aggregationKey: { type: String, required: true, unique: true, index: true },
  targetMessageType: { type: String, required: true },
  expectedCount: { type: Number, required: true, min: 1 },
  currentCount: { type: Number, required: true, default: 0, min: 0 },
  status: { 
    type: String, 
    required: true, 
    enum: ['waiting', 'ready', 'processing', 'completed', 'failed'],
    default: 'waiting'
  },
  createdAt: { type: Date, required: true, default: Date.now },
  updatedAt: { type: Date, required: true, default: Date.now },
  timeoutAt: { type: Date, required: false },
  parentResults: { type: Schema.Types.Mixed, required: false },
  completedTaskMessageIds: [{ type: Schema.Types.ObjectId, required: false }], // Track completed message IDs
  delayMs: { type: Number, required: false, min: 0 }, // Delay in milliseconds for target message creation
  targetMessageAggregationCounters: [AggregationCounterRefSchema] // Aggregation counters for target message
});

// Compound index for efficient queries
AggregationCounterSchema.index({ requestId: 1, stepId: 1 });
AggregationCounterSchema.index({ status: 1, timeoutAt: 1 });

export const AggregationCounter = mongoose.model<IAggregationCounter>('AggregationCounter', AggregationCounterSchema);