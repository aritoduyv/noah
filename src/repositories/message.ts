import mongoose, { Types } from 'mongoose';
import { Message, MessageDocument } from '../model/message';
import { IMessage } from '../interfaces/IMessage';
import { IWorkerRegistry } from '../interfaces/IWorkerRegistry';

/**
 * MessageRepository - MongoDB Standalone Compatible Version
 * 
 * This repository has been optimized to work with MongoDB standalone instances
 * (single container deployments) without requiring replica set configuration.
 * 
 * Key changes from transaction-based version:
 * - Removed mongoose.startSession() and session.withTransaction()
 * - Uses atomic MongoDB operations for race condition handling
 * - Maintains data consistency through careful operation ordering
 * - Compatible with MongoDB in Docker containers without replica set setup
 */

export class MessageRepository {
  
  // Lấy messages có độ ưu tiên cao cho worker
  async getPrioritizedMessagesToRun(workerRegistryData: IWorkerRegistry): Promise<IMessage[]> {
    const workerId = workerRegistryData.workerId;
    if (!workerId) {
      return [];
    }

    try {
      const now = new Date();
      const typeConfigs = Array.isArray(workerRegistryData.typeConfig) ? workerRegistryData.typeConfig : [];
      if (!typeConfigs.length) return [];

      // 1) Đếm số messages available cho mỗi type
      const counts = await Promise.all(typeConfigs.map(async (cfg: any) => {
        const count = await Message.countDocuments({
          status: 'pending',
          availableAt: { $lte: now },
          messageType: cfg.messageType,
          $or: [
            { expiredAt: { $gt: now } },
            { expiredAt: null }
          ]
        });
        return { cfg, count };
      }));

      // 2) Lọc ra những type đủ điều kiện và sắp xếp theo priority (số cao = ưu tiên cao)
      // 🚫 Priority = 0 means service is DISABLED (Noah will NOT return these messages)
      const eligible = counts
        .filter(c => {
          // Filter out services with priority = 0 (disabled)
          const priority = c.cfg?.priority ?? 0;
          if (priority === 0) return false;
          // Filter by min capacity
          return typeof c.cfg?.min === 'number' ? c.count >= c.cfg.min : false;
        })
        .sort((a, b) => {
          const pA = a.cfg.priority ?? 0;
          const pB = b.cfg.priority ?? 0;
          // Priority cao hơn lên trước (descending order)
          if (pB !== pA) return pB - pA;
          // Nếu cùng priority, ưu tiên type có nhiều messages hơn
          return b.count - a.count;
        });

      if (!eligible.length) return [];

      // 3) Thử claim batch theo thứ tự priority
      for (const e of eligible) {
        const { cfg } = e;
        const messageType = cfg.messageType;
        const min = cfg.min;
        const max = cfg.max;

        

        const claimed = await this.lockAndVerifyBatch(workerRegistryData, messageType, min, max);

        if (claimed && claimed.length > 0) {
          return claimed;
        }
      }

      return [];
    } catch (err) {
      return [];
    }
  }

  // Lock và verify batch messages với race condition handling (MongoDB standalone compatible)
  private async lockAndVerifyBatch(
    workerRegistryData: IWorkerRegistry, 
    messageType: string, 
    min: number, 
    max: number
  ): Promise<IMessage[]> {
    const workerId = workerRegistryData.workerId;
    if (!workerId) return [];

    try {
      const now = new Date();

      // 1) Tìm candidates trước để biết có bao nhiêu message available
      const candidates = await Message.find({
        status: 'pending',
        availableAt: { $lte: now },
        messageType,
        $or: [
          { expiredAt: { $gt: now } },
          { expiredAt: null }
        ]
      })
        .sort({ availableAt: 1 })
        .limit(max)
        .select('_id');

      if (!candidates.length) {
        return [];
      }

      const candidateIds = candidates.map(c => c._id);
      // 2) Atomic update để claim messages (chỉ những message vẫn pending mới được update)
      const updateResult = await Message.updateMany(
        { 
          _id: { $in: candidateIds }, 
          status: 'pending' // Double-check status trong atomic operation
        },
        {
          $set: {
            status: 'reserved',
            updatedAt: now,
            reservedBy: workerId,
            reservedAt: now
          }
        }
      );

      const modified = updateResult.modifiedCount || 0;
      if (modified === 0) return [];

      // 3) Đọc lại documents thực sự được reserve bởi worker này
      const claimedDocs = await Message.find({
        _id: { $in: candidateIds },
        reservedBy: workerId,
        status: 'reserved'
      }).sort({ availableAt: 1 });
      // 4) Nếu số lượng claimed < min thì revert
      if (claimedDocs.length > 0 && claimedDocs.length < min) {
        const claimedIds = claimedDocs.map(d => d._id);
        await Message.updateMany(
          { _id: { $in: claimedIds }, reservedBy: workerId },
          { 
            $set: { status: 'pending', updatedAt: new Date() }, 
            $unset: { reservedBy: "", reservedAt: "" } 
          }
        );
        
        return [];
      }

      return claimedDocs.map(doc => doc.toObject()) as IMessage[];
    } catch (err) {
      return [];
    }
  }

