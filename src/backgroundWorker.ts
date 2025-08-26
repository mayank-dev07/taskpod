import { backgroundRefreshManager } from "./lib/backgroundRefresh";

/**
 * Background worker that processes the refresh queue
 * This should be run as a separate process to handle background cache refreshes
 */
async function startBackgroundWorker() {
  console.log('Starting background refresh worker...');
  
  try {
    // Start processing the background refresh queue
    await backgroundRefreshManager.processQueue();
  } catch (error) {
    console.error('Background worker error:', error);
    
    // Restart the worker after a delay
    setTimeout(() => {
      console.log('Restarting background worker...');
      startBackgroundWorker();
    }, 5000);
  }
}

// Handle graceful shutdown
process.on('SIGINT', async () => {
  console.log('Shutting down background worker...');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  console.log('Shutting down background worker...');
  process.exit(0);
});

// Start the worker
startBackgroundWorker().catch((error) => {
  console.error('Failed to start background worker:', error);
  process.exit(1);
});
