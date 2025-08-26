import { redis } from "./redis";
import { randomUUID } from "crypto";

export interface Job {
  id: string;
  data: any;
  status: "pending" | "processing" | "completed" | "failed";
  progress: number;
  result?: any;
  error?: string;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export class CustomQueue {
  private queueName: string;
  private processingInterval: NodeJS.Timeout | null = null;
  private isProcessing = false;

  constructor(queueName: string) {
    this.queueName = queueName;
  }

  // Add a job to the queue
  async add(data: any): Promise<Job> {
    const jobId = randomUUID();
    const job: Job = {
      id: jobId,
      data,
      status: "pending",
      progress: 0,
      createdAt: new Date(),
    };

    // Store job data in Redis
    await redis.set(`job:${jobId}`, JSON.stringify(job));

    // Add job ID to the pending queue
    await redis.lpush(`queue:${this.queueName}:pending`, jobId);

    console.log(`Job ${jobId} added to queue ${this.queueName}`);
    return job;
  }

  // Get a job by ID
  async getJob(jobId: string): Promise<Job | null> {
    const jobData = await redis.get(`job:${jobId}`);
    if (!jobData) return null;

    const job = typeof jobData === "string" ? JSON.parse(jobData) : jobData;
    return job;
  }

  // Update job status and progress
  async updateJob(jobId: string, updates: Partial<Job>): Promise<void> {
    const existingJob = await this.getJob(jobId);
    if (!existingJob) return;

    const updatedJob = { ...existingJob, ...updates };
    await redis.set(`job:${jobId}`, JSON.stringify(updatedJob));
  }

  // Process jobs (this replaces Bull's process function)
  process(
    processor: (job: Job, updateProgress: (progress: number) => Promise<void>) => Promise<any>
  ): void {
    if (this.isProcessing) return;

    this.isProcessing = true;
    console.log(`Starting job processor for queue: ${this.queueName}`);

    // Start processing jobs every 2 seconds
    this.processingInterval = setInterval(async () => {
      try {
        // Get next pending job
        const jobId = await redis.rpop(`queue:${this.queueName}:pending`);
        if (!jobId) return;

        const job = await this.getJob(jobId as string);
        if (!job) return;

        console.log(`Processing job: ${job.id}`);

        // Update job status to processing
        await this.updateJob(job.id, {
          status: "processing",
          startedAt: new Date(),
        });

        try {
          // Create a progress updater function
          const updateProgress = async (progress: number) => {
            await this.updateJob(job.id, { progress });
          };

          // Execute the processor with job and progress function
          const result = await processor(job, updateProgress);

          // Mark job as completed
          await this.updateJob(job.id, {
            status: "completed",
            progress: 100,
            result,
            completedAt: new Date(),
          });

          console.log(`Job ${job.id} completed successfully`);
        } catch (error) {
          console.error(`Job ${job.id} failed:`, error);

          // Mark job as failed
          await this.updateJob(job.id, {
            status: "failed",
            error: error instanceof Error ? error.message : String(error),
            completedAt: new Date(),
          });
        }
      } catch (error) {
        console.error("Error in job processor:", error);
      }
    }, 2000); // Process every 2 seconds
  }

  // Get job state (for API compatibility with Bull)
  async getState(jobId: string): Promise<string | null> {
    const job = await this.getJob(jobId);
    return job?.status || null;
  }

  // Stop processing
  stop(): void {
    if (this.processingInterval) {
      clearInterval(this.processingInterval);
      this.processingInterval = null;
    }
    this.isProcessing = false;
    console.log(`Stopped job processor for queue: ${this.queueName}`);
  }

  // Get pending jobs (limited by count)
  async getPendingJobs(limit: number = 10): Promise<Job[]> {
    const jobIds = await redis.lrange(`queue:${this.queueName}:pending`, 0, limit - 1);
    const jobs: Job[] = [];
    
    for (const jobId of jobIds) {
      const job = await this.getJob(jobId);
      if (job) {
        jobs.push(job);
      }
    }
    
    return jobs;
  }

  // Get processing jobs
  async getProcessingJobs(): Promise<Job[]> {
    const jobIds = await redis.lrange(`queue:${this.queueName}:processing`, 0, -1);
    const jobs: Job[] = [];
    
    for (const jobId of jobIds) {
      const job = await this.getJob(jobId);
      if (job) {
        jobs.push(job);
      }
    }
    
    return jobs;
  }

  // Update job status (compatible with worker needs)
  async updateJobStatus(jobId: string, status: Job["status"], error?: string): Promise<void> {
    const job = await this.getJob(jobId);
    if (!job) return;

    const updates: Partial<Job> = {
      status,
      error,
    };

    if (status === "processing") {
      updates.startedAt = new Date();
      // Move from pending to processing queue
      await redis.lrem(`queue:${this.queueName}:pending`, 1, jobId);
      await redis.lpush(`queue:${this.queueName}:processing`, jobId);
    } else if (status === "completed" || status === "failed") {
      updates.completedAt = new Date();
      // Remove from processing queue
      await redis.lrem(`queue:${this.queueName}:processing`, 1, jobId);
      
      // Optionally move to completed/failed queue
      if (status === "completed") {
        await redis.lpush(`queue:${this.queueName}:completed`, jobId);
      } else {
        await redis.lpush(`queue:${this.queueName}:failed`, jobId);
      }
    }

    await this.updateJob(jobId, updates);
  }

  // Get queue stats
  async getStats(): Promise<{
    pending: number;
    processing: number;
    completed: number;
    failed: number;
  }> {
    const [pendingCount, processingCount, completedCount, failedCount] = await Promise.all([
      redis.llen(`queue:${this.queueName}:pending`),
      redis.llen(`queue:${this.queueName}:processing`),
      redis.llen(`queue:${this.queueName}:completed`),
      redis.llen(`queue:${this.queueName}:failed`),
    ]);

    return {
      pending: (pendingCount as number) || 0,
      processing: (processingCount as number) || 0,
      completed: (completedCount as number) || 0,
      failed: (failedCount as number) || 0,
    };
  }
}

// Create singleton instance
let csvQueue: CustomQueue | null = null;

export function getCustomQueue(): CustomQueue {
  if (!csvQueue) {
    csvQueue = new CustomQueue("csv-processing");
  }
  return csvQueue;
}
