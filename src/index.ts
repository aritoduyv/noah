import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import {router as defaultRoute} from './routes/defaultRoute';
import {router as workerRegistryRoute} from './routes/workerRegistryRoute';
import {router as messageQueueRoute} from './routes/messageQueueRoute';
import aggregationCounterRoute from './routes/aggregationCounterRoute';
import { ScheduledJobService } from './services/ScheduledJobService';

dotenv.config();

const app = express();
app.use(bodyParser.urlencoded({ limit: '100mb', extended: true }));
app.use(bodyParser.json({ limit: '100mb' }));
app.use(cors()); // Enable CORS for all routes

// MongoDB connection
const NOAH_MONGODB_URI = process.env.NOAH_MONGODB_URI||"";

if(!NOAH_MONGODB_URI) {
  process.exit(1);
}

mongoose.connect(NOAH_MONGODB_URI)
  .then(() => {
    // Khởi động scheduled jobs sau khi kết nối DB thành công
    const scheduledJobService = new ScheduledJobService();
    scheduledJobService.start();

    // Graceful shutdown
    process.on('SIGTERM', () => {
      scheduledJobService.stop();
      mongoose.connection.close();
      process.exit(0);
    });

    process.on('SIGINT', () => {
      scheduledJobService.stop();
      mongoose.connection.close();
      process.exit(0);
    });
  })
  .catch((error) => {
    process.exit(1);
  });

// Register routes
app.use('/', defaultRoute);
app.use('/workers', workerRegistryRoute);
app.use('/messages', messageQueueRoute);
app.use('/aggregation-counters', aggregationCounterRoute);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
});