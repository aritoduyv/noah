import { Types } from 'mongoose';
import { IMessage, AggregationCounterRef, MessageUpdateTrigger } from '../interfaces/IMessage';
import { AggregationCounterService } from './AggregationCounterService';
import { Dto as WorkerRegistryDto } from '../dto/WorkerRegistryDto';

/**
 * Helper service để xử lý automatic aggregation counter updates khi message status thay đổi
 */
export class MessageAggregationService {
    private aggregationCounterService = new AggregationCounterService();

    /**
     * Process aggregation counter updates khi message status thay đổi
     */
    async processAggregationCounterUpdates(
        message: IMessage,
        newStatus: MessageUpdateTrigger,
        workerRegistry: WorkerRegistryDto,
        result?: any
    ): Promise<void> {
        if (!message.aggregationCounters || message.aggregationCounters.length === 0) {
            return; // Không có counters để update
        }
        // Filter counters cần update based on status
        const countersToUpdate = message.aggregationCounters.filter(counter => {
            const triggers = counter.updateOnStatus || ['done'];
            return triggers.includes(newStatus);
        });

        if (countersToUpdate.length === 0) {
            return;
        }

        // Process each counter
        for (const counterRef of countersToUpdate) {
            try {
                await this.updateAggregationCounter(message, counterRef, newStatus, workerRegistry, result);
            } catch (error) {
                // Log error nhưng không throw để không block message processing
            }
        }
    }

    /**
     * Update một aggregation counter cụ thể
     */
    private async updateAggregationCounter(
        message: IMessage,
        counterRef: AggregationCounterRef,
        status: MessageUpdateTrigger,
        workerRegistry: WorkerRegistryDto,
        result?: any
    ): Promise<void> {
        // Extract result từ message hoặc result parameter
        let taskResult = result;
        
        if (counterRef.resultMapping && result) {
            // Nếu có resultMapping, extract data theo JSONPath hoặc simple path
            taskResult = this.extractResultByPath(result, counterRef.resultMapping);
        }

        // Prepare increment data
        const incrementData = {
            aggregationKey: counterRef.aggregationKey,
            taskType: counterRef.taskType,
            result: taskResult || { status, timestamp: new Date() },
            workerId: message.reservedBy || 'unknown',
            messageId: message._id?.toString() || 'unknown'
        };

        // Call aggregation counter service để increment
        const incrementResult = await this.aggregationCounterService.incrementCounter(
            workerRegistry,
            incrementData
        );

        if (incrementResult.isComplete) {
        } else {
            const counter = incrementResult.counter;
            if (counter) {
            }
        }
    }

    /**
     * Extract result theo path (simple implementation)
     * Có thể mở rộng để support JSONPath library trong tương lai
     */
    private extractResultByPath(data: any, path: string): any {
        try {
            // Simple dot notation path support
            return path.split('.').reduce((obj, key) => obj?.[key], data);
        } catch (error) {
            return data; // Fallback to original data
        }
    }

    /**
     * Helper method để tạo AggregationCounterRef cho một message
     */
    static createCounterRef(params: {
        requestId: string;
        stepId: string;
        taskType: string;
        updateOnStatus?: MessageUpdateTrigger[];
        resultMapping?: string;
    }): AggregationCounterRef {
        return {
            aggregationKey: `${params.requestId}:${params.stepId}`,
            taskType: params.taskType,
            updateOnStatus: params.updateOnStatus || ['done'],
            ...(params.resultMapping && { resultMapping: params.resultMapping })
        };
    }

    /**
     * Utility method để add aggregation counter reference vào message
     */
    static addCounterToMessage(
        message: Partial<IMessage>,
        counterRef: AggregationCounterRef
    ): void {
        if (!message.aggregationCounters) {
            message.aggregationCounters = [];
        }
        message.aggregationCounters.push(counterRef);
    }
}