import { Router } from 'express';
import { AggregationCounterController } from '../controllers/AggregationCounterController';

const router = Router();
const aggregationCounterController = new AggregationCounterController();

// Tạo aggregation counter mới
router.post('/', aggregationCounterController.create);

// Increment counter
router.post('/increment', aggregationCounterController.increment);

// Lấy counter theo aggregation key
router.get('/:key', aggregationCounterController.getByKey);

// Lấy counters theo requestId
router.get('/request/:requestId', aggregationCounterController.getByRequestId);

// Xử lý timeout counters (admin endpoint)
router.post('/handle-timeouts', aggregationCounterController.handleTimeouts);

export default router;