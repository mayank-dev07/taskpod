import { redisConnection } from "../config/redis-connection";
import { logToDiscord } from "./discordLogger";
import { backgroundRefreshManager } from "./backgroundRefresh";

export interface CacheOptions {
  ttl?: number; // Time to live in seconds (default: 15 days)
  backgroundRefreshThreshold?: number; // Time in seconds to trigger background refresh (default: 1 hour)
  keyPrefix?: string; // Prefix for cache keys
}

export interface CacheResult<T> {
  data: T;
  isFromCache: boolean;
  isStale: boolean;
  timestamp: number;
}

export class CacheManager {
  private static instance: CacheManager;
  private defaultTTL = 15 * 24 * 60 * 60; // 15 days in seconds
  private defaultBackgroundRefreshThreshold = 60 * 60; // 1 hour in seconds
  private defaultKeyPrefix = "cache:";

  private constructor() {}

  public static getInstance(): CacheManager {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager();
    }
    return CacheManager.instance;
  }

  /**
   * Get data from cache or fetch from database with background refresh
   */
  async getOrSet<T>(
    key: string,
    fetchFunction: () => Promise<T>,
    options: CacheOptions = {}
  ): Promise<CacheResult<T>> {
    const {
      ttl = this.defaultTTL,
      backgroundRefreshThreshold = this.defaultBackgroundRefreshThreshold,
      keyPrefix = this.defaultKeyPrefix
    } = options;

    const cacheKey = `${keyPrefix}${key}`;
    
    try {
      // Check cache first
      const cachedData = await this.getFromCache<T>(cacheKey);
      
      if (cachedData) {
        const dataAge = Date.now() - cachedData.timestamp;
        const isStale = dataAge > (backgroundRefreshThreshold * 1000);
        
        // If data is stale, queue background refresh
        if (isStale) {
          // Queue background refresh using the background refresh manager
          await backgroundRefreshManager.queueRefresh(
            cacheKey,
            'generic_fetch',
            { key, fetchFunction: fetchFunction.toString() },
            ttl
          );
        }
        
        return {
          data: cachedData.data,
          isFromCache: true,
          isStale,
          timestamp: cachedData.timestamp
        };
      }
      
      // Cache miss - fetch from database
      const freshData = await fetchFunction();
      await this.setCache(cacheKey, freshData, ttl);
      
      return {
        data: freshData,
        isFromCache: false,
        isStale: false,
        timestamp: Date.now()
      };
      
    } catch (error) {
      console.error(`Cache error for key ${cacheKey}:`, error);
      await logToDiscord(`Cache error for key ${cacheKey}: ${error}`, "ERROR");
      
      // Fallback to direct fetch if cache fails
      const freshData = await fetchFunction();
      return {
        data: freshData,
        isFromCache: false,
        isStale: false,
        timestamp: Date.now()
      };
    }
  }

  /**
   * Get data from cache
   */
  private async getFromCache<T>(key: string): Promise<{ data: T; timestamp: number } | null> {
    try {
      const cached = await redisConnection.get(key);
      if (!cached) return null;
      
      const parsed = JSON.parse(cached);
      return {
        data: parsed.data,
        timestamp: parsed.timestamp
      };
    } catch (error) {
      console.error(`Error getting from cache for key ${key}:`, error);
      return null;
    }
  }

  /**
   * Set data in cache
   */
  private async setCache<T>(key: string, data: T, ttl: number): Promise<void> {
    try {
      const cacheData = {
        data,
        timestamp: Date.now()
      };
      
      await redisConnection.setex(key, ttl, JSON.stringify(cacheData));
    } catch (error) {
      console.error(`Error setting cache for key ${key}:`, error);
      throw error;
    }
  }



  /**
   * Clear cache for a specific key
   */
  async clearCache(key: string, keyPrefix: string = this.defaultKeyPrefix): Promise<void> {
    try {
      const cacheKey = `${keyPrefix}${key}`;
      await redisConnection.del(cacheKey);
      console.log(`Cache cleared for key: ${cacheKey}`);
    } catch (error) {
      console.error(`Error clearing cache for key ${key}:`, error);
      throw error;
    }
  }

  /**
   * Clear all cache with a specific prefix
   */
  async clearAllCache(keyPrefix: string = this.defaultKeyPrefix): Promise<void> {
    try {
      const keys = await redisConnection.keys(`${keyPrefix}*`);
      if (keys.length > 0) {
        await redisConnection.del(...keys);
        console.log(`Cleared ${keys.length} cache keys with prefix: ${keyPrefix}`);
      }
    } catch (error) {
      console.error(`Error clearing all cache with prefix ${keyPrefix}:`, error);
      throw error;
    }
  }

  /**
   * Get cache statistics
   */
  async getCacheStats(): Promise<{
    totalKeys: number;
    memoryUsage: string;
    hitRate?: number;
  }> {
    try {
      const keys = await redisConnection.keys(`${this.defaultKeyPrefix}*`);
      const info = await redisConnection.info('memory');
      
      return {
        totalKeys: keys.length,
        memoryUsage: info,
        hitRate: undefined // Would need to implement hit tracking
      };
    } catch (error) {
      console.error('Error getting cache stats:', error);
      throw error;
    }
  }
}

// Export singleton instance
export const cacheManager = CacheManager.getInstance();
