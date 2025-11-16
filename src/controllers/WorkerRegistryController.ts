import { Request, Response } from 'express';
import { Dto as WorkerRegistryDto, DtoValidator as WorkerRegistryDtoValidator } from '../dto/WorkerRegistryDto';
import { WorkerRegistryService } from '../services/WorkerRegistryService';
 

export class WorkerRegistryController {
    private workerRegistryDtoValidator = new WorkerRegistryDtoValidator();
    private workerRegistryService = new WorkerRegistryService();

    register = async (req: Request, res: Response) => {
        try {
            // Kiểm tra tính hợp lệ của DTO
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid DTO' });
            }

            // Đăng ký worker thông qua service
            await this.workerRegistryService.registerWorker(dto);
            return res.status(201).json({ message: 'Worker registered successfully' });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    heartbeat = async (req: Request, res: Response) => {
        try {
            // Kiểm tra tính hợp lệ của DTO
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid DTO' });
            }

            // Cập nhật heartbeat thông qua service
            await this.workerRegistryService.updateHeartbeat(dto);
            return res.status(200).json({ message: 'Heartbeat received' });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };
}