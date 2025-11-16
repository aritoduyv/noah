import { Router, Request, Response } from 'express';

const router = Router();

// Health check endpoint
router.get('/healthz', (req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Backward/forward compatible health endpoint
router.get('/health', (req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

export { router };
