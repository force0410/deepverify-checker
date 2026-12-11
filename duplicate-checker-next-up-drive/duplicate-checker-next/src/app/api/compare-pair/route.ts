import { NextRequest, NextResponse } from 'next/server';
import { compareTwoTexts } from '@/lib/text-processor';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      textA?: string;
      textB?: string;
      titleA?: string;
      titleB?: string;
      nearMatchThreshold?: number;
    };

    const textA = body.textA?.trim() || '';
    const textB = body.textB?.trim() || '';

    if (textA.length < 20 || textB.length < 20) {
      return NextResponse.json(
        { error: 'Cả hai văn bản cần có ít nhất 20 ký tự để so sánh.' },
        { status: 400 }
      );
    }

    const result = compareTwoTexts(
      textA,
      textB,
      body.nearMatchThreshold ?? 0.55,
      body.titleA || 'Văn bản A',
      body.titleB || 'Văn bản B'
    );

    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Lỗi so sánh văn bản' },
      { status: 500 }
    );
  }
}
