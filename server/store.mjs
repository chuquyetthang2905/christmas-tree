// Lưu danh sách ảnh trong /data/photos.json (ghi nguyên tử) và file trong /data/photos/.
import { randomBytes } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const ID_RE = /^[a-f0-9]{32}$/;

export function sanitizeMessage(input) {
  if (typeof input !== 'string') return '';
  return input
    .normalize('NFC')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, 300);
}

export async function createStore(dataDir) {
  const photosDir = join(dataDir, 'photos');
  const indexFile = join(dataDir, 'photos.json');
  await mkdir(photosDir, { recursive: true, mode: 0o750 });

  let items = [];
  try {
    const parsed = JSON.parse(await readFile(indexFile, 'utf8'));
    if (Array.isArray(parsed)) items = parsed.filter((p) => p && ID_RE.test(p.id));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('Không đọc được photos.json, bắt đầu rỗng:', e.message);
  }

  // Hàng đợi ghi tuần tự để tránh ghi chồng
  let chain = Promise.resolve();
  const persist = () => {
    chain = chain.then(async () => {
      const tmp = `${indexFile}.${randomBytes(4).toString('hex')}.tmp`;
      await writeFile(tmp, JSON.stringify(items), { mode: 0o640 });
      await rename(tmp, indexFile);
    });
    return chain;
  };

  const filePath = (id, size) => join(photosDir, `${id}${size === 'thumb' ? '_t' : ''}.jpg`);

  return {
    list: () => items.map(({ id, w, h, message, createdAt }) => ({ id, w, h, message, createdAt })),
    count: () => items.length,
    get: (id) => items.find((p) => p.id === id) || null,
    filePath,
    async add({ full, thumb, width, height, message }) {
      const id = randomBytes(16).toString('hex');
      await writeFile(filePath(id, 'full'), full, { mode: 0o640, flag: 'wx' });
      await writeFile(filePath(id, 'thumb'), thumb, { mode: 0o640, flag: 'wx' });
      const item = { id, w: width, h: height, message: sanitizeMessage(message), createdAt: new Date().toISOString() };
      items.push(item);
      await persist();
      return item;
    },
    async update(id, { message }) {
      const p = items.find((x) => x.id === id);
      if (!p) return null;
      p.message = sanitizeMessage(message);
      await persist();
      return p;
    },
    async remove(id) {
      const idx = items.findIndex((x) => x.id === id);
      if (idx < 0) return false;
      items.splice(idx, 1);
      await persist();
      await rm(filePath(id, 'full'), { force: true });
      await rm(filePath(id, 'thumb'), { force: true });
      return true;
    },
  };
}
