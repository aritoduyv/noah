import { AggregationCounterRef } from '../interfaces/IMessage';

export interface AggregationCounterDto {
  requestId: string;
  stepId: string;
  aggregationKey: string;
  targetMessageType: string;
  expectedCount: number;
  currentCount: number;
  status: 'waiting' | 'ready' | 'processing' | 'completed' | 'failed';
  createdAt: string; // ISO string for JSON
  updatedAt: string; // ISO string for JSON
  timeoutAt?: string | null; // ISO string for JSON
  parentResults?: any;
  completedTaskMessageIds: string[]; // ObjectIds as strings for JSON
  delayMs?: number; // Số milliseconds delay khi tạo target message
  targetMessageAggregationCounters?: AggregationCounterRef[]; // Aggregation counters cho target message
}

export interface CreateAggregationCounterDto {
  requestId: string;
  stepId: string;
  targetMessageType: string;
  expectedCount: number;
  timeoutMs?: number;
  timeoutAt?: string; // ISO string
  parentResults?: any;
  delayMs?: number; // Số milliseconds delay khi tạo target message
  targetMessageAggregationCounters?: AggregationCounterRef[]; // Aggregation counters cho target message
}

export interface IncrementCounterDto {
  aggregationKey: string;
  taskType: string;
  result: any;
  workerId?: string;
  messageId?: string; // ID của message đã hoàn thành
}

export class AggregationCounterDtoValidator {
  validateCreate(data: any): data is CreateAggregationCounterDto {
    return (
      data &&
      typeof data.requestId === 'string' &&
      data.requestId.length > 0 &&
      typeof data.stepId === 'string' &&
      data.stepId.length > 0 &&
      typeof data.targetMessageType === 'string' &&
      data.targetMessageType.length > 0 &&
      typeof data.expectedCount === 'number' &&
      data.expectedCount > 0 &&
      (data.timeoutMs === undefined || typeof data.timeoutMs === 'number') &&
      (data.delayMs === undefined || (typeof data.delayMs === 'number' && data.delayMs >= 0))
    );
  }

  validateIncrement(data: any): data is IncrementCounterDto {
    return (
      data &&
      typeof data.aggregationKey === 'string' &&
      data.aggregationKey.length > 0 &&
      typeof data.taskType === 'string' &&
      data.taskType.length > 0 &&
      data.result !== undefined &&
      (data.workerId === undefined || typeof data.workerId === 'string')
    );
  }
}