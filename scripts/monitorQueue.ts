import { cacheService } from "../src/lib/cache-service";
import { redisConnection } from "../src/config/redis-connection";

/**
 * Monitoring script to check queue and cache status
 */
async function monitorQueue() {
  console.log('📊 Monitoring Queue and Cache Status...\n');

  try {
    // Get queue statistics
    console.log('🔄 Queue Statistics:');
    const queueStats = await cacheService.getQueueStats();
    console.log(JSON.stringify(queueStats, null, 2));

    // Get cache statistics
    console.log('\n💾 Cache Statistics:');
    const cacheStats = await cacheService.getCacheStats();
    console.log(JSON.stringify(cacheStats, null, 2));

    // Get Redis info
    console.log('\n🔧 Redis Information:');
    const redisInfo = await redisConnection.info();
    const lines = redisInfo.split('\n');
    const relevantInfo = lines.filter(line => 
      line.includes('used_memory') || 
      line.includes('connected_clients') || 
      line.includes('total_commands_processed') ||
      line.includes('uptime_in_seconds')
    );
    console.log(relevantInfo.join('\n'));

    // Check specific queue lengths
    console.log('\n📋 Queue Details:');
    const [pending, processing, completed, failed] = await Promise.all([
      redisConnection.llen('background_refresh_queue'),
      redisConnection.llen('processing_queue'),
      redisConnection.llen('completed_queue'),
      redisConnection.llen('failed_queue')
    ]);

    console.log(`Pending jobs: ${pending}`);
    console.log(`Processing jobs: ${processing}`);
    console.log(`Completed jobs: ${completed}`);
    console.log(`Failed jobs: ${failed}`);

    // Show recent failed jobs
    if (failed > 0) {
      console.log('\n❌ Recent Failed Jobs:');
      const failedJobs = await redisConnection.lrange('failed_queue', 0, 4);
      failedJobs.forEach((jobStr, index) => {
        try {
          const job = JSON.parse(jobStr);
          console.log(`${index + 1}. Job ID: ${job.id}`);
          console.log(`   Error: ${job.error}`);
          console.log(`   Timestamp: ${new Date(job.timestamp).toISOString()}`);
          console.log(`   Endpoint: ${job.data.endpoint}`);
          console.log('---');
        } catch (error) {
          console.log(`${index + 1}. Invalid job data`);
        }
      });
    }

    // Show recent completed jobs
    if (completed > 0) {
      console.log('\n✅ Recent Completed Jobs:');
      const completedJobs = await redisConnection.lrange('completed_queue', 0, 4);
      completedJobs.forEach((jobStr, index) => {
        try {
          const job = JSON.parse(jobStr);
          console.log(`${index + 1}. Job ID: ${job.id}`);
          console.log(`   Processing Time: ${job.processingTime}ms`);
          console.log(`   Timestamp: ${new Date(job.timestamp).toISOString()}`);
          console.log(`   Endpoint: ${job.data.endpoint}`);
          console.log('---');
        } catch (error) {
          console.log(`${index + 1}. Invalid job data`);
        }
      });
    }

    console.log('\n✨ Monitoring complete!');

  } catch (error) {
    console.error('❌ Error monitoring queue:', error);
  } finally {
    process.exit(0);
  }
}

// Run the monitoring
monitorQueue().catch(console.error);
