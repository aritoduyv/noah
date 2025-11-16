import mongoose, { Schema, Document } from 'mongoose';

export interface ITypeConfig {
    messageType: string;
    min: number;
    max: number;
    priority: number;
}

export interface IWorkerRegistry extends Document {
    workerId: string;
    role: string;
    platform: "excutable" | "nodejs_container" | "serverless" | "nodejs_paas";
    lastSeen: Date;
    createdAt: Date;
    updatedAt: Date;
    typeConfig: ITypeConfig[];
    coder: string;
}

const TypeConfigSchema = new Schema<ITypeConfig>({
    messageType: {
        type: String,
        required: true
    },
    min: {
        type: Number,
        required: true,
        min: 0
    },
    max: {
        type: Number,
        required: true,
        min: 1
    },
    priority: {
        type: Number,
        required: true,
        min: 0, 
    }
});

const WorkerRegistrySchema = new Schema<IWorkerRegistry>({
    workerId: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    role: {
        type: String,
        required: true
    },
    platform: {
        type: String,
        required: true,
        enum: ["excutable", "nodejs_container", "serverless", "nodejs_paas"]
    },
    lastSeen: {
        type: Date,
        default: Date.now,
        index: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    },
    updatedAt: {
        type: Date,
        default: Date.now
    },
    typeConfig: {
        type: [TypeConfigSchema],
        required: true,
        validate: {
            validator: function(v: ITypeConfig[]) {
                return v && v.length > 0;
            },
            message: 'typeConfig must contain at least one configuration'
        }
    },
    coder: {
        type: String,
        required: true
    }
}, {
    timestamps: true
});

WorkerRegistrySchema.pre('save', function(next) {
    this.updatedAt = new Date();
    next();
});

WorkerRegistrySchema.pre('findOneAndUpdate', function(next) {
    this.set({ updatedAt: new Date() });
    next();
});

export const WorkerRegistry = mongoose.model<IWorkerRegistry>('WorkerRegistry', WorkerRegistrySchema);
