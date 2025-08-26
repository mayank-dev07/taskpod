import { cacheService } from "../src/lib/cache-service";
import { checkCacheHealth, getCachePerformanceMetrics } from "../src/utils/cacheHelpers";

// Mock API endpoints for testing
const MOCK_API_BASE_URL = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000';

// Mock user data
const MOCK_USER = {
  id: 'test-user-123',
  email: 'test@example.com',
  currentPlan: 'PRO' as const
};

// Mock search parameters for testing
const MOCK_SEARCH_PARAMS = {
  people: [
    new URLSearchParams('search=engineer&location=San Francisco'),
    new URLSearchParams('jobTitle=CEO&companySize=1000-5000'),
    new URLSearchParams('industry=tech&seniority=C-suite'),
    new URLSearchParams(''), // No filters
  ],
  companies: [
    new URLSearchParams('search=tech&industry=software'),
    new URLSearchParams('location=California&companySize=1000-5000'),
    new URLSearchParams('revenue=1000000-10000000'),
    new URLSearchParams(''), // No filters
  ]
};

/**
 * Test the cache service with simulated API calls
 */
async function testCacheService() {
  console.log('🧪 Testing Cache Service with Simulated API Calls...\n');

  try {
    // Test 1: Health Check
    console.log('=== Test 1: Cache Health Check ===');
    const health = await checkCacheHealth();
    console.log('Health Check Result:', health);
    
    if (!health.isHealthy) {
      console.error('❌ Cache is not healthy, stopping tests');
      return;
    }

    // Test 2: People API Cache Tests
    console.log('\n=== Test 2: People API Cache Tests ===');
    for (let i = 0; i < MOCK_SEARCH_PARAMS.people.length; i++) {
      const searchParams = MOCK_SEARCH_PARAMS.people[i];
      const hasFilters = searchParams.toString().length > 0;
      
      console.log(`\n--- People Test ${i + 1} (${hasFilters ? 'With Filters' : 'No Filters'}) ---`);
      console.log('Search Params:', searchParams.toString());
      
      const cacheOptions = {
        userId: MOCK_USER.id,
        endpoint: 'people' as const,
        searchParams,
        hasFilters
      };

      // Simulate fetch function
      const fetchFreshData = async () => {
        console.log('  🔄 Fetching fresh people data...');
        // Simulate API delay
        await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
        
        return {
          contacts: [
            { id: 1, name: 'John Doe', title: 'Software Engineer', company: 'Tech Corp' },
            { id: 2, name: 'Jane Smith', title: 'Product Manager', company: 'Startup Inc' }
          ],
          pagination: {
            total: 2,
            pages: 1,
            currentPage: 1,
            limit: 10
          },
          performance: {
            queryTime: '150ms',
            optimized: true,
            cached: false
          }
        };
      };

      const startTime = Date.now();
      const result = await cacheService.getCachedOrFetch(cacheOptions, fetchFreshData);
      const responseTime = Date.now() - startTime;

      console.log(`  ✅ Response Time: ${responseTime}ms`);
      console.log(`  📦 From Cache: ${result.fromCache}`);
      console.log(`  ⏰ Is Stale: ${result.isStale || false}`);
      console.log(`  📊 Data: ${result.data.contacts?.length || 0} contacts`);
    }

    // Test 3: Companies API Cache Tests
    console.log('\n=== Test 3: Companies API Cache Tests ===');
    for (let i = 0; i < MOCK_SEARCH_PARAMS.companies.length; i++) {
      const searchParams = MOCK_SEARCH_PARAMS.companies[i];
      const hasFilters = searchParams.toString().length > 0;
      
      console.log(`\n--- Companies Test ${i + 1} (${hasFilters ? 'With Filters' : 'No Filters'}) ---`);
      console.log('Search Params:', searchParams.toString());
      
      const cacheOptions = {
        userId: MOCK_USER.id,
        endpoint: 'companies' as const,
        searchParams,
        hasFilters
      };

      // Simulate fetch function
      const fetchFreshData = async () => {
        console.log('  🔄 Fetching fresh companies data...');
        // Simulate API delay
        await new Promise(resolve => setTimeout(resolve, 100 + Math.random() * 200));
        
        return {
          companies: [
            { id: 1, name: 'Tech Corp', industry: 'Software', size: '1000-5000' },
            { id: 2, name: 'Startup Inc', industry: 'SaaS', size: '100-500' }
          ],
          pagination: {
            total: 2,
            pages: 1,
            currentPage: 1,
            limit: 10
          },
          performance: {
            queryTime: '120ms',
            optimized: true,
            cached: false
          }
        };
      };

      const startTime = Date.now();
      const result = await cacheService.getCachedOrFetch(cacheOptions, fetchFreshData);
      const responseTime = Date.now() - startTime;

      console.log(`  ✅ Response Time: ${responseTime}ms`);
      console.log(`  📦 From Cache: ${result.fromCache}`);
      console.log(`  ⏰ Is Stale: ${result.isStale || false}`);
      console.log(`  📊 Data: ${result.data.companies?.length || 0} companies`);
    }

    // Test 4: Cache Hit Tests (should be much faster)
    console.log('\n=== Test 4: Cache Hit Tests ===');
    console.log('Testing the same queries again (should hit cache)...');
    
    for (const endpoint of ['people', 'companies'] as const) {
      const searchParams = MOCK_SEARCH_PARAMS[endpoint][0]; // Use first query
      
      const cacheOptions = {
        userId: MOCK_USER.id,
        endpoint,
        searchParams,
        hasFilters: searchParams.toString().length > 0
      };

      const fetchFreshData = async () => {
        console.log(`  🔄 This should not be called for ${endpoint} (cache hit expected)`);
        return { data: 'fresh' };
      };

      const startTime = Date.now();
      const result = await cacheService.getCachedOrFetch(cacheOptions, fetchFreshData);
      const responseTime = Date.now() - startTime;

      console.log(`  ${endpoint.toUpperCase()}:`);
      console.log(`    ⚡ Response Time: ${responseTime}ms (should be < 10ms for cache hit)`);
      console.log(`    📦 From Cache: ${result.fromCache}`);
    }

    // Test 5: Performance Metrics
    console.log('\n=== Test 5: Performance Metrics ===');
    const metrics = await getCachePerformanceMetrics();
    console.log('Performance Metrics:', metrics);

    // Test 6: Queue Statistics
    console.log('\n=== Test 6: Queue Statistics ===');
    const queueStats = await cacheService.getQueueStats();
    console.log('Queue Stats:', queueStats);

    console.log('\n✨ All tests completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    process.exit(0);
  }
}

// Run the tests
testCacheService().catch(console.error);
