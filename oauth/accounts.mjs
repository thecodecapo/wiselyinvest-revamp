// Ordinary username and password accounts for the admin, so staff need no GitHub account.
// ADMIN_USERS holds one entry per person, comma-separated: username:salt:hash.
// Make an entry with `node add-user.mjs <username>`. Passwords themselves are never stored.
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(crypto.scrypt);
const { ADMIN_USERS = '', SESSION_SECRET, GITHUB_CLIENT_SECRET } = process.env;
const users = new Map(ADMIN_USERS.split(',').map((s) => s.trim().split(':')).filter((p) => p.length === 3).map(([name, salt, hash]) => [name.toLowerCase(), { salt, hash }]));
const secret = SESSION_SECRET || GITHUB_CLIENT_SECRET;
const HOURS = 12;

export const hasAccounts = users.size > 0 && Boolean(secret);

export async function hashPassword(password, salt) {
  return (await scrypt(password.normalize('NFKC'), salt, 32)).toString('hex');
}

// The person's password hash is part of the key, so changing a password or removing a person ends their sessions.
const sign = (payload, user) => crypto.createHmac('sha256', `${secret}:${user.hash}`).update(payload).digest('base64url');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Returns a session token, or null when the username or password is wrong. */
export async function logIn(username, password) {
  if (!hasAccounts) return null;
  const name = String(username).trim().toLowerCase();
  const user = users.get(name);
  // Hash even for unknown names, so response time does not reveal which names exist.
  const hash = await hashPassword(String(password).slice(0, 200), user?.salt ?? 'none');
  if (!user || !same(hash, user.hash)) return null;
  const payload = Buffer.from(JSON.stringify({ name, exp: Date.now() + HOURS * 3600_000 })).toString('base64url');
  return `wi.${payload}.${sign(payload, user)}`;
}

/** Username of a valid session token, or null. */
export function sessionUser(token = '') {
  const [prefix, payload, signature, extra] = token.split('.');
  if (prefix !== 'wi' || !payload || !signature || extra !== undefined || !hasAccounts) return null;
  try {
    const { name, exp } = JSON.parse(Buffer.from(payload, 'base64url').toString());
    const user = users.get(name);
    return user && exp > Date.now() && same(signature, sign(payload, user)) ? name : null;
  } catch { return null; }
}
export const isSessionToken = (token = '') => token.startsWith('wi.');
