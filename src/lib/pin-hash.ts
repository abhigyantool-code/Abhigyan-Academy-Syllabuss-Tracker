import crypto from 'node:crypto';
import { safeCompare } from './rate-limit';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS: crypto.ScryptOptions = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024,
};

/**
 * Hashes a numeric PIN or password using Node.js scrypt with a unique random salt.
 * Returns format: scrypt$<salt_hex>$<derived_key_hex>
 */
export async function hashPin(pin: string): Promise<string> {
  if (!pin || typeof pin !== 'string') {
    throw new Error('PIN must be a non-empty string.');
  }

  const salt = crypto.randomBytes(16).toString('hex');

  return new Promise((resolve, reject) => {
    crypto.scrypt(pin.trim(), salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Synchronous version of hashPin for scripts or batch migrations.
 */
export function hashPinSync(pin: string): string {
  if (!pin || typeof pin !== 'string') {
    throw new Error('PIN must be a non-empty string.');
  }
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = crypto.scryptSync(pin.trim(), salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  return `scrypt$${salt}$${derivedKey.toString('hex')}`;
}

/**
 * Marks a scrypt PIN hash as a temporary credential requiring rotation on next login.
 * Format: scrypt$<salt_hex>$<derived_key_hex>$temp
 */
export function markHashAsTemporary(storedHash: string): string {
  if (!storedHash || typeof storedHash !== 'string' || !storedHash.startsWith('scrypt$')) {
    return storedHash;
  }
  return storedHash.endsWith('$temp') ? storedHash : `${storedHash}$temp`;
}

/**
 * Checks whether a stored scrypt hash is flagged as a temporary PIN.
 */
export function isTemporaryPinHash(storedHash?: string | null): boolean {
  return Boolean(
    storedHash &&
      typeof storedHash === 'string' &&
      storedHash.startsWith('scrypt$') &&
      storedHash.endsWith('$temp')
  );
}

/**
 * Verifies a candidate PIN against a stored scrypt hash in constant time.
 */
export async function verifyPinHash(pin: string, storedHash: string): Promise<boolean> {
  if (!pin || !storedHash || typeof pin !== 'string' || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split('$');
  const isValidFormat =
    parts[0] === 'scrypt' && (parts.length === 3 || (parts.length === 4 && parts[3] === 'temp'));
  if (!isValidFormat) {
    return false;
  }

  const [, salt, expectedHashHex] = parts;
  if (!salt || !expectedHashHex) {
    return false;
  }

  return new Promise((resolve) => {
    crypto.scrypt(pin.trim(), salt, SCRYPT_KEYLEN, SCRYPT_PARAMS, (err, derivedKey) => {
      if (err) {
        resolve(false);
        return;
      }

      const expectedBuf = Buffer.from(expectedHashHex, 'hex');
      if (derivedKey.length !== expectedBuf.length) {
        resolve(false);
        return;
      }

      resolve(crypto.timingSafeEqual(derivedKey, expectedBuf));
    });
  });
}

/**
 * Synchronous version of verifyPinHash for scripts and offline validation.
 */
export function verifyPinHashSync(pin: string, storedHash: string): boolean {
  if (!pin || !storedHash || typeof pin !== 'string' || typeof storedHash !== 'string') {
    return false;
  }

  const parts = storedHash.split('$');
  const isValidFormat =
    parts[0] === 'scrypt' && (parts.length === 3 || (parts.length === 4 && parts[3] === 'temp'));
  if (!isValidFormat) {
    return false;
  }

  const [, salt, expectedHashHex] = parts;
  if (!salt || !expectedHashHex) {
    return false;
  }

  try {
    const derivedKey = crypto.scryptSync(pin.trim(), salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
    const expectedBuf = Buffer.from(expectedHashHex, 'hex');
    if (derivedKey.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedKey, expectedBuf);
  } catch {
    return false;
  }
}

/**
 * Dual verification:
 * 1. If storedHash is present, verifies using scrypt constant-time check.
 * 2. If storedHash is absent/null, falls back to storedPlaintext using timing-safe safeCompare.
 * 3. Returns { valid: boolean, needsMigration: boolean, isTemporary: boolean } so callers can auto-upgrade credentials and enforce temporary PIN rotation.
 */
export async function verifyPinDual(
  pin: string,
  storedHash?: string | null,
  storedPlaintext?: string | null
): Promise<{ valid: boolean; needsMigration: boolean; isTemporary?: boolean }> {
  if (!pin || typeof pin !== 'string') {
    return { valid: false, needsMigration: false, isTemporary: false };
  }

  const trimmedPin = pin.trim();

  // If hash is available, verify against hash
  if (storedHash && typeof storedHash === 'string' && storedHash.startsWith('scrypt$')) {
    const matches = await verifyPinHash(trimmedPin, storedHash);
    return {
      valid: matches,
      needsMigration: false,
      isTemporary: matches && isTemporaryPinHash(storedHash),
    };
  }

  // Fallback to plaintext PIN with constant-time comparison
  if (storedPlaintext && typeof storedPlaintext === 'string') {
    const matches = safeCompare(trimmedPin, storedPlaintext.trim());
    return { valid: matches, needsMigration: matches, isTemporary: false };
  }

  return { valid: false, needsMigration: false, isTemporary: false };
}

const TRIVIAL_4_DIGIT_PINS = new Set([
  '0000', '1111', '2222', '3333', '4444',
  '5555', '6666', '7777', '8888', '9999',
  '0123', '1234', '2345', '3456', '4567',
  '5678', '6789', '9876', '8765', '7654',
  '6543', '5432', '4321', '3210',
]);

/**
 * Generates a cryptographically secure random 4-digit numeric temporary PIN.
 * Eliminates shared default PIN vulnerability by ensuring new accounts receive unique credentials.
 * Avoids trivial sequences (e.g., 0000, 1111, 1234).
 */
export function generateTemporaryPin(): string {
  for (let attempt = 0; attempt < 32; attempt++) {
    const candidate = crypto.randomInt(1000, 10000).toString();
    if (!TRIVIAL_4_DIGIT_PINS.has(candidate)) {
      return candidate;
    }
  }
  return crypto.randomInt(1000, 10000).toString();
}
