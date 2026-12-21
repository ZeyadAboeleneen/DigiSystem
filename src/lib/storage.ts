import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

// Files the app keeps (generated contract PDFs, uploaded signed copies). They live on disk
// under STORAGE_DIR (a Docker volume in production), never in the repo or in /public:
// they are served only through /api/files, behind the login.

const ROOT = path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));
const MAX_BYTES = 15 * 1024 * 1024;

const TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/heic": "heic",
  "image/heif": "heic",
};

export const CONTENT_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  heic: "image/heic",
};

/** Absolute path for a storage key, refusing anything that would escape the folder. */
export function storagePath(key: string) {
  if (!/^[a-z]+\/[0-9a-f-]{36}(-signed)?\.(pdf|jpg|png|webp|heic)$/i.test(key)) throw new Error("bad storage key");
  const full = path.resolve(ROOT, key);
  if (!full.startsWith(ROOT + path.sep)) throw new Error("bad storage key");
  return full;
}

export async function storeUpload(base: string, file: File): Promise<{ ok: true; key: string } | { ok: false; reason: string }> {
  if (file.size > MAX_BYTES) return { ok: false, reason: "file_too_big" };
  const ext = TYPES[file.type];
  if (!ext) return { ok: false, reason: "file_type" };
  const key = `${base}.${ext}`;
  const full = storagePath(key);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, Buffer.from(await file.arrayBuffer()));
  return { ok: true, key };
}
