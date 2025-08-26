import Redis from "ioredis";

// Upstash Redis configuration
const UPSTASH_REDIS_REST_URL = "https://peaceful-skink-35874.upstash.io";
const UPSTASH_REDIS_REST_TOKEN = "AYwiAAIjcDFiMDQzZTI2ZjNmZWU0MmFhYmI1OTNjMDllMDdhZmNkMXAxMA";

export const redisConnection = new Redis(UPSTASH_REDIS_REST_URL, {
  password: UPSTASH_REDIS_REST_TOKEN,
  maxRetriesPerRequest: 3,
  enableReadyCheck: false,
  lazyConnect: true,
});
