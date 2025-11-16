import { Types } from 'mongoose';
import { IPayloadReference } from './IPayloadReference';

// Định nghĩa khi nào counter sẽ được update
export type MessageUpdateTrigger = 'done' | 'failed' | 'processing' | 'cancel';

export interface IMessage {
  _id?: Types.ObjectId | null;
  messageType: string;
  payloadReference: IPayloadReference;
  status: 'pending' | 'reserved' | 'processing' | 'done' | 'failed' | 'cancel';
  parentId?: Types.ObjectId | null;
  requestId: string;
  retry: number;
  maxRetry: number;
  retryPolicy: 'none' | 'linear' | 'exponential';
  timeoutMs: number;
  createdAt: Date;
  updatedAt: Date;
  errorMessage?: string | null;
  availableAt: Date;
  expiredAt: Date | null;
  reservedBy?: string | null;
  reservedAt?: Date | null;
  processingAt?: Date | null;
  doneAt?: Date | null;
  failedAt?: Date | null;
  lastErrorMessage?: string | null;
  
  // 🆕 AGGREGATION COUNTER TRACKING
  aggregationCounters?: AggregationCounterRef[]; // Danh sách counters cần cập nhật khi message complete
}

/**
 * Reference tới aggregation counter cần cập nhật khi message hoàn thành
 */
export interface AggregationCounterRef {
  aggregationKey: string;        // Key của counter (requestId:stepId)
  taskType: string;             // Loại task này đại diện (để ghi vào results)
  updateOnStatus?: MessageUpdateTrigger[]; // Khi nào thì update counter (default: ['done'])
  resultMapping?: string;       // JSONPath để extract result từ message result
}