export type StorageType = "mongo" | "r2" | "dropbox" | "s3" | "redis" | "api" | "other" | "none";

export interface IPayloadReference {
  storageType: StorageType;
  uri?: string;           
  apiToken?: string;     
  accessKeyS3?: string;  
  secretKeyS3?: string;  
  collectionName?: string;    
  documentId?: string;    
  bucket?: string;        
  key?: string;           
  filePath?: string;
  apiHeaders?: Record<string, string>;
  apiBody?: any;
  data?: any;
}