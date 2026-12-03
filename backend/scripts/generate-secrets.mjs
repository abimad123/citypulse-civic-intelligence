// Prints freshly generated random secrets for your local .env file.
// Usage: npm run secrets:generate
import { randomBytes } from 'node:crypto';

const gen = () => randomBytes(48).toString('base64url');
console.log(`JWT_ACCESS_SECRET=${gen()}`);
console.log(`JWT_REFRESH_SECRET=${gen()}`);
console.log(`MEDIA_URL_SECRET=${gen()}`);
