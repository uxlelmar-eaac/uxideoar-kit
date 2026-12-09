import { createPublicKey, verify } from 'node:crypto';

export interface VerifiedRenderLease {
  readonly iss: 'uxideoar-cloud';
  readonly jobId: string;
  readonly deviceId: string;
  readonly ownerId: number;
  readonly maxHeight: number;
  readonly watermarkRequired: boolean;
  readonly allowedProfiles: readonly string[];
  readonly bundleSha256: string;
  readonly iat: number;
  readonly exp: number;
}

/**
 * Verifies an Ed25519 Render Lease issued by the Uxideoar cloud before the
 * local worker is allowed to run ffmpeg or any sidecar.
 */
export const verifyRenderLease = (params: {
  readonly token: string;
  readonly publicKeyPem: string;
  readonly expectedDeviceId: string;
  readonly expectedBundleSha256: string;
  readonly nowSec?: number;
}): VerifiedRenderLease => {
  const parts = params.token.split('.');
  if (parts.length !== 3) {
    throw new Error('Render lease con formato inválido.');
  }
  const [header, encodedPayload, encodedSig] = parts;
  const publicKey = createPublicKey(params.publicKeyPem);
  const ok = verify(
    null,
    Buffer.from(`${header}.${encodedPayload}`, 'utf8'),
    publicKey,
    Buffer.from(encodedSig, 'base64url'),
  );
  if (!ok) {
    throw new Error('Firma criptográfica del Render Lease inválida.');
  }

  const payload = JSON.parse(
    Buffer.from(encodedPayload, 'base64url').toString('utf8'),
  ) as VerifiedRenderLease;

  if (payload.iss !== 'uxideoar-cloud') {
    throw new Error('Emisor de Render Lease no autorizado.');
  }
  const now = params.nowSec ?? Math.floor(Date.now() / 1000);
  if (payload.exp <= now) {
    throw new Error(
      'El Render Lease ha expirado; solicita uno nuevo a la nube.',
    );
  }
  if (payload.deviceId !== params.expectedDeviceId) {
    throw new Error('El Render Lease pertenece a otro dispositivo Kit.');
  }
  if (payload.bundleSha256 !== params.expectedBundleSha256) {
    throw new Error('El bundle de render fue alterado (checksum no coincide).');
  }
  return payload;
};
