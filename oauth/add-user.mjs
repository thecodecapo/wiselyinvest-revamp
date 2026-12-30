// Prints an ADMIN_USERS entry. Usage: node add-user.mjs <username> [password]
import crypto from 'node:crypto';
import { hashPassword } from './accounts.mjs';

const [username, password = crypto.randomBytes(12).toString('base64url')] = process.argv.slice(2);
if (!username || /[:,\s]/.test(username)) {
  console.error('Usage: node add-user.mjs <username> [password]   (no spaces, colons or commas in the username)');
  process.exit(1);
}
const salt = crypto.randomBytes(16).toString('hex');
console.log(`Password (give this to the person): ${password}`);
console.log(`ADMIN_USERS entry (set on the server): ${username.toLowerCase()}:${salt}:${await hashPassword(password, salt)}`);
