type StorageType = "mongo" | "r2" | "dropbox" | "s3" | "redis" | "api" | "other" | "none";
type MessageUpdateTrigger = 'done' | 'failed' | 'processing' | 'cancel';

interface IPayloadReference {
  storageType: StorageType;
  uri?: string;           // e.g., connection string, endpoint, API URL
  apiToken?: string;     // e.g., access token, password để truy cập storage dropbox, r2, API auth
  accessKeyS3?: string;  // e.g., access key để truy cập S3
  secretKeyS3?: string;  // e.g., secret key để truy cập S3
  collectionName?: string;    // MongoDB collection
  documentId?: string;    // MongoDB document ID
  bucket?: string;        // S3/R2 bucket
  key?: string;           // S3/R2 object key
  filePath?: string;    // filepath trên dropbox
  apiHeaders?: Record<string, string>;  // Custom headers cho API requests
  apiBody?: any;         // Request body cho API requests
  data?: any;
}

interface AggregationCounterRef {
  aggregationKey: string;        // Key của counter (requestId:stepId)
  taskType: string;             // Loại task này đại diện (để ghi vào results)
  updateOnStatus?: MessageUpdateTrigger[]; // Khi nào thì update counter (default: ['done'])
  resultMapping?: string;       // JSONPath để extract result từ message result
}

export interface Dto { 
  messageId?: string; // _id của message record trong MongoDB
  messageType: string;
  payloadReference: IPayloadReference;
  status: 'pending' | 'reserved' | 'processing' | 'done' | 'failed' | 'cancel'; 
  requestId: string;
  retry: number;
  maxRetry: number;
  retryPolicy: 'none' | 'linear' | 'exponential';
  timeoutMs: number;
  createdAt?: Date;
  updatedAt?: Date;
  errorMessage?: string | null;
  availableAt?: Date;
  expiredAt?: Date | null;
  reservedBy?: string | null;
  reservedAt?: Date | null;
  // 🆕 AGGREGATION COUNTER TRACKING
  aggregationCounters?: AggregationCounterRef[]; // Danh sách counters cần cập nhật khi message complete
}

export class DtoValidator{
   validate(data: any): data is Dto {
        if(typeof data.messageType !== 'string') return false;
        if(typeof data.payloadReference !== 'object') return false;
        if(!['pending', 'reserved', 'processing', 'done', 'failed', 'cancel'].includes(data.status)) return false;
        if(typeof data.requestId !== 'string') return false;
        if(typeof data.retry !== 'number') return false;
        if(typeof data.maxRetry !== 'number') return false;
        if(!['none', 'linear', 'exponential'].includes(data.retryPolicy)) return false;
        if(typeof data.timeoutMs !== 'number' || data.timeoutMs <= 0) return false;
        
        // Optional fields validation
        if(data.createdAt !== undefined && isNaN(Date.parse(data.createdAt))) return false;
        if(data.updatedAt !== undefined && isNaN(Date.parse(data.updatedAt))) return false; 
        if(data.availableAt !== undefined && isNaN(Date.parse(data.availableAt))) return false;
        if(data.expiredAt !== undefined && data.expiredAt !== null && isNaN(Date.parse(data.expiredAt))) return false; 
        
        return true;
   }
}