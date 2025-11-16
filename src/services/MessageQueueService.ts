import { Types } from 'mongoose';
import { Dto as WorkerRegistryDto } from '../dto/WorkerRegistryDto';
import { Dto as MessageDto } from '../dto/MessageDto';
import { MessageRepository } from '../repositories/message';
import { IMessage } from '../interfaces/IMessage';
import { IWorkerRegistry } from '../interfaces/IWorkerRegistry';
import { MessageAggregationService } from './MessageAggregationService';

export class MessageQueueService {
    private messageRepository = new MessageRepository();
    private messageAggregationService = new MessageAggregationService();

    // Chuyển đổi WorkerRegistryDto thành IWorkerRegistry
    private mapWorkerRegistryDto(dto: WorkerRegistryDto): IWorkerRegistry {
        return {
            workerId: dto.workerId,
            role: dto.role,
            platform: dto.platform,
            lastSeen: new Date(dto.lastSeen),
            createdAt: new Date(dto.createdAt),
            updatedAt: new Date(dto.updatedAt),
            typeConfig: dto.typeConfig,
            coder: dto.coder
        };
    }

    // Chuyển đổi MessageDto thành IMessage
    private mapMessageDto(dto: MessageDto): Omit<IMessage, '_id' | 'createdAt' | 'updatedAt'> {
        const message: Omit<IMessage, '_id' | 'createdAt' | 'updatedAt'> = {
            messageType: dto.messageType,
            payloadReference: dto.payloadReference,
            status: dto.status,
            parentId: null,
            requestId: dto.requestId,
            retry: dto.retry,
            maxRetry: dto.maxRetry,
            retryPolicy: dto.retryPolicy,
            timeoutMs: dto.timeoutMs,
            errorMessage: dto.errorMessage || null,
            availableAt: new Date(dto.availableAt || Date.now()),
            expiredAt: dto.expiredAt ? new Date(dto.expiredAt) : null,
            reservedBy: null,
            reservedAt: null,
            processingAt: null,
            doneAt: null,
            failedAt: null,
            lastErrorMessage: null
        };

        // Thêm aggregationCounters nếu có
        if (dto.aggregationCounters && dto.aggregationCounters.length > 0) {
            message.aggregationCounters = dto.aggregationCounters;
        }

        return message;
    }

    // Chuyển đổi IMessage thành MessageDto
    private mapIMessageToDto(message: IMessage): MessageDto {
        const dto: MessageDto = {
            messageType: message.messageType,
            payloadReference: message.payloadReference,
            status: message.status,
            requestId: message.requestId,
            retry: message.retry,
            maxRetry: message.maxRetry,
            retryPolicy: message.retryPolicy,
            timeoutMs: message.timeoutMs,
            createdAt: message.createdAt,
            updatedAt: message.updatedAt,
            errorMessage: message.errorMessage || null,
            availableAt: message.availableAt,
            expiredAt: message.expiredAt,
            reservedBy: message.reservedBy || null,
            reservedAt: message.reservedAt || null
        };

        // Chỉ thêm messageId nếu _id tồn tại
        if (message._id) {
            dto.messageId = message._id.toString();
        }

        // Chỉ thêm aggregationCounters nếu tồn tại
        if (message.aggregationCounters) {
            dto.aggregationCounters = message.aggregationCounters;
        }

        return dto;
    }

    // Fetch messages có độ ưu tiên cao cho worker
    async fetchMessages(workerRegistry: WorkerRegistryDto): Promise<MessageDto[]> {
        try {
            const workerData = this.mapWorkerRegistryDto(workerRegistry);
            const messages = await this.messageRepository.getPrioritizedMessagesToRun(workerData);
            
            return messages.map(msg => this.mapIMessageToDto(msg));
        } catch (error) {
            throw error;
        }
    }

    // Tạo messages mới
    async createMessages(workerRegistry: WorkerRegistryDto, messages: MessageDto[]): Promise<MessageDto[]> {
        try {
            const messageData = messages.map(msg => this.mapMessageDto(msg));
            const createdMessages = await this.messageRepository.createMessages(messageData);
            // Trả về messages với messageId được đính kèm
            return createdMessages.map(msg => this.mapIMessageToDto(msg));
        } catch (error) {
            throw error;
        }
    }

