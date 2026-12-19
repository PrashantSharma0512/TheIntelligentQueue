import dotenv from 'dotenv';

dotenv.config();

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  throw new Error('Missing required environment variable: DATABASE_URL');
}

const rawCorsOrigins = process.env.CORS_ORIGIN || 'http://localhost:3000';
const corsOrigins = rawCorsOrigins
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const env = {
  PORT: Number(process.env.PORT || 4000),
  CORS_ORIGINS: corsOrigins,
  DATABASE_URL: databaseUrl,
};
