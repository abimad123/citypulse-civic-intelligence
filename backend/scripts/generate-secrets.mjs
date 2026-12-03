// Prints freshly generated random secrets for your local .env file.
// Usage: npm run secrets:generate
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const gen = () => randomBytes(48).toString('base64url');
const vals = {
  JWT_ACCESS_SECRET: gen(),
  JWT_REFRESH_SECRET: gen(),
  MEDIA_URL_SECRET: gen(),
};

if (process.argv.includes('--write')) {
  const file = '.env';
  let data = readFileSync(file, 'utf8');
  for (const [key, val] of Object.entries(vals)) {
    const re = new RegExp(`^${key}=.*$`, 'm');
    if (!re.test(data)) throw new Error(`Missing ${key} in ${file}`);
    data = data.replace(re, `${key}=${val}`);
  }
  writeFileSync(file, data);
  console.log(`Wrote fresh local secrets to ${file}`);
} else {
  for (const [key, val] of Object.entries(vals)) console.log(`${key}=${val}`);
}