    // Tạo messages mới (không cần WorkerRegistry - cho seeding/external tools)
    async createMessagesDirectly(messages: MessageDto[]): Promise<MessageDto[]> {
        try {
            
            
            const messageData = messages.map(msg => this.mapMessageDto(msg));
            const createdMessages = await this.messageRepository.createMessages(messageData);
            // Trả về messages với messageId được đính kèm
            return createdMessages.map(msg => this.mapIMessageToDto(msg));
        } catch (error) {
            throw error;
        }
    }

    // Đánh dấu message đang processing
    async markMessageProcessing(workerRegistry: WorkerRegistryDto, messageId: string): Promise<void> {
        try {
            const objectId = new Types.ObjectId(messageId);
            await this.messageRepository.markMessageProcessing(workerRegistry.workerId, objectId);
        } catch (error) {
            throw error;
        }
    }

    // Đánh dấu message hoàn thành
    async markMessageDone(workerRegistry: WorkerRegistryDto, messageId: string, result?: any): Promise<void> {
        try {
            const objectId = new Types.ObjectId(messageId);
            
            // Lấy message trước khi update để có thông tin aggregationCounters
            const message = await this.messageRepository.findById(objectId);
            if (message) {
                // Process aggregation counter updates trước khi mark done
                await this.messageAggregationService.processAggregationCounterUpdates(
                    message, 
                    'done', 
                    workerRegistry,
                    result
                );
            }
            
            await this.messageRepository.markMessageDone(workerRegistry.workerId, objectId);
        } catch (error) {
            throw error;
        }
    }

    // Đánh dấu message thất bại
    async markMessageFail(workerRegistry: WorkerRegistryDto, messageId: string, errorMessage: string): Promise<void> {
        try {
            const objectId = new Types.ObjectId(messageId);
            
            // Lấy message trước khi update để check retry logic
            const message = await this.messageRepository.findById(objectId);
            
            // Update message status TRƯỚC
            await this.messageRepository.markMessageFail(workerRegistry.workerId, objectId, errorMessage);
            
            // SAU ĐÓ mới check và update aggregation counters
            if (message && message.aggregationCounters && message.aggregationCounters.length > 0) {
                const retryVal = message.retry || 0;
                const maxRetry = message.maxRetry || 3;
                const newRetry = retryVal + 1;
                
                // ✅ CHỈ update aggregation counter khi message THỰC SỰ failed (không retry nữa)
                if (newRetry >= maxRetry) {
                    // Reload message để có status mới nhất
                    const updatedMessage = await this.messageRepository.findById(objectId);
                    if (updatedMessage) {
                        await this.messageAggregationService.processAggregationCounterUpdates(
                            updatedMessage, 
                            'failed', 
                            workerRegistry,
                            { error: errorMessage, retry: newRetry }
                        );
                    }
                } else {
                    
                }
            }
        } catch (error) {
            throw error;
        }
    }

    // Đánh dấu message về trạng thái pending
    async markMessagePending(workerRegistry: WorkerRegistryDto, messageId: string, force: boolean = false): Promise<void> {
        try {
            const objectId = new Types.ObjectId(messageId);
            await this.messageRepository.markMessagePending(workerRegistry.workerId, objectId, force);
        } catch (error) {
            throw error;
        }
    }

    // Cancel message
    async cancelMessage(messageId: string): Promise<void> {
        try {
            const objectId = new Types.ObjectId(messageId);
            await this.messageRepository.cancelMessage(objectId);
        } catch (error) {
            throw error;
        }
    }

    // Lấy thống kê messages
    async getMessageStats(): Promise<any> {
        try {
            return await this.messageRepository.getMessageStats();
        } catch (error) {
            throw error;
        }
    }

    // Cleanup messages từ workers offline
    async cleanupMessagesFromOfflineWorkers(offlineWorkerIds: string[]): Promise<number> {
        try {
            return await this.messageRepository.cleanupMessagesFromOfflineWorkers(offlineWorkerIds);
        } catch (error) {
            throw error;
        }
    }

    // Cleanup messages đã hết hạn
    async cleanupExpiredMessages(): Promise<number> {
        try {
            return await this.messageRepository.cleanupExpiredMessages();
        } catch (error) {
            throw error;
        }
    }

    // Lấy messages theo requestId
    async getMessagesByRequestId(requestId: string): Promise<MessageDto[]> {
        try {
            const messages = await this.messageRepository.getMessagesByRequestId(requestId);
            return messages.map(msg => this.mapIMessageToDto(msg));
        } catch (error) {
            throw error;
        }
    }
}