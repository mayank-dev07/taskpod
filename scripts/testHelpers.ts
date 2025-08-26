import {
  checkCacheHealth,
  getCachePerformanceMetrics,
  clearCacheByPattern,
  getCacheKeysByPattern,
  cacheKeyExists,
  getCacheKeyTTL,
  getQueueJobDetails,
  retryFailedJobs,
} from "../src/utils/cacheHelpers";

/**
 * Test script to demonstrate helper functions
 */
async function testHelpers() {
  console.log('🧪 Testing Cache Helper Functions...\n');

  try {
    // Test 1: Cache Health Check
    console.log('=== Test 1: Cache Health Check ===');
    const health = await checkCacheHealth();
    console.log('Health Check Result:', health);
    console.log('✅ Cache is healthy:', health.isHealthy);
    console.log('✅ Redis connected:', health.redisConnected);

    // Test 2: Cache Performance Metrics
    console.log('\n=== Test 2: Cache Performance Metrics ===');
    const metrics = await getCachePerformanceMetrics();
    console.log('Performance Metrics:', metrics);

    // Test 3: Get Cache Keys by Pattern
    console.log('\n=== Test 3: Get Cache Keys by Pattern ===');
    const peopleKeys = await getCacheKeysByPattern('people:*');
    const companiesKeys = await getCacheKeysByPattern('companies:*');
    console.log(`People cache keys: ${peopleKeys.length}`);
    console.log(`Companies cache keys: ${companiesKeys.length}`);

    // Test 5: Check Specific Cache Key
    if (peopleKeys.length > 0) {
      console.log('\n=== Test 5: Check Specific Cache Key ===');
      const firstKey = peopleKeys[0];
      const exists = await cacheKeyExists(firstKey);
      const ttl = await getCacheKeyTTL(firstKey);
      console.log(`Key: ${firstKey}`);
      console.log(`Exists: ${exists}`);
      console.log(`TTL: ${ttl} seconds`);
    }

    // Test 6: Get Queue Job Details (if any exist)
    console.log('\n=== Test 6: Queue Job Details ===');
    // This would work if you have jobs in the queue
    const jobDetails = await getQueueJobDetails('test-job-id');
    console.log('Job Details:', jobDetails);

    // Test 7: Clear Cache by Pattern (safe test)
    console.log('\n=== Test 7: Clear Cache by Pattern (Safe Test) ===');
    const clearResult = await clearCacheByPattern('test-pattern-that-does-not-exist');
    console.log('Clear Result:', clearResult);

    // Test 8: Retry Failed Jobs (safe test)
    console.log('\n=== Test 8: Retry Failed Jobs (Safe Test) ===');
    const retryResult = await retryFailedJobs();
    console.log('Retry Result:', retryResult);

    console.log('\n✨ All helper function tests completed!');

  } catch (error) {
    console.error('❌ Error testing helper functions:', error);
  } finally {
    process.exit(0);
  }
}

// Run the tests
testHelpers().catch(console.error);
