import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

/**
 * Encrypts user secrets before they reach the database.
 *
 * AES-256-GCM with a key derived from `AI_SECRET_KEY`: the ciphertext carries
 * its own IV and auth tag, so a tampered row fails to open instead of decoding
 * into garbage. Nothing here ever logs or returns the plaintext.
 */
export class SecretCipher {
  /** `null` cuando el despliegue no configuró `AI_SECRET_KEY`. */
  private readonly key: Buffer | null;

  constructor(rawKey: string) {
    // No revienta al arrancar: sin clave la app vive, y solo conectar una IA
    // responde 503 con el motivo. Un despliegue sin llaves no debe caerse.
    const material = (rawKey ?? '').trim();
    this.key = material.length >= 16 ? scryptSync(material, 'uxideoar.ai.secrets', 32) : null;
  }

  get isConfigured(): boolean {
    return this.key !== null;
  }

  private requireKey(): Buffer {
    if (!this.key) {
      throw new Error('AI_SECRET_KEY is missing or too short to encrypt user secrets.');
    }
    return this.key;
  }

  encrypt(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.requireKey(), iv);
    const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join(':');
  }

  decrypt(payload: string): string {
    const [version, ivB64, tagB64, dataB64] = payload.split(':');
    if (version !== 'v1' || !ivB64 || !tagB64 || !dataB64) {
      throw new Error('Unreadable secret payload.');
    }
    const decipher = createDecipheriv('aes-256-gcm', this.requireKey(), Buffer.from(ivB64, 'base64'));
    decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
  }
}
