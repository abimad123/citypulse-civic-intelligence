/**
 * Runs before every test file. Provides safe, non-secret defaults so unit tests run
 * without a .env file, and points integration tests at TEST_DATABASE_URL only.
 */
import 'dotenv/config';

process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.BCRYPT_ROUNDS = '4';
process.env.AI_PROVIDER = 'disabled';
process.env.JWT_ACCESS_SECRET ??= 'test-access-secret-not-for-production-000000';
process.env.JWT_REFRESH_SECRET ??= 'test-refresh-secret-not-for-production-00000';
process.env.MEDIA_URL_SECRET ??= 'test-media-secret-not-for-production-0000000';
process.env.LOCAL_UPLOAD_DIR = './uploads-test';

if (process.env.TEST_DATABASE_URL) {
  // Never run destructive integration tests against a non-test database.
  if (!/test/i.test(new URL(process.env.TEST_DATABASE_URL).pathname)) {
    throw new Error('TEST_DATABASE_URL must point to a database whose name contains "test"');
  }
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
} else {
  process.env.DATABASE_URL = 'postgresql://unused:unused@localhost:5432/unused_test';
}
