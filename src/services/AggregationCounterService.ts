import { Types } from 'mongoose';
import { AggregationCounterRepository } from '../repositories/aggregationCounter';
import { 
  CreateAggregationCounterDto, 
  IncrementCounterDto,
  AggregationCounterDto 
} from '../dto/AggregationCounterDto';
import { IAggregationCounter } from '../interfaces/IAggregationCounter';
import { MessageRepository } from '../repositories/message';
import { Dto as WorkerRegistryDto } from '../dto/WorkerRegistryDto';

export class AggregationCounterService {
  private counterRepository = new AggregationCounterRepository();
  private messageRepository = new MessageRepository();

  // Tạo counter mới
  async createCounter(dto: CreateAggregationCounterDto): Promise<AggregationCounterDto> {
    try {
      const aggregationKey = `${dto.requestId}:${dto.stepId}`;
      
      // Check if counter already exists
      const existingCounter = await this.counterRepository.getCounterByKey(aggregationKey);
      if (existingCounter) {
        throw new Error(`Aggregation counter already exists: ${aggregationKey}`);
      }

      const counterData: Omit<IAggregationCounter, '_id' | 'createdAt' | 'updatedAt'> = {
        requestId: dto.requestId,
        stepId: dto.stepId,
        aggregationKey,
        targetMessageType: dto.targetMessageType,
        expectedCount: dto.expectedCount,
        currentCount: 0,
        status: 'waiting',
        timeoutAt: dto.timeoutAt ? new Date(dto.timeoutAt) : null,
        timeoutMs: dto.timeoutMs? dto.timeoutMs : 60000, // Default 60 seconds
        parentResults: dto.parentResults,
        completedTaskMessageIds: [],
        ...(dto.delayMs !== undefined && { delayMs: dto.delayMs }),
        ...(dto.targetMessageAggregationCounters !== undefined && { targetMessageAggregationCounters: dto.targetMessageAggregationCounters })
      };

      const savedCounter = await this.counterRepository.createCounter(counterData);
      return this.mapToDto(savedCounter);
    } catch (error) {
      throw error;
    }
  }

  // Increment counter và tự động tạo target message nếu complete
  async incrementCounter(
    workerRegistry: WorkerRegistryDto,
    dto: IncrementCounterDto
  ): Promise<{
    counter: AggregationCounterDto | null;
    isComplete: boolean;
    messageCreated?: boolean;
  }> {
    try {
      const result = await this.counterRepository.incrementCounter(
        dto.aggregationKey,
        dto.taskType,
        dto.result,
        dto.workerId || workerRegistry.workerId,
        dto.messageId
      );

      if (!result.counter) {
        return { counter: null, isComplete: false };
      }

      let messageCreated = false;

      // Nếu complete, tự động tạo target message
      if (result.isComplete) {
        try {
          await this.createTargetMessage(workerRegistry, result.counter);
          messageCreated = true;
          
          // Update counter status to completed
          await this.counterRepository.updateCounterStatus(
            dto.aggregationKey, 
            'completed'
          );
        } catch (error) {
          // Update counter status to failed
          await this.counterRepository.updateCounterStatus(
            dto.aggregationKey, 
            'failed'
          );
          throw error;
        }
      }

      return {
        counter: this.mapToDto(result.counter),
        isComplete: result.isComplete,
        messageCreated
      };
    } catch (error) {
      throw error;
    }
  }

  // Lấy counter theo key
  async getCounterByKey(aggregationKey: string): Promise<AggregationCounterDto | null> {
    try {
      const counter = await this.counterRepository.getCounterByKey(aggregationKey);
      return counter ? this.mapToDto(counter) : null;
    } catch (error) {
      throw error;
    }
  }

  // Lấy counters theo requestId  
  async getCountersByRequestId(requestId: string): Promise<AggregationCounterDto[]> {
    try {
      const counters = await this.counterRepository.getCountersByRequestId(requestId);
      return counters.map(counter => this.mapToDto(counter));
    } catch (error) {
      throw error;
    }
  }

  // Xử lý timeout counters
  async handleTimeoutCounters(): Promise<number> {
    try {
      const timedOutCounters = await this.counterRepository.getTimedOutCounters();
      let processedCount = 0;

      for (const counter of timedOutCounters) {
        try {
          // Update status to ready (partial completion)
          await this.counterRepository.updateCounterStatus(
            counter.aggregationKey,
            'ready'
          );

          // Create target message with partial results
          const dummyWorkerRegistry: WorkerRegistryDto = {
            workerId: 'system-timeout',
            role: 'system',
            platform: 'nodejs_container',
            lastSeen: new Date(),
            createdAt: new Date(),
            updatedAt: new Date(),
            typeConfig: [],
            coder: 'system'
          };

          await this.createTargetMessage(dummyWorkerRegistry, counter);
          
          // Mark as completed
          await this.counterRepository.updateCounterStatus(
            counter.aggregationKey,
            'completed'
          );

          processedCount++;
        } catch (error) {
          await this.counterRepository.updateCounterStatus(
            counter.aggregationKey,
            'failed'
          );
        }
      }

      return processedCount;
    } catch (error) {
      throw error;
    }
  }

  // Private method để tạo target message
  private async createTargetMessage(
    workerRegistry: WorkerRegistryDto,
    counter: IAggregationCounter
  ): Promise<void> {
    // Tính availableAt dựa trên delayMs
    const availableAt = counter.delayMs && counter.delayMs > 0 
      ? new Date(Date.now() + counter.delayMs)
      : new Date();

    const targetMessage = {
      messageType: counter.targetMessageType,
      payloadReference: {
        storageType: 'none' as const,
        data: counter.parentResults
      },
      status: 'pending' as const,
      requestId: counter.requestId,
      retry: 0,
      maxRetry: 3,
      retryPolicy: 'exponential' as const,
      timeoutMs: counter.timeoutMs || 3600000, // 1 hour
      ...(counter.targetMessageAggregationCounters && counter.targetMessageAggregationCounters.length > 0 && {
        aggregationCounters: counter.targetMessageAggregationCounters
      })
    };

    // Directly create message using repository to avoid circular dependency
    const messageData = {
      ...targetMessage,
      parentId: null,
      errorMessage: null,
      availableAt: availableAt, // Sử dụng availableAt đã tính toán
      expiredAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      reservedBy: null,
      reservedAt: null,
      processingAt: null,
      doneAt: null,
      failedAt: null,
      lastErrorMessage: null
    };

    await this.messageRepository.createMessage(messageData);
    
    const delayInfo = counter.delayMs && counter.delayMs > 0 
      ? ` (delayed by ${counter.delayMs}ms, available at ${availableAt.toISOString()})`
      : '';
  }

  // Map IAggregationCounter to DTO
  private mapToDto(counter: IAggregationCounter): AggregationCounterDto {
    return {
      requestId: counter.requestId,
      stepId: counter.stepId,
      aggregationKey: counter.aggregationKey,
      targetMessageType: counter.targetMessageType,
      expectedCount: counter.expectedCount,
      currentCount: counter.currentCount,
      status: counter.status,
      createdAt: counter.createdAt.toISOString(),
      updatedAt: counter.updatedAt.toISOString(),
      timeoutAt: counter.timeoutAt ? counter.timeoutAt.toISOString() : null,
      parentResults: counter.parentResults,
      completedTaskMessageIds: counter.completedTaskMessageIds.map(id => id.toString()),
      ...(counter.delayMs !== undefined && { delayMs: counter.delayMs }),
      ...(counter.targetMessageAggregationCounters !== undefined && { targetMessageAggregationCounters: counter.targetMessageAggregationCounters })
    };
  }
}