import { makeNeonTesting } from 'neon-testing/vitest';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

if (!process.env.NEON_API_KEY || !process.env.NEON_PROJECT_ID) {
  throw new Error('NEON_API_KEY and NEON_PROJECT_ID must be set in .env.local for integration tests.');
}

export const neonTesting = makeNeonTesting({
  apiKey: process.env.NEON_API_KEY,
  projectId: process.env.NEON_PROJECT_ID,
  parentBranchId: 'br-rough-snow-at373e14',
  autoCloseWebSockets: true,
});
