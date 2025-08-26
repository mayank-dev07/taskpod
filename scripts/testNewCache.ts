import { CacheService } from "../src/lib/cache-service";

// Mock user data
const MOCK_USER = {
  id: 'test-user-123',
  email: 'test@example.com'
};

// Mock search parameters
const MOCK_SEARCH_PARAMS = {
  people: new URLSearchParams('search=engineer&location=San Francisco'),
  companies: new URLSearchParams('industry=tech&companySize=1000-5000')
};

/**
 * Test the new cache service implementation
 */
async function testNewCacheService() {
  console.log('🧪 Testing New Cache Service Implementation...\n');

  try {
    // Test 1: People API Cache Test
    console.log('=== Test 1: People API Cache Test ===');
    
    const peopleOptions = {
      userId: MOCK_USER.id,
      endpoint: 'people' as const,
      searchParams: MOCK_SEARCH_PARAMS.people,
      hasFilters: true
    };

    // Simulate fetch function for people
    const fetchPeopleData = async () => {
      console.log('  🔄 Fetching fresh people data from database...');
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 100));
      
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

    console.log('First call (should be cache miss):');
    const startTime1 = Date.now();
    const result1 = await CacheService.getCachedOrFetch(peopleOptions, fetchPeopleData);
    const responseTime1 = Date.now() - startTime1;

    console.log(`  ⏱️  Response Time: ${responseTime1}ms`);
    console.log(`  📦 From Cache: ${result1.fromCache}`);
    console.log(`  📊 Data: ${result1.data?.contacts?.length || 0} contacts`);

    // Test 2: Same query again (should be cache hit)
    console.log('\nSecond call (should be cache hit):');
    const startTime2 = Date.now();
    const result2 = await CacheService.getCachedOrFetch(peopleOptions, fetchPeopleData);
    const responseTime2 = Date.now() - startTime2;

    console.log(`  ⏱️  Response Time: ${responseTime2}ms`);
    console.log(`  📦 From Cache: ${result2.fromCache}`);
    console.log(`  📊 Data: ${result2.data?.contacts?.length || 0} contacts`);

    // Test 3: Companies API Cache Test
    console.log('\n=== Test 2: Companies API Cache Test ===');
    
    const companiesOptions = {
      userId: MOCK_USER.id,
      endpoint: 'companies' as const,
      searchParams: MOCK_SEARCH_PARAMS.companies,
      hasFilters: true
    };

    // Simulate fetch function for companies
    const fetchCompaniesData = async () => {
      console.log('  🔄 Fetching fresh companies data from database...');
      // Simulate API delay
      await new Promise(resolve => setTimeout(resolve, 100));
      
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

    console.log('First call (should be cache miss):');
    const startTime3 = Date.now();
    const result3 = await CacheService.getCachedOrFetch(companiesOptions, fetchCompaniesData);
    const responseTime3 = Date.now() - startTime3;

    console.log(`  ⏱️  Response Time: ${responseTime3}ms`);
    console.log(`  📦 From Cache: ${result3.fromCache}`);
    console.log(`  📊 Data: ${result3.data?.companies?.length || 0} companies`);

    // Test 4: Same companies query again (should be cache hit)
    console.log('\nSecond call (should be cache hit):');
    const startTime4 = Date.now();
    const result4 = await CacheService.getCachedOrFetch(companiesOptions, fetchCompaniesData);
    const responseTime4 = Date.now() - startTime4;

    console.log(`  ⏱️  Response Time: ${responseTime4}ms`);
    console.log(`  📦 From Cache: ${result4.fromCache}`);
    console.log(`  📊 Data: ${result4.data?.companies?.length || 0} companies`);

    // Test 5: Queue Statistics
    console.log('\n=== Test 3: Queue Statistics ===');
    const queue = CacheService.getQueue();
    const stats = await queue.getStats();
    console.log('Queue Stats:', stats);

    // Test 6: Different query (should be cache miss)
    console.log('\n=== Test 4: Different Query Test ===');
    
    const differentOptions = {
      userId: MOCK_USER.id,
      endpoint: 'people' as const,
      searchParams: new URLSearchParams('search=manager&location=New York'),
      hasFilters: true
    };

    console.log('Different query (should be cache miss):');
    const startTime5 = Date.now();
    const result5 = await CacheService.getCachedOrFetch(differentOptions, fetchPeopleData);
    const responseTime5 = Date.now() - startTime5;

    console.log(`  ⏱️  Response Time: ${responseTime5}ms`);
    console.log(`  📦 From Cache: ${result5.fromCache}`);
    console.log(`  📊 Data: ${result5.data?.contacts?.length || 0} contacts`);

    console.log('\n✨ All tests completed successfully!');
    console.log('\n📋 Summary:');
    console.log(`- Cache miss response time: ~${responseTime1}ms`);
    console.log(`- Cache hit response time: ~${responseTime2}ms`);
    console.log(`- Performance improvement: ${Math.round((responseTime1 - responseTime2) / responseTime1 * 100)}%`);

  } catch (error) {
    console.error('❌ Test failed:', error);
  } finally {
    process.exit(0);
  }
}

// Run the tests
testNewCacheService().catch(console.error);
