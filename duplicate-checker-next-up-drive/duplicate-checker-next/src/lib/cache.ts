import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

const CACHE_ROOT = process.env.VERCEL
  ? path.join(os.tmpdir(), 'duplicate-checker')
  : path.join(process.cwd(), '.cache', 'duplicate-checker');
const SEARCH_CACHE_DIR = path.join(CACHE_ROOT, 'search');
const PAGE_CACHE_DIR = path.join(CACHE_ROOT, 'pages');

const SEARCH_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const PAGE_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

interface CacheEnvelope<T> {
  createdAt: number;
  data: T;
}

function hashKey(key: string): string {
  return crypto.createHash('sha256').update(key).digest('hex');
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

async function readCache<T>(dir: string, key: string, ttlMs: number): Promise<T | null> {
  try {
    const filePath = path.join(dir, `${hashKey(key)}.json`);
    const raw = await fs.readFile(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as CacheEnvelope<T>;
    if (Date.now() - parsed.createdAt > ttlMs) {
      await fs.unlink(filePath).catch(() => {});
      return null;
    }
    return parsed.data;
  } catch {
    return null;
  }
}

async function writeCache<T>(dir: string, key: string, data: T): Promise<void> {
  try {
    await ensureDir(dir);
    const filePath = path.join(dir, `${hashKey(key)}.json`);
    const payload: CacheEnvelope<T> = {
      createdAt: Date.now(),
      data,
    };
    await fs.writeFile(filePath, JSON.stringify(payload), 'utf-8');
  } catch {
    // Non-fatal cache write failure
  }
}

export async function getCachedSearch<T>(cacheKey: string): Promise<T | null> {
  return readCache<T>(SEARCH_CACHE_DIR, cacheKey, SEARCH_TTL_MS);
}

export async function setCachedSearch<T>(cacheKey: string, data: T): Promise<void> {
  await writeCache(SEARCH_CACHE_DIR, cacheKey, data);
}

export async function getCachedPage<T>(url: string): Promise<T | null> {
  return readCache<T>(PAGE_CACHE_DIR, url, PAGE_TTL_MS);
}

export async function setCachedPage<T>(url: string, data: T): Promise<void> {
  await writeCache(PAGE_CACHE_DIR, url, data);
}

export async function getCacheStats(): Promise<{ searchEntries: number; pageEntries: number }> {
  const countDir = async (dir: string) => {
    try {
      const files = await fs.readdir(dir);
      return files.filter((f) => f.endsWith('.json')).length;
    } catch {
      return 0;
    }
  };

  const [searchEntries, pageEntries] = await Promise.all([
    countDir(SEARCH_CACHE_DIR),
    countDir(PAGE_CACHE_DIR),
  ]);

  return { searchEntries, pageEntries };
}

export async function clearAllCache(): Promise<void> {
  await fs.rm(CACHE_ROOT, { recursive: true, force: true }).catch(() => {});
}
