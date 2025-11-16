import { MessageQueueService } from './MessageQueueService';
import { WorkerRegistryService } from './WorkerRegistryService';
import { AggregationCounterService } from './AggregationCounterService';

export class ScheduledJobService {
    private messageQueueService = new MessageQueueService();
    private workerRegistryService = new WorkerRegistryService();
    private aggregationCounterService = new AggregationCounterService();
    private cleanupInterval: NodeJS.Timeout | null = null;

    // Bắt đầu scheduled jobs
    start() {
        // Cleanup messages từ offline workers mỗi 5 phút
        // ⚠️ VÔ HIỆU HÓA timeout counters handling - không tự động tạo target message với partial results
        this.cleanupInterval = setInterval(async () => {
            try {
                await this.runOfflineWorkersCleanup();
                // await this.runTimeoutCountersHandling(); // 🔴 DISABLED - không tự động xử lý timeout counters
            } catch (error) {
            }
        }, 5 * 60 * 1000); // 5 minutes
    }

    // Dừng scheduled jobs
    stop() {
        if (this.cleanupInterval) {
            clearInterval(this.cleanupInterval);
            this.cleanupInterval = null;
        }
    }

    // Chạy cleanup messages từ workers offline và expired messages
    private async runOfflineWorkersCleanup() {
        // Lấy worker timeout từ environment variable hoặc default 30 phút
        const workerTimeoutMinutes = parseInt(process.env.WORKER_OFFLINE_TIMEOUT_MINUTES || '30');
        try {
            // 1. Cleanup messages từ offline workers
            const offlineWorkerIds = await this.workerRegistryService.getOfflineWorkers(workerTimeoutMinutes);
            
            let offlineWorkerCleanedCount = 0;
            let deletedWorkersCount = 0;
            
            if (offlineWorkerIds.length > 0) {
                
                
                // Cleanup messages từ offline workers
                offlineWorkerCleanedCount = await this.messageQueueService.cleanupMessagesFromOfflineWorkers(offlineWorkerIds);
                
                // Xóa offline worker registry records
                deletedWorkersCount = await this.workerRegistryService.deleteOfflineWorkers(workerTimeoutMinutes);
            } else {
            }

            // 2. Cleanup expired messages
            const expiredMessagesCleanedCount = await this.messageQueueService.cleanupExpiredMessages();
            
            // Log kết quả
            const totalMessagesCleaned = offlineWorkerCleanedCount + expiredMessagesCleanedCount;
            if (totalMessagesCleaned > 0 || deletedWorkersCount > 0) {
            } else {
            }
        } catch (error) {
        }
    }

    // Xử lý timeout counters
    private async runTimeoutCountersHandling() {
        try {
            const processedCount = await this.aggregationCounterService.handleTimeoutCounters();
            
            if (processedCount > 0) {
            } else {
            }
        } catch (error) {
        }
    }
}