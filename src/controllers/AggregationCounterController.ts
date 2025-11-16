import { Request, Response } from 'express';
import { AggregationCounterService } from '../services/AggregationCounterService';
import { 
  AggregationCounterDtoValidator,
  CreateAggregationCounterDto,
  IncrementCounterDto 
} from '../dto/AggregationCounterDto';
import { Dto as WorkerRegistryDto, DtoValidator as WorkerRegistryDtoValidator } from '../dto/WorkerRegistryDto';

export class AggregationCounterController {
  private aggregationCounterService = new AggregationCounterService();
  private dtoValidator = new AggregationCounterDtoValidator();
  private workerRegistryDtoValidator = new WorkerRegistryDtoValidator();

  // POST /aggregation-counters - Tạo counter mới
  create = async (req: Request, res: Response) => {
    try {
      const dto: CreateAggregationCounterDto = req.body;
      
      if (!this.dtoValidator.validateCreate(dto)) {
        return res.status(400).json({ error: 'Invalid CreateAggregationCounterDto' });
      }

      const counter = await this.aggregationCounterService.createCounter(dto);
      
      return res.status(201).json({
        message: 'Aggregation counter created successfully',
        counter
      });
    } catch (error) {
      if (error instanceof Error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };

  // POST /aggregation-counters/increment - Increment counter
  increment = async (req: Request, res: Response) => {
    try {
      // Validate worker registry
      const workerRegistry: WorkerRegistryDto = req.body.workerRegistry;
      if (!this.workerRegistryDtoValidator.validate(workerRegistry)) {
        return res.status(400).json({ error: 'Invalid WorkerRegistry DTO' });
      }

      // Validate increment data
      const incrementDto: IncrementCounterDto = req.body.incrementData;
      if (!this.dtoValidator.validateIncrement(incrementDto)) {
        return res.status(400).json({ error: 'Invalid IncrementCounterDto' });
      }

      const result = await this.aggregationCounterService.incrementCounter(
        workerRegistry,
        incrementDto
      );

      if (!result.counter) {
        return res.status(404).json({ 
          error: 'Counter not found or not in waiting state',
          aggregationKey: incrementDto.aggregationKey
        });
      }

      return res.status(200).json({
        message: result.isComplete ? 'Counter completed successfully' : 'Counter incremented successfully',
        counter: result.counter,
        isComplete: result.isComplete,
        messageCreated: result.messageCreated || false,
        workerId: workerRegistry.workerId
      });
    } catch (error) {
      if (error instanceof Error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };

  // GET /aggregation-counters/:key - Lấy counter theo key
  getByKey = async (req: Request, res: Response) => {
    try {
      const { key } = req.params;
      
      if (!key) {
        return res.status(400).json({ error: 'Aggregation key is required' });
      }

      const counter = await this.aggregationCounterService.getCounterByKey(key);
      
      if (!counter) {
        return res.status(404).json({ error: 'Counter not found' });
      }

      return res.status(200).json({ counter });
    } catch (error) {
      if (error instanceof Error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };

  // GET /aggregation-counters/request/:requestId - Lấy counters theo requestId
  getByRequestId = async (req: Request, res: Response) => {
    try {
      const { requestId } = req.params;
      
      if (!requestId) {
        return res.status(400).json({ error: 'Request ID is required' });
      }

      const counters = await this.aggregationCounterService.getCountersByRequestId(requestId);
      
      return res.status(200).json({ 
        counters,
        count: counters.length,
        requestId
      });
    } catch (error) {
      if (error instanceof Error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };

  // POST /aggregation-counters/handle-timeouts - Xử lý timeout counters (admin endpoint)
  handleTimeouts = async (req: Request, res: Response) => {
    try {
      const processedCount = await this.aggregationCounterService.handleTimeoutCounters();
      
      return res.status(200).json({
        message: `Processed ${processedCount} timed out counters`,
        processedCount
      });
    } catch (error) {
      if (error instanceof Error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(500).json({ error: 'Internal Server Error' });
    }
  };
}