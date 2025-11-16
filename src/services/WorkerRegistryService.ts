import { Dto as WorkerRegistryDto } from '../dto/WorkerRegistryDto';
import { WorkerRepository } from '../repositories/worker';

export class WorkerRegistryService {
    private workerRepository = new WorkerRepository();

    async registerWorker(workerRegistry: WorkerRegistryDto): Promise<void> {
        try {
            await this.workerRepository.registerOrUpdate(workerRegistry);
        } catch (error) {
            throw error;
        }
    }

    async updateHeartbeat(workerRegistry: WorkerRegistryDto): Promise<void> {
        try {
            const worker = await this.workerRepository.updateLastSeen(workerRegistry.workerId);
            if (!worker) {
                throw new Error(`Worker ${workerRegistry.workerId} not found`);
            }
            
        } catch (error) {
            throw error;
        }
    }

    async getWorkerStats() {
        return await this.workerRepository.getWorkerStats();
    }

    async getOnlineWorkers() {
        return await this.workerRepository.findOnlineWorkers();
    }

    async getWorkersByMessageType(messageType: string) {
        return await this.workerRepository.findByMessageType(messageType);
    }

    // Tìm workers offline (lastSeen quá X phút)
    async getOfflineWorkers(timeoutMinutes: number): Promise<string[]> {
        try {
            const cutoffTime = new Date(Date.now() - timeoutMinutes * 60 * 1000);
            const offlineWorkers = await this.workerRepository.findOfflineWorkers(cutoffTime);
            return offlineWorkers.map(worker => worker.workerId);
        } catch (error) {
            return [];
        }
    }

    // Xóa workers offline (lastSeen quá X phút)
    async deleteOfflineWorkers(timeoutMinutes: number): Promise<number> {
        try {
            const deletedCount = await this.workerRepository.deleteOfflineWorkers(timeoutMinutes);
            if (deletedCount > 0) {
                
            }
            return deletedCount;
        } catch (error) {
            return 0;
        }
    }
}