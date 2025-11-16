import { Types } from 'mongoose';
import { AggregationCounterRef } from './IMessage';

export interface IAggregationCounter {
  _id?: Types.ObjectId | null;
  requestId: string;
  stepId: string;
  aggregationKey: string; // requestId:stepId
  targetMessageType: string;
  expectedCount: number;
  currentCount: number;
  status: 'waiting' | 'ready' | 'processing' | 'completed' | 'failed';
  createdAt: Date;
  updatedAt: Date;
  timeoutAt?: Date | null; // Thời điểm mà counter sẽ timeout
  timeoutMs?: number; // Số milliseconds mà message lúc tạo ra sẽ được phép chạy, 
  parentResults?: any; // Results from previous step
  completedTaskMessageIds: (Types.ObjectId | string)[]; // Danh sách _id của các task messages đã hoàn thành
  delayMs?: number; // Số milliseconds delay khi tạo target message
  targetMessageAggregationCounters?: AggregationCounterRef[]; // Aggregation counters cho target message
}