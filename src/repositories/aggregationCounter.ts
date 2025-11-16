import { Types } from 'mongoose';
import { AggregationCounter } from '../model/aggregationCounter';
import { IAggregationCounter } from '../interfaces/IAggregationCounter';

export class AggregationCounterRepository {

  // Tạo counter mới
  async createCounter(counterData: Omit<IAggregationCounter, '_id' | 'createdAt' | 'updatedAt'>): Promise<IAggregationCounter> {
    try {
      const counter = new AggregationCounter({
        ...counterData,
        createdAt: new Date(),
        updatedAt: new Date()
      });

      const savedCounter = await counter.save();
      return savedCounter;
    } catch (error) {
      throw error;
    }
  }

  // Increment counter atomically
  async incrementCounter(
    aggregationKey: string, 
    taskType: string, 
    result: any,
    workerId?: string,
    messageId?: string
  ): Promise<{ counter: IAggregationCounter | null; isComplete: boolean }> {
    try {
      let updateQuery: any;

      if (messageId) {
        // ✅ CHỖ QUAN TRỌNG: Chỉ increment nếu messageId chưa tồn tại
        updateQuery = {
          $addToSet: { completedTaskMessageIds: messageId },
          $set: { updatedAt: new Date() }
        };

        // Sử dụng conditional increment - chỉ tăng counter nếu messageId chưa có
        const existingCounter = await AggregationCounter.findOne({ 
          aggregationKey, 
          completedTaskMessageIds: { $in: [messageId] }
        });

        if (existingCounter) {
          return { counter: existingCounter, isComplete: false };
        }

        // MessageId chưa tồn tại, có thể tăng counter
        updateQuery.$inc = { currentCount: 1 };
      } else {
        // Không có messageId thì vẫn increment như bình thường
        updateQuery = {
          $inc: { currentCount: 1 },
          $set: { updatedAt: new Date() }
        };
      }

      const updatedCounter = await AggregationCounter.findOneAndUpdate(
        { 
          aggregationKey, 
          status: 'waiting', // Chỉ update nếu đang waiting
          ...(messageId && { completedTaskMessageIds: { $nin: [messageId] } }) // 🔒 DOUBLE CHECK
        },
        updateQuery,
        { 
          new: true, // Return updated document
          runValidators: true
        }
      );

      if (!updatedCounter) {
        return { counter: null, isComplete: false };
      }

      const isComplete = updatedCounter.currentCount >= updatedCounter.expectedCount;
      
      // Nếu complete, update status thành ready
      if (isComplete) {
        updatedCounter.status = 'ready';
        updatedCounter.updatedAt = new Date();
        await updatedCounter.save();
        
        
      } else {
        
      }

      return { counter: updatedCounter, isComplete };
    } catch (error) {
      throw error;
    }
  }

  // Lấy counter theo aggregation key
  async getCounterByKey(aggregationKey: string): Promise<IAggregationCounter | null> {
    try {
      return await AggregationCounter.findOne({ aggregationKey });
    } catch (error) {
      throw error;
    }
  }

  // Lấy counters theo requestId
  async getCountersByRequestId(requestId: string): Promise<IAggregationCounter[]> {
    try {
      return await AggregationCounter.find({ requestId }).sort({ createdAt: 1 });
    } catch (error) {
      throw error;
    }
  }

  // Update counter status
  async updateCounterStatus(
    aggregationKey: string, 
    status: 'waiting' | 'ready' | 'processing' | 'completed' | 'failed'
  ): Promise<IAggregationCounter | null> {
    try {
      const updatedCounter = await AggregationCounter.findOneAndUpdate(
        { aggregationKey },
        {
          $set: { 
            status,
            updatedAt: new Date()
          }
        },
        { new: true }
      );

      if (updatedCounter) {
      }

      return updatedCounter;
    } catch (error) {
      throw error;
    }
  }

  // Cleanup completed counters (for maintenance)
  async cleanupCompletedCounters(olderThanDays: number = 7): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - olderThanDays);

      const result = await AggregationCounter.deleteMany({
        status: 'completed',
        updatedAt: { $lt: cutoffDate }
      });
      return result.deletedCount;
    } catch (error) {
      throw error;
    }
  }

  // Get timed out counters
  async getTimedOutCounters(): Promise<IAggregationCounter[]> {
    try {
      const now = new Date();
      return await AggregationCounter.find({
        status: 'waiting',
        timeoutAt: { $lt: now }
      });
    } catch (error) {
      throw error;
    }
  }
}