import { generateKeyPairSync, sign } from 'node:crypto';
import { verifyRenderLease } from './render-lease.verifier';

const makeSignedToken = (
  privateKey: ReturnType<typeof generateKeyPairSync>['privateKey'],
  payload: Record<string, unknown>,
): string => {
  const header = Buffer.from(
    JSON.stringify({ alg: 'EdDSA', typ: 'JWT' }),
  ).toString('base64url');
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = sign(null, Buffer.from(`${header}.${body}`), privateKey).toString(
    'base64url',
  );
  return `${header}.${body}.${sig}`;
};

describe('verifyRenderLease', () => {
  const { privateKey, publicKey } = generateKeyPairSync('ed25519');
  const publicKeyPem = publicKey
    .export({ type: 'spki', format: 'pem' })
    .toString();
  const now = Math.floor(Date.now() / 1000);

  it('accepts a valid cloud-signed Render Lease', () => {
    const token = makeSignedToken(privateKey, {
      iss: 'uxideoar-cloud',
      jobId: 'job-1',
      deviceId: 'dev-1',
      ownerId: 10,
      maxHeight: 2160,
      watermarkRequired: false,
      allowedProfiles: ['worker', 'motion'],
      bundleSha256: 'hash-abc',
      iat: now - 10,
      exp: now + 600,
    });

    const verified = verifyRenderLease({
      token,
      publicKeyPem,
      expectedDeviceId: 'dev-1',
      expectedBundleSha256: 'hash-abc',
      nowSec: now,
    });
    expect(verified.jobId).toBe('job-1');
  });

  it('rejects expired leases, wrong deviceId, and tampered bundleSha256', () => {
    const expired = makeSignedToken(privateKey, {
      iss: 'uxideoar-cloud',
      jobId: 'job-1',
      deviceId: 'dev-1',
      ownerId: 10,
      maxHeight: 2160,
      watermarkRequired: false,
      allowedProfiles: ['worker'],
      bundleSha256: 'hash-abc',
      iat: now - 1000,
      exp: now - 10,
    });
    expect(() =>
      verifyRenderLease({
        token: expired,
        publicKeyPem,
        expectedDeviceId: 'dev-1',
        expectedBundleSha256: 'hash-abc',
        nowSec: now,
      }),
    ).toThrow(/expirado/i);

    const valid = makeSignedToken(privateKey, {
      iss: 'uxideoar-cloud',
      jobId: 'job-1',
      deviceId: 'dev-1',
      ownerId: 10,
      maxHeight: 2160,
      watermarkRequired: false,
      allowedProfiles: ['worker'],
      bundleSha256: 'hash-abc',
      iat: now - 10,
      exp: now + 600,
    });
    expect(() =>
      verifyRenderLease({
        token: valid,
        publicKeyPem,
        expectedDeviceId: 'other-device',
        expectedBundleSha256: 'hash-abc',
        nowSec: now,
      }),
    ).toThrow(/otro dispositivo/i);

    expect(() =>
      verifyRenderLease({
        token: valid,
        publicKeyPem,
        expectedDeviceId: 'dev-1',
        expectedBundleSha256: 'tampered-hash',
        nowSec: now,
      }),
    ).toThrow(/alterado/i);
  });
});