  // Tạo message mới
  async createMessage(messageData: Omit<IMessage, '_id' | 'createdAt' | 'updatedAt'>): Promise<IMessage> {
    const now = new Date();
    const data = { 
      ...messageData, 
      status: messageData.status || 'pending',
      availableAt: messageData.availableAt || now,
      createdAt: now, 
      updatedAt: now 
    };

    const newMessage = new Message(data);
    const saved = await newMessage.save();
    return saved.toObject() as IMessage;
  }

  // Tạo nhiều messages cùng lúc
  async createMessages(messagesData: Omit<IMessage, '_id' | 'createdAt' | 'updatedAt'>[]): Promise<IMessage[]> {
    const now = new Date();
    const data = messagesData.map(msg => ({
      ...msg,
      status: msg.status || 'pending',
      availableAt: msg.availableAt || now,
      createdAt: now,
      updatedAt: now
    }));

    const newMessages = await Message.insertMany(data);
    return newMessages.map(msg => msg.toObject()) as IMessage[];
  }

  // Đánh dấu message đang processing
  async markMessageProcessing(workerId: string, messageId: Types.ObjectId): Promise<void> {
    const result = await Message.findOneAndUpdate(
      { _id: messageId, status: 'reserved', reservedBy: workerId },
      { $set: { status: 'processing', processingAt: new Date(), updatedAt: new Date() } },
      { new: true }
    );

    if (!result) {
      throw new Error(`Cannot mark processing: message ${messageId} not reserved by ${workerId}`);
    }
  }

  // Đánh dấu message hoàn thành
  async markMessageDone(workerId: string, messageId: Types.ObjectId): Promise<void> {
    const result = await Message.findOneAndUpdate(
      { _id: messageId, reservedBy: workerId },
      {
        $set: { status: 'done', doneAt: new Date(), updatedAt: new Date() },
        $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
      },
      { new: true }
    );

    if (!result) {
      throw new Error(`Cannot mark done: message ${messageId} not reserved by ${workerId}`);
    }
  }

  // Đánh dấu message thất bại với retry logic (MongoDB standalone compatible)
  async markMessageFail(workerId: string, messageId: Types.ObjectId, errorMessage: string): Promise<void> {
    try {
      // ✅ SECURITY: Chỉ cho phép worker fail message mà nó đang reserve
      const message = await Message.findOne({ _id: messageId, reservedBy: workerId });
      
      if (!message) {
        throw new Error(`Cannot mark fail: message ${messageId} not reserved by worker ${workerId}`);
      }

      const retryVal = message.retry || 0;
      const maxRetry = message.maxRetry || 3;
      const newRetry = retryVal + 1;

      const baseMs = 1000; // 1s
      const retryDelayMs = Math.min(60 * 60 * 1000, baseMs * Math.pow(2, Math.max(0, newRetry - 1)));
      const nextAvailableAt = new Date(Date.now() + retryDelayMs);

      if (newRetry >= maxRetry) {
        // Permanent failure - Double check reservedBy trong update
        const updateResult = await Message.updateOne(
          { _id: messageId, reservedBy: workerId }, // ✅ Double check reservedBy
          {
            $set: {
              status: 'failed',
              retry: newRetry,
              availableAt: nextAvailableAt,
              lastErrorMessage: errorMessage,
              failedAt: new Date(),
              updatedAt: new Date()
            },
            $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
          }
        );
        
        if (updateResult.modifiedCount === 0) {
          throw new Error(`Cannot fail message ${messageId}: not reserved by worker ${workerId} anymore`);
        }
      } else {
        // Retry - Double check reservedBy trong update
        const updateResult = await Message.updateOne(
          { _id: messageId, reservedBy: workerId }, // ✅ Double check reservedBy
          {
            $set: {
              status: 'pending',
              retry: newRetry,
              availableAt: nextAvailableAt,
              lastErrorMessage: errorMessage,
              updatedAt: new Date()
            },
            $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
          }
        );
        
        if (updateResult.modifiedCount === 0) {
          throw new Error(`Cannot retry message ${messageId}: not reserved by worker ${workerId} anymore`);
        }
        
        
      }
    } catch (error) {
      throw error;
    }
  }

