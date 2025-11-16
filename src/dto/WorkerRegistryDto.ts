export interface Dto {
    workerId: string;
    role: string;
    platform: "excutable" | "nodejs_container" | "serverless" | "nodejs_paas";
    lastSeen: Date;
    createdAt: Date;
    updatedAt: Date;
    typeConfig: { messageType: string, min: number, max: number, priority: number }[],
    coder: string;
}

export class DtoValidator{
    validate(data: any): data is Dto {
        if(typeof data.workerId !== 'string') return false;
        if(typeof data.role !== 'string') return false;
        if(!["excutable", "nodejs_container", "serverless", "nodejs_paas"].includes(data.platform)) return false;
        if(isNaN(Date.parse(data.lastSeen))) return false;
        if(isNaN(Date.parse(data.createdAt))) return false;
        if(isNaN(Date.parse(data.updatedAt))) return false;
        if(!Array.isArray(data.typeConfig)) return false;
        if(data.typeConfig?.length==0) return false;
        for(const typeConfig of data.typeConfig){
            if(typeof typeConfig.messageType !== 'string') return false;
            if(typeof typeConfig.min !== 'number') return false;
            if(typeof typeConfig.max !== 'number') return false;
            if(typeof typeConfig.priority !== 'number') return false;
        }
        return true;
    }
}