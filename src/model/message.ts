import mongoose, { Schema, Document } from 'mongoose';
import { IMessage } from '../interfaces/IMessage';

interface MessageDocument extends Omit<IMessage, '_id'>, Document {}

const PayloadReferenceSchema = new Schema({
  storageType: {
    type: String,
    required: true,
    enum: ["mongo", "r2", "dropbox", "s3", "redis", "api", "other", "none"]
  },
  uri: { type: String },
  apiToken: { type: String },
  accessKeyS3: { type: String },
  secretKeyS3: { type: String },
  collectionName: { type: String },
  documentId: { type: String },
  bucket: { type: String },
  key: { type: String },
  filePath: { type: String },
  apiHeaders: { type: Schema.Types.Mixed },
  apiBody: { type: Schema.Types.Mixed },
  data: { type: Schema.Types.Mixed }
}, { _id: false });

const AggregationCounterRefSchema = new Schema({
  aggregationKey: {
    type: String,
    required: true
  },
  taskType: {
    type: String,
    required: true
  },
  updateOnStatus: [{
    type: String,
    enum: ['done', 'failed', 'processing', 'cancel'],
    default: 'done'
  }],
  resultMapping: {
    type: String
  }
}, { _id: false });

const MessageSchema = new Schema({
  messageType: {
    type: String,
    required: true,
    index: true
  },
  payloadReference: {
    type: PayloadReferenceSchema,
    required: true
  },
  status: {
    type: String,
    required: true,
    enum: ['pending', 'reserved', 'processing', 'done', 'failed', 'cancel'],
    default: 'pending',
    index: true
  },
  parentId: {
    type: Schema.Types.ObjectId,
    default: null
  },
  requestId: {
    type: String,
    required: true 
  },
  retry: {
    type: Number,
    default: 0
  },
  maxRetry: {
    type: Number,
    default: 3
  },
  retryPolicy: {
    type: String,
    required: true,
    enum: ['none', 'linear', 'exponential'],
    default: 'linear'
  },
  timeoutMs: {
    type: Number,
    required: true,
    default: 60000 // 1 minute
  },
  errorMessage: {
    type: String,
    default: null
  },
  availableAt: {
    type: Date,
    default: Date.now,
    index: true
  },
  expiredAt: {
    type: Date,
    default: null
  },
  reservedBy: {
    type: String,
    default: null,
    index: true
  },
  reservedAt: {
    type: Date,
    default: null
  },
  processingAt: {
    type: Date,
    default: null
  },
  doneAt: {
    type: Date,
    default: null
  },
  failedAt: {
    type: Date,
    default: null
  },
  lastErrorMessage: {
    type: String,
    default: null
  },
  // 🆕 AGGREGATION COUNTER TRACKING
  aggregationCounters: [AggregationCounterRefSchema]
}, {
  timestamps: true,
  collection: 'messages'
});

// Compound indexes for efficient queries
MessageSchema.index({ status: 1, availableAt: 1, messageType: 1, expiredAt: 1 });
MessageSchema.index({ status: 1, reservedBy: 1 });
MessageSchema.index({ messageType: 1, status: 1, availableAt: 1 });
MessageSchema.index({ requestId: 1 });

export const Message = mongoose.model<MessageDocument>('Message', MessageSchema);
export type { MessageDocument };
