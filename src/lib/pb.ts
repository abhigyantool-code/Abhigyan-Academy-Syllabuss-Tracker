import PocketBase from 'pocketbase';
import { assertStagingEnvironment } from './staging-guard';

// Auto-load .env.local in script or dev environments if PocketBase URL or credentials are missing
if (!process.env.POCKETBASE_URL || !process.env.PB_ADMIN_PASSWORD) {
  try {
    const proc = process as unknown as { loadEnvFile?: (path?: string) => void };
    if (typeof proc.loadEnvFile === 'function') {
      proc.loadEnvFile('.env.local');
    }
  } catch {
    // Ignore missing .env.local
  }
}

function normalizePbUrl(raw: string): string {
  return raw.trim().replace(/\/_\/?$/, '').replace(/\/+$/, '');
}

const PB_URL = normalizePbUrl(process.env.POCKETBASE_URL || '');

let pbInstance: PocketBase | null = null;
let authPromise: Promise<PocketBase> | null = null;

/**
 * Clears the cached PocketBase client and authStore so the next request
 * re-initializes and re-authenticates cleanly (e.g. after a PocketBase restart).
 */
export function resetPbClient(): void {
  if (pbInstance) {
    try {
      pbInstance.authStore.clear();
    } catch {
      // ignore authStore cleanup failures
    }
  }
  pbInstance = null;
  authPromise = null;
}

function resolveVerifiedPbUrl(): string {
  if (!process.env.POCKETBASE_URL) {
    try {
      const proc = process as unknown as { loadEnvFile?: (path?: string) => void };
      if (typeof proc.loadEnvFile === 'function') {
        proc.loadEnvFile('.env.local');
      }
    } catch {
      // ignore missing .env.local
    }
  }

  const rawUrl = process.env.POCKETBASE_URL || PB_URL;
  if (!rawUrl || !rawUrl.trim()) {
    throw new Error(
      'PocketBase configuration error: POCKETBASE_URL is missing or empty. Refusing to initialize client fail-closed.'
    );
  }

  const normalized = normalizePbUrl(rawUrl);

  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_PRODUCTION_POCKETBASE === 'true') {
    try {
      new URL(normalized);
    } catch {
      throw new Error(`PocketBase configuration error: Invalid POCKETBASE_URL "${normalized}".`);
    }
    return normalized;
  }

  return assertStagingEnvironment(normalized);
}

/**
 * Returns a singleton authenticated PocketBase client instance for server-side operations.
 * Auto-cancellation is disabled for multi-request Node.js server environments.
 * Enforces fail-closed URL configuration and staging safety guard unless explicitly permitted.
 */
export async function getPbClient(): Promise<PocketBase> {
  const verifiedUrl = resolveVerifiedPbUrl();

  if (pbInstance && pbInstance.baseURL !== verifiedUrl) {
    resetPbClient();
  }

  if (pbInstance && pbInstance.authStore.isValid) {
    return pbInstance;
  }

  if (authPromise) {
    return authPromise;
  }

  authPromise = (async () => {
    try {
      if (!pbInstance) {
        pbInstance = new PocketBase(verifiedUrl);
        pbInstance.autoCancellation(false);
        // Resilient fetch wrapper with retry, backoff, and restart recovery
        pbInstance.beforeSend = (url, options) => {
          options.fetch = async (reqUrl: RequestInfo | URL, reqOpts?: RequestInit) => {
            let lastError: unknown;
            for (let attempt = 1; attempt <= 3; attempt++) {
              try {
                const res = await fetch(reqUrl, reqOpts);
                if (res.status === 401 || res.status === 403) {
                  // Superuser auth rejected (e.g., PocketBase restarted or token invalidated):
                  // clear cached client/authStore so next call re-authenticates cleanly.
                  resetPbClient();
                }
                return res;
              } catch (err: unknown) {
                lastError = err;
                if (attempt < 3) {
                  await new Promise((r) => setTimeout(r, attempt * 250));
                }
              }
            }
            // Repeated network/connection errors: clear cached client so subsequent requests recover cleanly
            resetPbClient();
            throw lastError;
          };
          return { url, options };
        };
      }

      if (!pbInstance.authStore.isValid) {
        const adminEmail = process.env.PB_ADMIN_EMAIL;
        const adminPassword = process.env.PB_ADMIN_PASSWORD;
        if (!adminEmail || !adminPassword) {
          throw new Error(
            'PocketBase credentials missing: please set PB_ADMIN_EMAIL and PB_ADMIN_PASSWORD in environment.'
          );
        }
        await pbInstance.collection('_superusers').authWithPassword(adminEmail, adminPassword);
      }

      return pbInstance;
    } catch (err) {
      resetPbClient();
      throw err;
    } finally {
      authPromise = null;
    }
  })();

  return authPromise;
}

export async function validateActiveTeacher(teacherId: string): Promise<boolean> {
  if (!teacherId || !/^[a-zA-Z0-9_-]{1,64}$/.test(teacherId)) return false;
  try {
    const pb = await getPbClient();
    const teacher = await pb.collection('teachers').getOne(teacherId);
    return Boolean(teacher && teacher.active === true);
  } catch {
    return false;
  }
}

export { PB_URL };
