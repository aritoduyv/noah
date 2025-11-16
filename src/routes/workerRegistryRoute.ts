import { Router } from 'express';
import { WorkerRegistryController } from '../controllers/WorkerRegistryController';

const router = Router();
const workerRegistryController = new WorkerRegistryController();

// Đăng ký một worker mới
router.post('/register', workerRegistryController.register);

// Cập nhật nhịp tim của worker
router.post('/heartbeat', workerRegistryController.heartbeat); 

export { router };
