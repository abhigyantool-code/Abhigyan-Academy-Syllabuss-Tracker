/**
 * Fail-closed staging environment guard for PocketBase operations.
 * Ensures server runtimes, QA scripts, and mutation helpers only talk to local
 * PocketBase staging (127.0.0.1:8090 or localhost:8090) unless explicitly
 * overridden in a controlled production deployment.
 */

function loadEnvLocalSafely(): void {
  try {
    const proc = process as unknown as { loadEnvFile?: (path?: string) => void };
    if (typeof proc.loadEnvFile === 'function') {
      proc.loadEnvFile('.env.local');
    }
  } catch {
    // Ignore missing or unreadable .env.local when env vars are supplied externally
  }
}

/**
 * Returns true iff `url` parses cleanly and targets local PocketBase on port 8090
 * (`127.0.0.1:8090` or `localhost:8090`).
 */
export function isStagingPocketBaseUrl(url: string): boolean {
  if (!url || typeof url !== 'string') {
    return false;
  }

  const trimmed = url.trim();
  if (!trimmed) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    const isHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    const isLocalHost = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    const isStagingPort = parsed.port === '8090';
    return isHttp && isLocalHost && isStagingPort;
  } catch {
    return false;
  }
}

/**
 * Verifies that PocketBase target URL resolves to local staging (`127.0.0.1:8090` or `localhost:8090`).
 * If `url` is omitted and `process.env.POCKETBASE_URL` is unset, safely attempts `process.loadEnvFile('.env.local')`.
 * Throws an explicit fail-closed Error if the resolved URL is missing or not a staging PocketBase URL.
 */
export function assertStagingEnvironment(url?: string): string {
  let resolved = url !== undefined ? url : process.env.POCKETBASE_URL || '';

  if (url === undefined && !resolved) {
    loadEnvLocalSafely();
    resolved = process.env.POCKETBASE_URL || '';
  }

  const normalized = typeof resolved === 'string'
    ? resolved.trim().replace(/\/_\/?$/, '').replace(/\/+$/, '')
    : '';

  if (!isStagingPocketBaseUrl(normalized)) {
    throw new Error(
      `STAGING GUARD ABORT: Refusing PocketBase operation against non-staging URL "${normalized || '<empty>'}". Expected http://127.0.0.1:8090 or http://localhost:8090.`
    );
  }

  return normalized;
}
