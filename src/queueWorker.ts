import { CacheService } from "./lib/cache-service";

/**
 * Background worker that processes the cache refresh queue
 * This should be run as a separate process to handle background cache refreshes
 */
async function startQueueWorker() {
  console.log('🚀 Starting cache refresh queue worker...');
  
  try {
    // Start processing the background refresh queue
    await CacheService.getQueue().process(async (job, updateProgress) => {
      const { type, userId, endpoint, searchParams: searchParamsObj, hasFilters } = job.data;
      
      if (type !== "REFRESH_CACHE") {
        throw new Error(`Unknown job type: ${type}`);
      }
    });

    console.log('🚀 Queue worker started successfully');    
  } catch (error) {
    console.error('💥 Queue worker error:', error);
    
    // Restart the worker after a delay
    setTimeout(() => {
      console.log('🔄 Restarting queue worker...');
      startQueueWorker();
    }, 5000);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('🛑 Shutting down queue worker gracefully...');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('🛑 Shutting down queue worker gracefully...');
  process.exit(0);
});

// Handle uncaught exceptions
process.on('uncaughtException', async (error) => {
  console.error('💥 Uncaught exception in queue worker:', error);
  process.exit(1);
});

process.on('unhandledRejection', async (reason, promise) => {
  console.error('💥 Unhandled rejection in queue worker:', reason);
  process.exit(1);
});

// Start the worker
startQueueWorker().catch((error) => {
  console.error('💥 Failed to start queue worker:', error);
  process.exit(1);
});
