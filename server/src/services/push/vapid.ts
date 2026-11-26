import crypto from 'node:crypto';

/**
 * Whether a VAPID public key belongs to the private key: the public key is
 * the P-256 point derived from it. Two halves of different pairs sign
 * messages no push service will accept, with no other sign anything is wrong.
 */
export function vapidPairMatches(publicKey: string, privateKey: string): boolean {
  try {
    const ecdh = crypto.createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    return ecdh.getPublicKey().toString('base64url') === publicKey;
  } catch {
    return false;
  }
}
