import { getPbClient } from './pb';

export interface AuditParams {
  actorLabel?: string;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
}

const SENSITIVE_EXACT_KEYS = new Set([
  'pin',
  'pinhash',
  'password',
  'newpin',
  'currentpin',
  'temporarypin',
  'temppin',
  'oldpin',
  'token',
  'secret',
  'adminpassword',
  'masterpassword',
  'sessionsecret',
]);

function isSensitiveAuditKey(key: string): boolean {
  const normalized = key.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
  if (SENSITIVE_EXACT_KEYS.has(normalized)) {
    return true;
  }
  if (normalized === 'mustchangepin') {
    return false;
  }
  return (
    /(?:^|_)pin(?:_hash)?$/i.test(key) ||
    /(?:^|_)password$/i.test(key) ||
    /(?:^|_)token$/i.test(key) ||
    /(?:^|_)secret$/i.test(key) ||
    /(?:Password|Token|Secret)$/.test(key)
  );
}

/**
 * Recursively redacts sensitive credential fields (PINs, hashes, passwords, tokens, secrets)
 * from audit payload snapshots before persistence or display.
 */
export function redactAuditPayload<T>(value: T, seen = new WeakSet<object>()): T {
  if (value === null || value === undefined) {
    return value;
  }

  if (typeof value !== 'object') {
    return value;
  }

  if (value instanceof Date) {
    return value.toISOString() as unknown as T;
  }

  if (seen.has(value as object)) {
    return '[Circular]' as unknown as T;
  }
  seen.add(value as object);

  if (Array.isArray(value)) {
    return value.map((item) => redactAuditPayload(item, seen)) as unknown as T;
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (isSensitiveAuditKey(key)) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = redactAuditPayload(val, seen);
    }
  }
  return sanitized as T;
}

export async function logAudit({
  actorLabel = 'Admin',
  action,
  entity,
  entityId = null,
  before = null,
  after = null,
}: AuditParams) {
  try {
    const pb = await getPbClient();
    const safeBefore = before ? redactAuditPayload(before) : null;
    const safeAfter = after ? redactAuditPayload(after) : null;

    await pb.collection('audit_log').create({
      actor_label: actorLabel,
      action,
      entity,
      entity_id: entityId || '',
      before: safeBefore,
      after: safeAfter,
    });
  } catch (error) {
    console.error('Failed to write audit log to PocketBase:', error);
  }
}
