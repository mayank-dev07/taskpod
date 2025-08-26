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

export interface RefreshJob {
  id: string;
  cacheKey: string;
  operationType: string;
  operationParams: any;
  ttl: number;
  timestamp: number;
  retryCount: number;
  endpoint: 'people' | 'companies';
  userId: string;
  searchParams: URLSearchParams;
  hasFilters: boolean;
}

export interface RefreshOperation {
  type: string;
  handler: (params: any) => Promise<any>;
}

export interface CacheServiceOptions {
  userId: string;
  endpoint: 'people' | 'companies';
  searchParams: URLSearchParams;
  hasFilters: boolean;
}

export interface CacheServiceResult<T> {
  data: T;
  fromCache: boolean;
  isStale?: boolean;
  timestamp?: number;
}

export interface QueueJob {
  id: string;
  type: 'refresh_cache';
  data: RefreshJob;
  priority: number;
  attempts: number;
  maxAttempts: number;
  delay: number;
  timestamp: number;
}

export interface QueueStats {
  totalJobs: number;
  pendingJobs: number;
  processingJobs: number;
  completedJobs: number;
  failedJobs: number;
  averageProcessingTime: number;
}

export interface CacheStats {
  totalKeys: number;
  memoryUsage: string;
  hitRate?: number;
  keysByPrefix: Record<string, number>;
}
