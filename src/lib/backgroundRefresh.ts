import { redisConnection } from "../config/redis-connection";
import { logToDiscord } from "./discordLogger";

export interface RefreshJob {
  id: string;
  cacheKey: string;
  operationType: string;
  operationParams: any;
  ttl: number;
  timestamp: number;
  retryCount: number;
}

export interface RefreshOperation {
  type: string;
  handler: (params: any) => Promise<any>;
}

export class BackgroundRefreshManager {
  private static instance: BackgroundRefreshManager;
  private operations: Map<string, RefreshOperation> = new Map();
  private maxRetries = 3;
  private retryDelay = 5000; // 5 seconds

  private constructor() {
    this.registerDefaultOperations();
  }

  public static getInstance(): BackgroundRefreshManager {
    if (!BackgroundRefreshManager.instance) {
      BackgroundRefreshManager.instance = new BackgroundRefreshManager();
    }
    return BackgroundRefreshManager.instance;
  }

  /**
   * Register a new operation type
   */
  registerOperation(type: string, handler: (params: any) => Promise<any>): void {
    this.operations.set(type, { type, handler });
  }

  /**
   * Register default operations
   */
  private registerDefaultOperations(): void {
    // Register generic data fetch operation
    this.registerOperation('generic_fetch', async (params) => {
      console.log('Generic fetch with params:', params);
      return { success: true, data: 'fetched' };
    });

    // Register user profile refresh operation
    this.registerOperation('user_profile', async (params) => {
      console.log('Refreshing user profile with params:', params);
      return { success: true, data: 'refreshed' };
    });
  }

  /**
   * Queue a background refresh job
   */
  async queueRefresh(
    cacheKey: string,
    operationType: string,
    operationParams: any,
    ttl: number
  ): Promise<void> {
    try {
      const job: RefreshJob = {
        id: `${cacheKey}_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        cacheKey,
        operationType,
        operationParams,
        ttl,
        timestamp: Date.now(),
        retryCount: 0
      };

      await redisConnection.lpush('background_refresh_queue', JSON.stringify(job));
      console.log(`Background refresh queued for key: ${cacheKey}, operation: ${operationType}`);
    } catch (error) {
      console.error(`Error queuing background refresh for key ${cacheKey}:`, error);
      await logToDiscord(`Error queuing background refresh for key ${cacheKey}: ${error}`, "ERROR");
    }
  }

  /**
   * Process background refresh queue
   */
  async processQueue(): Promise<void> {
    console.log('Starting background refresh queue processor...');
    
    try {
      while (true) {
        const jobData = await redisConnection.brpop('background_refresh_queue', 1);
        
        if (!jobData) {
          // No jobs in queue, wait a bit
          await new Promise(resolve => setTimeout(resolve, 1000));
          continue;
        }
        
        const job: RefreshJob = JSON.parse(jobData[1]);
        await this.processJob(job);
      }
    } catch (error) {
      console.error('Error processing background refresh queue:', error);
      await logToDiscord(`Error processing background refresh queue: ${error}`, "ERROR");
    }
  }

  /**
   * Process a single refresh job
   */
  private async processJob(job: RefreshJob): Promise<void> {
    try {
      console.log(`Processing background refresh job: ${job.id} for key: ${job.cacheKey}`);
      
      const operation = this.operations.get(job.operationType);
      if (!operation) {
        console.error(`Unknown operation type: ${job.operationType}`);
        return;
      }

      // Execute the operation
      const result = await operation.handler(job.operationParams);
      
      // Update cache with fresh data
      await this.updateCache(job.cacheKey, result, job.ttl);
      
      console.log(`Successfully processed refresh job: ${job.id}`);
      
    } catch (error) {
      console.error(`Error processing refresh job ${job.id}:`, error);
      
      // Handle retries
      if (job.retryCount < this.maxRetries) {
        await this.retryJob(job);
      } else {
        await logToDiscord(`Failed to process refresh job ${job.id} after ${this.maxRetries} retries: ${error}`, "ERROR");
      }
    }
  }

  /**
   * Retry a failed job
   */
  private async retryJob(job: RefreshJob): Promise<void> {
    try {
      job.retryCount++;
      job.timestamp = Date.now();
      
      // Add delay before retry
      await new Promise(resolve => setTimeout(resolve, this.retryDelay * job.retryCount));
      
      // Re-queue the job
      await redisConnection.lpush('background_refresh_queue', JSON.stringify(job));
      
      console.log(`Re-queued job ${job.id} for retry ${job.retryCount}/${this.maxRetries}`);
    } catch (error) {
      console.error(`Error retrying job ${job.id}:`, error);
    }
  }

  /**
   * Update cache with fresh data
   */
  private async updateCache(cacheKey: string, data: any, ttl: number): Promise<void> {
    try {
      const cacheData = {
        data,
        timestamp: Date.now()
      };
      
      await redisConnection.setex(cacheKey, ttl, JSON.stringify(cacheData));
      console.log(`Cache updated for key: ${cacheKey}`);
    } catch (error) {
      console.error(`Error updating cache for key ${cacheKey}:`, error);
      throw error;
    }
  }

  /**
   * Get queue statistics
   */
  async getQueueStats(): Promise<{
    queueLength: number;
    registeredOperations: string[];
  }> {
    try {
      const queueLength = await redisConnection.llen('background_refresh_queue');
      const registeredOperations = Array.from(this.operations.keys());
      
      return {
        queueLength,
        registeredOperations
      };
    } catch (error) {
      console.error('Error getting queue stats:', error);
      throw error;
    }
  }

  /**
   * Clear the refresh queue
   */
  async clearQueue(): Promise<void> {
    try {
      await redisConnection.del('background_refresh_queue');
      console.log('Background refresh queue cleared');
    } catch (error) {
      console.error('Error clearing refresh queue:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const backgroundRefreshManager = BackgroundRefreshManager.getInstance();
