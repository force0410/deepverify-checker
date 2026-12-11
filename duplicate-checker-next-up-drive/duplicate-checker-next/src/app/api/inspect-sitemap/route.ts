import { NextRequest, NextResponse } from 'next/server';
import { inspectSitemap } from '@/lib/web-fetcher';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { sitemapUrl?: string };
    const sitemapUrl = body.sitemapUrl?.trim() || '';

    if (!sitemapUrl) {
      return NextResponse.json({ error: 'Vui lòng nhập tên miền hoặc URL Sitemap.' }, { status: 400 });
    }

    const result = await inspectSitemap(sitemapUrl);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không đọc được Sitemap.' },
      { status: 422 }
    );
  }
}
