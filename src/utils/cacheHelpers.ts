import { CacheService } from "../lib/cache-service";
import { redisConnection } from "../config/redis-connection";

/**
 * Helper function to check if cache is working
 */
export async function checkCacheHealth(): Promise<{
  isHealthy: boolean;
  error?: string;
  redisConnected: boolean;
}> {
  try {
    // Test Redis connection
    await redisConnection.ping();
    
    // Test cache operations
    const testKey = 'health_check_' + Date.now();
    const testData = { test: true, timestamp: Date.now() };
    
    await CacheService['setCache'](testKey, testData);
    const retrieved = await CacheService['getFromCache'](testKey);
    
    if (!retrieved || (retrieved as any).test !== true) {
      return {
        isHealthy: false,
        error: 'Cache read/write test failed',
        redisConnected: true
      };
    }
    
    // Clean up test key
    await redisConnection.del(testKey);
    
    return {
      isHealthy: true,
      redisConnected: true
    };
  } catch (error) {
    return {
      isHealthy: false,
      error: error instanceof Error ? error.message : 'Unknown error',
      redisConnected: false
    };
  }
}

/**
 * Helper function to get cache performance metrics
 */
export async function getCachePerformanceMetrics(): Promise<{
  hitRate: number;
  averageResponseTime: number;
  totalRequests: number;
  cacheSize: number;
}> {
  try {
    const queue = CacheService.getQueue();
    const queueStats = await queue.getStats();
    
    // Calculate hit rate (this would need to be tracked in your application)
    const hitRate = 0.85; // Placeholder - implement actual tracking
    
    // Calculate average response time
    const averageResponseTime = 0; // Not available in new implementation
    
    return {
      hitRate,
      averageResponseTime,
      totalRequests: queueStats.pending + queueStats.processing + queueStats.completed + queueStats.failed,
      cacheSize: 0 // Not available in new implementation
    };
  } catch (error) {
    console.error('Error getting cache performance metrics:', error);
    return {
      hitRate: 0,
      averageResponseTime: 0,
      totalRequests: 0,
      cacheSize: 0
    };
  }
}

/**
 * Helper function to clear cache by pattern
 */
export async function clearCacheByPattern(pattern: string): Promise<{
  success: boolean;
  clearedKeys: number;
  error?: string;
}> {
  try {
    const keys = await redisConnection.keys(`cache:${pattern}`);
    
    if (keys.length > 0) {
      await redisConnection.del(...keys);
      return {
        success: true,
        clearedKeys: keys.length
      };
    }
    
    return {
      success: true,
      clearedKeys: 0
    };
  } catch (error) {
    return {
      success: false,
      clearedKeys: 0,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Helper function to get cache keys by pattern
 */
export async function getCacheKeysByPattern(pattern: string): Promise<string[]> {
  try {
    const keys = await redisConnection.keys(`cache:${pattern}`);
    return keys;
  } catch (error) {
    console.error('Error getting cache keys by pattern:', error);
    return [];
  }
}

/**
 * Helper function to check if a specific cache key exists
 */
export async function cacheKeyExists(key: string): Promise<boolean> {
  try {
    const exists = await redisConnection.exists(key);
    return exists === 1;
  } catch (error) {
    console.error('Error checking cache key existence:', error);
    return false;
  }
}

/**
 * Helper function to get cache key TTL
 */
export async function getCacheKeyTTL(key: string): Promise<number> {
  try {
    const ttl = await redisConnection.ttl(key);
    return ttl;
  } catch (error) {
    console.error('Error getting cache key TTL:', error);
    return -1;
  }
}

/**
 * Helper function to warm up cache for common queries
 */
export async function warmUpCache(queries: Array<{
  userId: string;
  endpoint: 'people' | 'companies';
  searchParams: URLSearchParams;
  hasFilters: boolean;
}>): Promise<{
  success: boolean;
  warmedKeys: number;
  errors: string[];
}> {
  const errors: string[] = [];
  let warmedKeys = 0;
  
  for (const query of queries) {
    try {
      const cacheKey = CacheService['createCacheKey'](query);
      const exists = await cacheKeyExists(cacheKey);
      
      if (!exists) {
        // This would trigger a cache miss and populate the cache
        // You would need to implement the actual fetch function
        console.log(`Warming up cache for key: ${cacheKey}`);
        warmedKeys++;
      }
    } catch (error) {
      errors.push(`Failed to warm up cache for query: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }
  
  return {
    success: errors.length === 0,
    warmedKeys,
    errors
  };
}

/**
 * Helper function to get queue job details
 */
export async function getQueueJobDetails(jobId: string): Promise<{
  found: boolean;
  job?: any;
  queue?: string;
  error?: string;
}> {
  try {
    const queues = ['background_refresh_queue', 'processing_queue', 'completed_queue', 'failed_queue'];
    
    for (const queueName of queues) {
      const jobs = await redisConnection.lrange(queueName, 0, -1);
      
      for (const jobStr of jobs) {
        try {
          const job = JSON.parse(jobStr);
          if (job.id === jobId) {
            return {
              found: true,
              job,
              queue: queueName
            };
          }
        } catch (error) {
          // Skip invalid job entries
        }
      }
    }
    
    return {
      found: false
    };
  } catch (error) {
    return {
      found: false,
      error: error instanceof Error ? error.message : 'Unknown error'
    };
  }
}

/**
 * Helper function to retry failed jobs
 */
export async function retryFailedJobs(jobIds?: string[]): Promise<{
  success: boolean;
  retriedJobs: number;
  errors: string[];
}> {
  try {
    const failedJobs = await redisConnection.lrange('failed_queue', 0, -1);
    const errors: string[] = [];
    let retriedJobs = 0;
    
    for (const jobStr of failedJobs) {
      try {
        const job = JSON.parse(jobStr);
        
        // If specific job IDs are provided, only retry those
        if (jobIds && !jobIds.includes(job.id)) {
          continue;
        }
        
        // Reset job state
        job.attempts = 0;
        job.timestamp = Date.now();
        job.delay = 0;
        
        // Move back to main queue
        await redisConnection.lpush('background_refresh_queue', JSON.stringify(job));
        await redisConnection.lrem('failed_queue', 1, jobStr);
        
        retriedJobs++;
        console.log(`Retried failed job: ${job.id}`);
      } catch (error) {
        errors.push(`Failed to retry job: ${error instanceof Error ? error.message : 'Unknown error'}`);
      }
    }
    
    return {
      success: errors.length === 0,
      retriedJobs,
      errors
    };
  } catch (error) {
    return {
      success: false,
      retriedJobs: 0,
      errors: [error instanceof Error ? error.message : 'Unknown error']
    };
  }
}
