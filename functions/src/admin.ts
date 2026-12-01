import { createHash } from 'node:crypto';

/**
 * The admin portal (Hosting /admin) edits the remote settings, starting with the shop's
 * boards. Only the Google Cloud project's Owners may use it: each call checks the project's
 * IAM policy, so there is no separate admin list to keep (add or remove an Owner in the
 * console and the portal follows within a few minutes).
 */

/** Emails of the project's Owners (users only: groups and service accounts can't sign in). */
export function ownersFromPolicy(policy: unknown): string[] {
  const bindings = (policy as { bindings?: { role?: string; members?: string[] }[] } | null)?.bindings ?? [];
  return bindings
    .filter((b) => b.role === 'roles/owner')
    .flatMap((b) => b.members ?? [])
    .filter((m) => m.startsWith('user:'))
    .map((m) => m.slice('user:'.length).toLowerCase());
}

/** Image types the app can draw as textures, recognised by their first bytes. */
export function imageKind(data: Buffer): { ext: 'png' | 'jpg' | 'webp'; contentType: string } | null {
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', contentType: 'image/png' };
  }
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { ext: 'jpg', contentType: 'image/jpeg' };
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    return { ext: 'webp', contentType: 'image/webp' };
  }
  return null;
}

/** Largest texture upload. Textures are drawn small; big files only slow the app's download. */
export const MAX_TEXTURE_BYTES = 1_500_000;

/** Where an uploaded texture is stored: named by its content, so re-uploading reuses it. */
export function texturePath(data: Buffer, ext: string): string {
  return `textures/${createHash('sha256').update(data).digest('hex').slice(0, 24)}.${ext}`;
}

/** A public download link for a Storage file (Firebase download token; no rules needed). */
export function downloadUrl(bucket: string, path: string, token: string, emulatorHost?: string): string {
  const base = emulatorHost ? `http://${emulatorHost}` : 'https://firebasestorage.googleapis.com';
  return `${base}/v0/b/${bucket}/o/${encodeURIComponent(path)}?alt=media&token=${token}`;
}
