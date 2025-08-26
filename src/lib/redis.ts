import { redisConnection } from "../config/redis-connection";

export const redisCache = {
  /**
   * Create a cache key with consistent formatting
   */
  createKey(...parts: (string | number)[]): string {
    return parts
      .map(part => String(part).replace(/[^a-zA-Z0-9_-]/g, '_'))
      .join(':');
  },

  /**
   * Get data from cache
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await redisConnection.get(key);
      if (!data) return null;
      
      return typeof data === 'string' ? JSON.parse(data) : data;
    } catch (error) {
      console.error(`Error getting cache key ${key}:`, error);
      return null;
    }
  },

  /**
   * Set data in cache with TTL
   */
  async set<T>(key: string, data: T, ttlSeconds?: number): Promise<void> {
    try {
      const serializedData = JSON.stringify(data);
      
      if (ttlSeconds) {
        await redisConnection.setex(key, ttlSeconds, serializedData);
      } else {
        await redisConnection.set(key, serializedData);
      }
    } catch (error) {
      console.error(`Error setting cache key ${key}:`, error);
    }
  },

  /**
   * Get data with TTL check
   */
  async getWithTTL<T>(key: string, ttlMs: number): Promise<{ data: T | null; isValid: boolean }> {
    try {
      const data = await this.get<T>(key);
      if (!data) return { data: null, isValid: false };

      // Check if data has timestamp and is within TTL
      if (data && typeof data === 'object' && '_cacheTimestamp' in data) {
        const age = Date.now() - (data as any)._cacheTimestamp;
        const isValid = age < ttlMs;
        return { data, isValid };
      }

      return { data, isValid: true };
    } catch (error) {
      console.error(`Error getting cache with TTL for key ${key}:`, error);
      return { data: null, isValid: false };
    }
  },

  /**
   * Set data with timestamp
   */
  async setWithTimestamp<T>(key: string, data: T, ttlSeconds: number): Promise<void> {
    try {
      const dataWithTimestamp = {
        ...data,
        _cacheTimestamp: Date.now()
      };
      await this.set(key, dataWithTimestamp, ttlSeconds);
    } catch (error) {
      console.error(`Error setting cache with timestamp for key ${key}:`, error);
    }
  },

  /**
   * Delete cache key
   */
  async del(key: string): Promise<void> {
    try {
      await redisConnection.del(key);
    } catch (error) {
      console.error(`Error deleting cache key ${key}:`, error);
    }
  },

  /**
   * Check if key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await redisConnection.exists(key);
      return result === 1;
    } catch (error) {
      console.error(`Error checking existence for key ${key}:`, error);
      return false;
    }
  },

  /**
   * Get TTL for key
   */
  async ttl(key: string): Promise<number> {
    try {
      return await redisConnection.ttl(key);
    } catch (error) {
      console.error(`Error getting TTL for key ${key}:`, error);
      return -1;
    }
  },

  /**
   * Get keys by pattern
   */
  async keys(pattern: string): Promise<string[]> {
    try {
      return await redisConnection.keys(pattern);
    } catch (error) {
      console.error(`Error getting keys for pattern ${pattern}:`, error);
      return [];
    }
  },

  /**
   * Get list length
   */
  async llen(key: string): Promise<number> {
    try {
      return await redisConnection.llen(key);
    } catch (error) {
      console.error(`Error getting list length for key ${key}:`, error);
      return 0;
    }
  },

  /**
   * Push to list
   */
  async lpush(key: string, ...values: string[]): Promise<void> {
    try {
      await redisConnection.lpush(key, ...values);
    } catch (error) {
      console.error(`Error pushing to list ${key}:`, error);
    }
  },

  /**
   * Pop from list
   */
  async rpop(key: string): Promise<string | null> {
    try {
      return await redisConnection.rpop(key);
    } catch (error) {
      console.error(`Error popping from list ${key}:`, error);
      return null;
    }
  },

  /**
   * Get range from list
   */
  async lrange(key: string, start: number, stop: number): Promise<string[]> {
    try {
      return await redisConnection.lrange(key, start, stop);
    } catch (error) {
      console.error(`Error getting range from list ${key}:`, error);
      return [];
    }
  },

  /**
   * Remove from list
   */
  async lrem(key: string, count: number, value: string): Promise<number> {
    try {
      return await redisConnection.lrem(key, count, value);
    } catch (error) {
      console.error(`Error removing from list ${key}:`, error);
      return 0;
    }
  },

  /**
   * Get Redis info
   */
  async info(section?: string): Promise<string> {
    try {
      return await redisConnection.info(section);
    } catch (error) {
      console.error(`Error getting Redis info:`, error);
      return '';
    }
  }
};

// Export the Redis connection for direct access if needed
export const redis = redisConnection;
