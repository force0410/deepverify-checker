import { NextRequest, NextResponse } from 'next/server';
import { fetchAndExtractUrl } from '@/lib/web-fetcher';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { url?: string; useCache?: boolean };
    const url = body.url?.trim() || '';

    if (!url) {
      return NextResponse.json({ error: 'Vui lòng nhập URL.' }, { status: 400 });
    }

    const result = await fetchAndExtractUrl(url, body.useCache ?? true);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.errorDetail || 'Không thể trích xuất nội dung từ URL này.' },
        { status: 422 }
      );
    }

    return NextResponse.json({
      url: result.finalUrl,
      title: result.title,
      content: result.content,
      fromCache: result.fromCache,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi trích xuất URL' },
      { status: 500 }
    );
  }
}
