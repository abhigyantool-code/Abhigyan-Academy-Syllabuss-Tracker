import { describe, it, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isStagingPocketBaseUrl, assertStagingEnvironment } from '../../lib/staging-guard';
import { getPbClient, resetPbClient } from '../../lib/pb';

describe('[UNIT] Fail-Closed Staging Guard & PocketBase Client Recovery (Contract A)', () => {
  const originalPbUrl = process.env.POCKETBASE_URL;
  const originalAllowProd = process.env.ALLOW_PRODUCTION_POCKETBASE;

  afterEach(() => {
    if (originalPbUrl === undefined) {
      delete process.env.POCKETBASE_URL;
    } else {
      process.env.POCKETBASE_URL = originalPbUrl;
    }
    if (originalAllowProd === undefined) {
      delete process.env.ALLOW_PRODUCTION_POCKETBASE;
    } else {
      process.env.ALLOW_PRODUCTION_POCKETBASE = originalAllowProd;
    }
    resetPbClient();
  });

  it('[UNIT] isStagingPocketBaseUrl accepts only 127.0.0.1:8090 and localhost:8090', () => {
    assert.equal(isStagingPocketBaseUrl('http://127.0.0.1:8090'), true);
    assert.equal(isStagingPocketBaseUrl('http://localhost:8090'), true);
    assert.equal(isStagingPocketBaseUrl('http://127.0.0.1:8090/'), true);

    // Rejects missing, production, wrong ports, and other hosts
    assert.equal(isStagingPocketBaseUrl(''), false);
    assert.equal(isStagingPocketBaseUrl('   '), false);
    assert.equal(isStagingPocketBaseUrl('not-a-url'), false);
    assert.equal(isStagingPocketBaseUrl('https://stracker.abhigyanintelligence.cloud'), false);
    assert.equal(isStagingPocketBaseUrl('https://stracker.abhigyanintelligence.cloud:8090'), false);
    assert.equal(isStagingPocketBaseUrl('http://127.0.0.1:8091'), false);
    assert.equal(isStagingPocketBaseUrl('http://localhost:3005'), false);
    assert.equal(isStagingPocketBaseUrl('http://192.168.1.10:8090'), false);
  });

  it('[UNIT] assertStagingEnvironment passes on local staging URLs and strips trailing /_/', () => {
    assert.equal(assertStagingEnvironment('http://127.0.0.1:8090'), 'http://127.0.0.1:8090');
    assert.equal(assertStagingEnvironment('http://localhost:8090/'), 'http://localhost:8090');
    assert.equal(assertStagingEnvironment('http://127.0.0.1:8090/_/'), 'http://127.0.0.1:8090');
  });

  it('[UNIT] assertStagingEnvironment fails closed on missing or production URLs', () => {
    assert.throws(() => assertStagingEnvironment(''), /STAGING GUARD ABORT/);
    assert.throws(() => assertStagingEnvironment('   '), /STAGING GUARD ABORT/);
    assert.throws(
      () => assertStagingEnvironment('https://stracker.abhigyanintelligence.cloud'),
      /STAGING GUARD ABORT/
    );
    assert.throws(() => assertStagingEnvironment('http://127.0.0.1:9999'), /STAGING GUARD ABORT/);
  });

  it('[UNIT] pb.ts contains no hardcoded production URL fallback', () => {
    const pbSource = fs.readFileSync(path.resolve(process.cwd(), 'src/lib/pb.ts'), 'utf8');
    assert.equal(pbSource.includes('abhigyanintelligence.cloud'), false);
    assert.equal(pbSource.includes('assertStagingEnvironment'), true);
    assert.equal(pbSource.includes('resetPbClient'), true);
  });

  it('[UNIT] getPbClient fails closed when POCKETBASE_URL is empty or non-staging', async () => {
    delete process.env.ALLOW_PRODUCTION_POCKETBASE;
    resetPbClient();

    process.env.POCKETBASE_URL = '   ';
    await assert.rejects(() => getPbClient(), /POCKETBASE_URL is missing or empty/);

    process.env.POCKETBASE_URL = 'https://stracker.abhigyanintelligence.cloud';
    await assert.rejects(() => getPbClient(), /STAGING GUARD ABORT/);
  });
});
