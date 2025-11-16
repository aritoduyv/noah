import { Request, Response } from 'express';
import { Dto as WorkerRegistryDto, DtoValidator as WorkerRegistryDtoValidator } from '../dto/WorkerRegistryDto';
import { Dto as MessageDto, DtoValidator as MessageDtoValidator } from '../dto/MessageDto';
import { MessageQueueService } from '../services/MessageQueueService';


export class MessageQueueController {
    private workerRegistryDtoValidator = new WorkerRegistryDtoValidator();
    private messageDtoValidator = new MessageDtoValidator();
    private messageQueueService = new MessageQueueService();

    fetch = async (req: Request, res: Response) => {
        try {
            // Kiểm tra tính hợp lệ của DTO workerRegistry
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
            }

            // Lấy danh sách message từ service
            const messages = await this.messageQueueService.fetchMessages(dto);
            return res.status(200).json({
                messages,
                count: messages.length,
                workerId: dto.workerId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    create = async (req: Request, res: Response) => {
        try {
            // Chỉ kiểm tra messages array
            const messages: MessageDto[] = req.body.messages;
            if (!Array.isArray(messages) || messages.length === 0) {
                return res.status(400).json({ error: 'Messages array is required and must not be empty' });
            }

            for (const message of messages) {
                if (!this.messageDtoValidator.validate(message)) {
                    return res.status(400).json({ error: 'Invalid Message DTO' });
                }
            }

            // Tạo messages và nhận về messageIds
            const createdMessages = await this.messageQueueService.createMessagesDirectly(messages);
            return res.status(201).json({
                message: 'Messages created successfully',
                count: messages.length,
                messages: createdMessages // Trả về messages với messageId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };


    processing = async (req: Request, res: Response) => {
        try {
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
            }

            const { messageId } = req.body;
            if (!messageId || typeof messageId !== 'string') {
                return res.status(400).json({ error: 'messageId is required' });
            }

            await this.messageQueueService.markMessageProcessing(dto, messageId);
            return res.status(200).json({
                message: 'Message marked as processing',
                messageId,
                workerId: dto.workerId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    complete = async (req: Request, res: Response) => {
        try {
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
            }

            const { messageId, result } = req.body;
            if (!messageId || typeof messageId !== 'string') {
                return res.status(400).json({ error: 'messageId is required' });
            }

            // Pass result to service for aggregation counter processing
            await this.messageQueueService.markMessageDone(dto, messageId, result);
            return res.status(200).json({
                message: 'Message marked as completed',
                messageId,
                workerId: dto.workerId,
                aggregationProcessed: true
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    fail = async (req: Request, res: Response) => {
        try {
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
            }

            const { messageId, errorMessage } = req.body;
            if (!messageId || typeof messageId !== 'string') {
                return res.status(400).json({ error: 'messageId is required' });
            }
            if (!errorMessage || typeof errorMessage !== 'string') {
                return res.status(400).json({ error: 'errorMessage is required' });
            }

            await this.messageQueueService.markMessageFail(dto, messageId, errorMessage);
            return res.status(200).json({
                message: 'Message marked as failed',
                messageId,
                workerId: dto.workerId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    pending = async (req: Request, res: Response) => {
        try {
            const dto: WorkerRegistryDto = req.body.workerRegistry;
            if (!this.workerRegistryDtoValidator.validate(dto)) {
                return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
            }

            const { messageId, force } = req.body;
            if (!messageId || typeof messageId !== 'string') {
                return res.status(400).json({ error: 'messageId is required' });
            }

            await this.messageQueueService.markMessagePending(dto, messageId, force || false);
            return res.status(200).json({
                message: 'Message marked as pending',
                messageId,
                workerId: dto.workerId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    cancel = async (req: Request, res: Response) => {
        try {
            const { messageId } = req.body;
            if (!messageId || typeof messageId !== 'string') {
                return res.status(400).json({ error: 'messageId is required' });
            }

            await this.messageQueueService.cancelMessage(messageId);
            return res.status(200).json({
                message: 'Message canceled',
                messageId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    stats = async (req: Request, res: Response) => {
        try {
            const stats = await this.messageQueueService.getMessageStats();
            return res.status(200).json({ stats });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };

    // Lấy messages theo requestId
    getByRequestId = async (req: Request, res: Response) => {
        try {
            const { requestId } = req.params;

            if (!requestId) {
                return res.status(400).json({ error: 'requestId is required' });
            }

            const messages = await this.messageQueueService.getMessagesByRequestId(requestId);
            return res.status(200).json({
                messages,
                count: messages.length,
                requestId
            });

        } catch (error) {
            if (error instanceof Error) {
                return res.status(500).json({ error: error.message });
            }
            return res.status(500).json({ error: 'Internal Server Error' });
        }
    };
}