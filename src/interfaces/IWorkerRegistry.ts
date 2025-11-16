export interface IWorkerRegistry {
  workerId: string;
  role: string;
  platform: "excutable" | "nodejs_container" | "serverless" | "nodejs_paas";
  lastSeen: Date;
  createdAt: Date;
  updatedAt: Date;
  typeConfig: { messageType: string, min: number, max: number, priority: number }[];
  coder: string;
}