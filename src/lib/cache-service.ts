import { redisCache } from "./redis";
import { CustomQueue } from "./custom-queue";

// Cache configuration - 15 days for all data regardless of filters
const CACHE_TTL_SECONDS = 15 * 24 * 60 * 60; // 15 days for all data
const QUEUE_NAME = "cache-refresh";

// Initialize cache refresh queue
const cacheRefreshQueue = new CustomQueue(QUEUE_NAME);

// Start processing the queue immediately when service is imported
cacheRefreshQueue.process(async (job, updateProgress) => {
  const { type, userId, endpoint, searchParams: searchParamsObj, hasFilters } = job.data;
  
  if (type !== "REFRESH_CACHE") {
    throw new Error(`Unknown job type: ${type}`);
  }

  await updateProgress(25);

  // Reconstruct URLSearchParams from the job data
  const searchParams = new URLSearchParams();
  if (searchParamsObj) {
    Object.entries(searchParamsObj).forEach(([key, value]) => {
      if (value !== null && value !== undefined) {
        searchParams.set(key, String(value));
      }
    });
  }

  await updateProgress(50);

  const cacheOptions = {
    userId,
    endpoint,
    searchParams,
    hasFilters: hasFilters || false,
  };

  // Make internal API call to refresh cache
  const fetchFunction = async () => {
    console.log(`Making internal API call to refresh ${endpoint} cache...`);
    
    const apiUrl = endpoint === "people" 
      ? `/api/v1/prospect/people`
      : `/api/v1/prospect/companies`;
      
    const queryString = new URLSearchParams(searchParams).toString();
    const fullUrl = `${process.env.NEXTAUTH_URL || 'http://localhost:3000'}${apiUrl}${queryString ? `?${queryString}` : ''}`;
    
    const response = await fetch(fullUrl, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
        'X-Cache-Refresh': 'true', // Header to indicate this is a cache refresh request
      },
    });
    
    if (!response.ok) {
      throw new Error(`API call failed: ${response.status} ${response.statusText}`);
    }
    
    const data = await response.json();
    console.log(`Successfully fetched fresh ${endpoint} data for cache refresh`);
    return data;
  };

  await updateProgress(75);

  // Refresh the cache using the fetch function
  await CacheService.refreshCache(cacheOptions, fetchFunction);

  await updateProgress(100);
  
  console.log(`✅ Background cache refresh completed for ${endpoint} (user: ${userId})`);
  return { success: true, endpoint, userId };
});

export interface CacheOptions {
  userId: string;
  endpoint: 'people' | 'companies';
  searchParams: URLSearchParams;
  hasFilters?: boolean; // Whether filters are applied
}

export interface CacheResult<T> {
  data: T | null;
  fromCache: boolean;
}

export class CacheService {
  /**
   * Creates a consistent cache key for the request
   */
  private static createCacheKey(options: CacheOptions): string {
    const { userId, endpoint, searchParams } = options;
    
    // Create a normalized key by sorting search params
    const sortedParams = new URLSearchParams();
    Array.from(searchParams.keys())
      .sort()
      .forEach((key) => {
        const value = searchParams.get(key);
        if (value) {
          sortedParams.set(key, value);
        }
      });
    
    // Use unified cache key prefix since all data has same 15-day TTL
    const cachePrefix = `cache-aside-${endpoint}`;
    
    return redisCache.createKey(
      cachePrefix,
      userId,
      sortedParams.toString()
    );
  }

  /**
   * Get data from cache or return null if cache miss
   */
  private static async getFromCache<T>(cacheKey: string): Promise<T | null> {
    try {
      // Get without TTL check (never expire manually)
      const cached = await redisCache.get<any>(cacheKey);
      if (cached && cached.data) {
        console.log(`Cache HIT: ${cacheKey}`);
        return cached.data;
      }
      console.log(`Cache MISS: ${cacheKey}`);
      return null;
    } catch (error) {
      console.error("Cache get error:", error);
      return null;
    }
  }

