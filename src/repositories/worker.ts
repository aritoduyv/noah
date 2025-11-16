import { WorkerRegistry, IWorkerRegistry, ITypeConfig } from '../model/workerRegistry';
import { Dto as WorkerRegistryDto } from '../dto/WorkerRegistryDto';

export class WorkerRepository {
    async create(workerData: Partial<IWorkerRegistry>): Promise<IWorkerRegistry> {
        const worker = new WorkerRegistry(workerData);
        return await worker.save();
    }

    async findByWorkerId(workerId: string): Promise<IWorkerRegistry | null> {
        return await WorkerRegistry.findOne({ workerId });
    }

    async findAll(): Promise<IWorkerRegistry[]> {
        return await WorkerRegistry.find();
    }

    async findOnlineWorkers(timeoutMinutes: number = 5): Promise<IWorkerRegistry[]> {
        const cutoffTime = new Date(Date.now() - timeoutMinutes * 60 * 1000);
        return await WorkerRegistry.find({ 
            lastSeen: { $gte: cutoffTime } 
        });
    }

    async findOfflineWorkers(cutoffTime: Date): Promise<IWorkerRegistry[]> {
        return await WorkerRegistry.find({ 
            lastSeen: { $lt: cutoffTime } 
        });
    }

    async findByMessageType(messageType: string): Promise<IWorkerRegistry[]> {
        return await WorkerRegistry.find({
            'typeConfig.messageType': messageType
        });
    }

    async findByRole(role: string): Promise<IWorkerRegistry[]> {
        return await WorkerRegistry.find({ role });
    }

    async findByPlatform(platform: string): Promise<IWorkerRegistry[]> {
        return await WorkerRegistry.find({ platform });
    }

    async updateLastSeen(workerId: string): Promise<IWorkerRegistry | null> {
        return await WorkerRegistry.findOneAndUpdate(
            { workerId },
            { lastSeen: new Date() },
            { new: true }
        );
    }

    async updateTypeConfig(workerId: string, typeConfig: ITypeConfig[]): Promise<IWorkerRegistry | null> {
        return await WorkerRegistry.findOneAndUpdate(
            { workerId },
            { typeConfig },
            { new: true }
        );
    }

    async registerOrUpdate(dto: WorkerRegistryDto): Promise<IWorkerRegistry> {
        const existingWorker = await this.findByWorkerId(dto.workerId);
        
        // Filter out services with priority=0 (test/disabled services)
        // Only register services with priority >= 1
        const activeTypeConfig = dto.typeConfig.filter(config => config.priority > 0);
        
        
        if (dto.typeConfig.length !== activeTypeConfig.length) {
            const ignoredServices = dto.typeConfig
                .filter(config => config.priority === 0)
                .map(config => config.messageType)
                .join(', ');
        }
        
        if (existingWorker) {
            return await WorkerRegistry.findOneAndUpdate(
                { workerId: dto.workerId },
                {
                    role: dto.role,
                    platform: dto.platform,
                    typeConfig: activeTypeConfig,
                    coder: dto.coder,
                    lastSeen: new Date()
                },
                { new: true }
            ) as IWorkerRegistry;
        } else {
            return await this.create({
                workerId: dto.workerId,
                role: dto.role,
                platform: dto.platform,
                typeConfig: activeTypeConfig,
                coder: dto.coder
            });
        }
    }

    async delete(workerId: string): Promise<boolean> {
        const result = await WorkerRegistry.deleteOne({ workerId });
        return result.deletedCount > 0;
    }

    async deleteOfflineWorkers(timeoutMinutes: number = 30): Promise<number> {
        const cutoffTime = new Date(Date.now() - timeoutMinutes * 60 * 1000);
        const result = await WorkerRegistry.deleteMany({
            lastSeen: { $lt: cutoffTime }
        });
        return result.deletedCount;
    }

    async getWorkerStats(): Promise<{
        total: number;
        online: number;
        offline: number;
        byPlatform: { [key: string]: number };
        byRole: { [key: string]: number };
    }> {
        const [total, online, platformStats, roleStats] = await Promise.all([
            WorkerRegistry.countDocuments(),
            this.findOnlineWorkers().then(workers => workers.length),
            WorkerRegistry.aggregate([
                { $group: { _id: '$platform', count: { $sum: 1 } } }
            ]),
            WorkerRegistry.aggregate([
                { $group: { _id: '$role', count: { $sum: 1 } } }
            ])
        ]);

        const byPlatform: { [key: string]: number } = {};
        platformStats.forEach(stat => {
            byPlatform[stat._id] = stat.count;
        });

        const byRole: { [key: string]: number } = {};
        roleStats.forEach(stat => {
            byRole[stat._id] = stat.count;
        });

        return {
            total,
            online,
            offline: total - online,
            byPlatform,
            byRole
        };
    }

    // Helper methods
    isWorkerOnline(worker: IWorkerRegistry, timeoutMinutes: number = 5): boolean {
        const now = new Date();
        const diffInMinutes = (now.getTime() - worker.lastSeen.getTime()) / (1000 * 60);
        return diffInMinutes <= timeoutMinutes;
    }

    canWorkerHandleMessageType(worker: IWorkerRegistry, messageType: string): boolean {
        return worker.typeConfig.some(config => config.messageType === messageType);
    }

    getWorkerMessageTypeConfig(worker: IWorkerRegistry, messageType: string): ITypeConfig | undefined {
        return worker.typeConfig.find(config => config.messageType === messageType);
    }

    getWorkerHighestPriorityMessageType(worker: IWorkerRegistry): ITypeConfig | undefined {
        if (worker.typeConfig.length === 0) return undefined;
        return worker.typeConfig.reduce((highest, current) => 
            current.priority > highest.priority ? current : highest
        );
    }
}