  // Đánh dấu message về trạng thái pending
  async markMessagePending(workerId: string, messageId: Types.ObjectId, force: boolean = false): Promise<void> {
    const filter = force ? { _id: messageId } : { _id: messageId, reservedBy: workerId };
    const result = await Message.findOneAndUpdate(
      filter,
      { 
        $set: { status: 'pending', updatedAt: new Date() }, 
        $unset: { reservedBy: "", reservedAt: "", processingAt: "" } 
      },
      { new: true }
    );

    if (!result && !force) {
      throw new Error(`Cannot mark pending: message ${messageId} not reserved by ${workerId}`);
    }
  }

  // Cancel message
  async cancelMessage(messageId: Types.ObjectId): Promise<void> {
    await Message.findByIdAndUpdate(
      messageId,
      {
        $set: { status: 'cancel', updatedAt: new Date() },
        $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
      }
    );
  }

  // Lấy thống kê messages
  async getMessageStats(): Promise<any> {
    const stats = await Message.aggregate([
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 }
        }
      }
    ]);

    const result: any = {};
    stats.forEach(stat => {
      result[stat._id] = stat.count;
    });

    return result;
  }

  // Cleanup messages từ workers offline với retry logic (MongoDB standalone compatible)
  async cleanupMessagesFromOfflineWorkers(offlineWorkerIds: string[]): Promise<number> {
    if (!offlineWorkerIds.length) return 0;

    
    
    let totalCleaned = 0;
    
    try {
      // Tìm tất cả messages đang bị reserved/processing bởi offline workers
      const messagesFromOfflineWorkers = await Message.find({
        reservedBy: { $in: offlineWorkerIds },
        status: { $in: ['reserved', 'processing'] }
      });
      // Xử lý từng message với retry logic giống như markMessageFail
      for (const message of messagesFromOfflineWorkers) {
        try {
          const retryVal = message.retry || 0;
          const maxRetry = message.maxRetry || 3;
          const newRetry = retryVal + 1;

          const baseMs = 1000; // 1s
          const retryDelayMs = Math.min(60 * 60 * 1000, baseMs * Math.pow(2, Math.max(0, newRetry - 1)));
          const nextAvailableAt = new Date(Date.now() + retryDelayMs);

          if (newRetry >= maxRetry) {
            // Permanent failure
            await Message.updateOne(
              { _id: message._id },
              {
                $set: {
                  status: 'failed',
                  retry: newRetry,
                  availableAt: nextAvailableAt,
                  lastErrorMessage: `Worker ${message.reservedBy} went offline`,
                  failedAt: new Date(),
                  updatedAt: new Date()
                },
                $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
              }
            );
            
          } else {
            // Retry
            await Message.updateOne(
              { _id: message._id },
              {
                $set: {
                  status: 'pending',
                  retry: newRetry,
                  availableAt: nextAvailableAt,
                  lastErrorMessage: `Worker ${message.reservedBy} went offline`,
                  updatedAt: new Date()
                },
                $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
              }
            );
            
          }
          totalCleaned++;
        } catch (error) {
          // Tiếp tục với message khác nếu có lỗi
        }
      }
    } catch (error) {
      throw error;
    }

    if (totalCleaned > 0) {
    }

    return totalCleaned;
  }

  // Cleanup messages đã hết hạn (expiredAt)
  async cleanupExpiredMessages(): Promise<number> {
    const now = new Date();
    const result = await Message.updateMany(
      {
        expiredAt: { $lte: now },
        status: { $in: ['pending', 'reserved', 'processing'] } // Chỉ cleanup messages chưa hoàn thành
      },
      {
        $set: { 
          status: 'cancel', 
          updatedAt: now 
        },
        $unset: { reservedBy: "", reservedAt: "", processingAt: "" }
      }
    );

    const expiredCount = result.modifiedCount || 0;
    
    if (expiredCount > 0) {
    }

    return expiredCount;
  }

  // Lấy messages theo requestId
  async getMessagesByRequestId(requestId: string): Promise<IMessage[]> {
    try {
      const messages = await Message.find({ requestId: requestId })
        .sort({ createdAt: -1 }) // Sắp xếp theo thời gian tạo mới nhất
        .lean<IMessage[]>();
      return messages;
    } catch (error) {
      throw error;
    }
  }

  // Lấy message by ID
  async findById(messageId: Types.ObjectId): Promise<IMessage | null> {
    try {
      const message = await Message.findById(messageId).lean<IMessage>();
      return message || null;
    } catch (error) {
      throw error;
    }
  }
}