  /**
   * Set data in cache with timestamp and 15-day TTL
   */
  private static async setCache<T>(cacheKey: string, data: T): Promise<void> {
    try {
      // Set cache with 15-day TTL
      const cacheData = {
        data: data,
        _cached: true,
        _cacheTimestamp: Date.now(),
      };
      await redisCache.set(cacheKey, cacheData, CACHE_TTL_SECONDS);
      console.log(`Cache SET: ${cacheKey} (TTL: 15 days)`);
    } catch (error) {
      console.error("Cache set error:", error);
    }
  }

  /**
   * Queue a background cache refresh job
   */
  private static async queueCacheRefresh(options: CacheOptions): Promise<void> {
    try {
      // Convert URLSearchParams to a plain object for JSON serialization
      const searchParamsObj: Record<string, string> = {};
      options.searchParams.forEach((value, key) => {
        searchParamsObj[key] = value;
      });

      await cacheRefreshQueue.add({
        type: "REFRESH_CACHE",
        userId: options.userId,
        endpoint: options.endpoint,
        searchParams: searchParamsObj,
        hasFilters: options.hasFilters || false,
        timestamp: Date.now(),
      });
      console.log(`Queued cache refresh for ${options.endpoint}`);
    } catch (error) {
      console.error("Queue cache refresh error:", error);
    }
  }

  /**
   * Check if cached data needs refresh (every 1 hour for background updates)
   */
  private static shouldRefreshCache(cachedData: any): boolean {
    if (!cachedData._cacheTimestamp) return true;
    
    // Refresh cache every 1 hour in background (regardless of filters)
    const refreshIntervalMs = 60 * 60 * 1000; // 1 hour
    const age = Date.now() - cachedData._cacheTimestamp;
    
    return age > refreshIntervalMs;
  }

  /**
   * Main cache-aside method with Redis queue background refresh
   * 
   * New Strategy:
   * 1. Always check cache first (15-day TTL)
   * 2. If cache hit: return immediately + queue background refresh if > 1 hour old
   * 3. If cache miss: fetch from DB, cache result, return data
   * 
   * Usage:
   * const result = await CacheService.getCachedOrFetch(options, fetchFunction);
   * if (result.fromCache) {
   *   // Data served from cache, background refresh may be queued
   * } else {
   *   // Fresh data from DB, now cached
   * }
   */
  static async getCachedOrFetch<T>(
    options: CacheOptions,
    fetchFunction: () => Promise<T>
  ): Promise<CacheResult<T>> {
    const cacheKey = this.createCacheKey(options);
    
    // Try to get from cache first
    const cachedData = await this.getFromCache<T>(cacheKey);
    
    if (cachedData) {
      // Cache hit - return immediately and queue refresh in background if needed
      if (this.shouldRefreshCache(cachedData)) {
        console.log(`Cache found but refreshing in background: ${cacheKey} (>1 hour old)`);
        // Queue background refresh asynchronously (don't await)
        this.queueCacheRefresh(options).catch(error => {
          console.error("Failed to queue cache refresh:", error);
        });
      }
      
      // Always return cached data immediately
      return {
        data: cachedData,
        fromCache: true,
      };
    }
    
    // Cache miss - fetch fresh data
    console.log(`Cache MISS: ${cacheKey} - fetching fresh data`);
    const freshData = await fetchFunction();
    
    // Cache the fresh data
    await this.setCache(cacheKey, freshData);
    
    return {
      data: freshData,
      fromCache: false,
    };
  }

  /**
   * Force refresh cache data (used by background worker)
   */
  static async refreshCache<T>(
    options: CacheOptions,
    fetchFunction: () => Promise<T>
  ): Promise<void> {
    const cacheKey = this.createCacheKey(options);
    
    try {
      console.log(`Background REFRESH: ${cacheKey}`);
      const freshData = await fetchFunction();
      await this.setCache(cacheKey, freshData);
      console.log(`Background REFRESH completed: ${cacheKey}`);
    } catch (error) {
      console.error(`Background REFRESH failed: ${cacheKey}`, error);
    }
  }

  /**
   * Get cache refresh queue instance
   */
  static getQueue(): CustomQueue {
    return cacheRefreshQueue;
  }
}
