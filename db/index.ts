import { drizzle } from 'drizzle-orm/neon-http';
import { neon } from '@neondatabase/serverless';
import * as schema from './schema.ts';

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not defined in environment variables.');
}

const sql = neon(process.env.DATABASE_URL);
export const db = drizzle({ client: sql, schema });
export type DbClient = typeof db;
