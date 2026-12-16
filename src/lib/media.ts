// Photo storage in D1. Files are split into chunks below D1's 2 MB value limit.
const CHUNK = 1_500_000;
export const MAX_UPLOAD = 8 * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };

export async function putMedia(db: D1Database, file: File, prefix: string) {
  const ext = IMAGE_TYPES[file.type];
  if (!ext || file.size === 0 || file.size > MAX_UPLOAD) return null;
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const count = Math.ceil(bytes.length / CHUNK);
  await db.prepare('INSERT INTO media (key, content_type, size, chunks) VALUES (?,?,?,?)').bind(key, file.type, bytes.length, count).run();
  for (let i = 0; i < count; i++) {
    await db.prepare('INSERT INTO media_chunks (key, idx, data) VALUES (?,?,?)').bind(key, i, bytes.subarray(i * CHUNK, (i + 1) * CHUNK)).run();
  }
  return key;
}

export async function getMedia(db: D1Database, key: string) {
  const meta = await db.prepare('SELECT content_type, size, chunks FROM media WHERE key = ?').bind(key).first<{ content_type: string; size: number; chunks: number }>();
  if (!meta) return null;
  const { results } = await db.prepare('SELECT data FROM media_chunks WHERE key = ? ORDER BY idx').bind(key).all<{ data: ArrayBuffer | number[] }>();
  const out = new Uint8Array(meta.size);
  let off = 0;
  for (const r of results) {
    const part = r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : Uint8Array.from(r.data as number[]);
    out.set(part, off);
    off += part.length;
  }
  return { body: out, contentType: meta.content_type };
}

export async function deleteMedia(db: D1Database, key: string) {
  await db.batch([
    db.prepare('DELETE FROM media_chunks WHERE key = ?').bind(key),
    db.prepare('DELETE FROM media WHERE key = ?').bind(key),
  ]);
}

/** True for photos stored by us (not external links or files in /public). */
export function isStoredKey(src: string) {
  return !!src && !/^https?:\/\//.test(src) && !src.startsWith('/');
}
