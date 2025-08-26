import { cacheManager } from "../src/lib/cache";
import { backgroundRefreshManager } from "../src/lib/backgroundRefresh";

/**
 * Test script to demonstrate the caching system
 */
async function testCache() {
  console.log('Testing caching system...');

  try {
    // Test 1: Basic caching
    console.log('\n=== Test 1: Basic Caching ===');
    const result1 = await cacheManager.getOrSet(
      'test_data',
      async () => {
        console.log('Fetching fresh data...');
        return { message: 'Hello from database!', timestamp: Date.now() };
      },
      {
        ttl: 60, // 1 minute
        backgroundRefreshThreshold: 30, // 30 seconds
        keyPrefix: 'test:'
      }
    );

    console.log('Result:', result1);
    console.log('Is from cache:', result1.isFromCache);
    console.log('Is stale:', result1.isStale);

    // Test 2: Cache hit
    console.log('\n=== Test 2: Cache Hit ===');
    const result2 = await cacheManager.getOrSet(
      'test_data',
      async () => {
        console.log('This should not be called (cache hit)');
        return { message: 'This should not appear', timestamp: Date.now() };
      },
      {
        ttl: 60,
        backgroundRefreshThreshold: 30,
        keyPrefix: 'test:'
      }
    );

    console.log('Result:', result2);
    console.log('Is from cache:', result2.isFromCache);

    // Test 3: Background refresh (simulate stale data)
    console.log('\n=== Test 3: Background Refresh ===');
    
    // Wait for data to become stale
    console.log('Waiting for data to become stale...');
    await new Promise(resolve => setTimeout(resolve, 2000));

    const result3 = await cacheManager.getOrSet(
      'test_data',
      async () => {
        console.log('Fetching fresh data (should not be called for stale data)');
        return { message: 'Fresh data', timestamp: Date.now() };
      },
      {
        ttl: 60,
        backgroundRefreshThreshold: 1, // 1 second threshold for testing
        keyPrefix: 'test:'
      }
    );

    console.log('Result:', result3);
    console.log('Is from cache:', result3.isFromCache);
    console.log('Is stale:', result3.isStale);

    // Test 4: Cache statistics
    console.log('\n=== Test 4: Cache Statistics ===');
    const stats = await cacheManager.getCacheStats();
    console.log('Cache stats:', stats);

    // Test 5: Queue statistics
    console.log('\n=== Test 5: Queue Statistics ===');
    const queueStats = await backgroundRefreshManager.getQueueStats();
    console.log('Queue stats:', queueStats);

    // Test 6: Clear cache
    console.log('\n=== Test 6: Clear Cache ===');
    await cacheManager.clearCache('test_data', 'test:');
    console.log('Cache cleared');

    // Test 7: Cache miss after clear
    console.log('\n=== Test 7: Cache Miss After Clear ===');
    const result4 = await cacheManager.getOrSet(
      'test_data',
      async () => {
        console.log('Fetching fresh data after cache clear...');
        return { message: 'Fresh data after clear', timestamp: Date.now() };
      },
      {
        ttl: 60,
        backgroundRefreshThreshold: 30,
        keyPrefix: 'test:'
      }
    );

    console.log('Result:', result4);
    console.log('Is from cache:', result4.isFromCache);

    console.log('\n=== Cache Test Complete ===');

  } catch (error) {
    console.error('Test failed:', error);
  }
}

// Run the test
testCache().catch(console.error);
