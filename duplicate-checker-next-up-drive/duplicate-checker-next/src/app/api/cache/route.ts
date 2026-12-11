import { NextResponse } from 'next/server';
import { clearAllCache, getCacheStats } from '@/lib/cache';

export async function GET() {
  const stats = await getCacheStats();
  return NextResponse.json(stats);
}

export async function DELETE() {
  await clearAllCache();
  return NextResponse.json({ ok: true, searchEntries: 0, pageEntries: 0 });
}
