import { Router } from 'express';
import { MessageQueueController } from '../controllers/MessageQueueController';

const router = Router();
const messageQueueController = new MessageQueueController();

// Lấy danh sách message trong queue để xử lý (prioritized)
router.get('/fetch', messageQueueController.fetch);
router.post('/fetch', messageQueueController.fetch);

// Tạo mới nhiều messages trong queue
router.post('/create', messageQueueController.create);
 
// Worker thông báo đang xử lý message
router.post('/processing', messageQueueController.processing); 

// Worker thông báo đã hoàn thành xử lý message
router.post('/complete', messageQueueController.complete);

// Worker thông báo lỗi khi xử lý message
router.post('/fail', messageQueueController.fail);

// Worker thông báo chuyển message về trạng thái pending
router.post('/pending', messageQueueController.pending);

// Cancel message (admin only - không cần worker registry)
router.post('/cancel', messageQueueController.cancel);

// Lấy thống kê messages
router.get('/stats', messageQueueController.stats);

// Lấy messages theo requestId
router.get('/request/:requestId', messageQueueController.getByRequestId);

// Note: Cleanup tự động chạy theo schedule, không cần manual endpoint

export { router };
