import bcrypt from 'bcryptjs';
import { env } from '../../config/env.js';

// bcryptjs is a pure-JS implementation of the bcrypt algorithm (no native build step,
// which keeps installs reliable on Apple Silicon and CI).
export const hashPassword = (plain: string): Promise<string> => bcrypt.hash(plain, env.BCRYPT_ROUNDS);
export const verifyPassword = (plain: string, hash: string): Promise<boolean> => bcrypt.compare(plain, hash);

// Equalises response timing when the email does not exist (user-enumeration mitigation).
let dummyHash: string | undefined;
export async function burnPasswordCheck(plain: string): Promise<void> {
  dummyHash ??= await bcrypt.hash('citypulse-timing-equaliser', env.BCRYPT_ROUNDS);
  await bcrypt.compare(plain, dummyHash);
}
