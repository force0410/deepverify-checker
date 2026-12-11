import { NextRequest, NextResponse } from 'next/server';
import mammoth from 'mammoth';
import { cleanInputText } from '@/lib/text-processor';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: 'Không tìm thấy file tải lên.' }, { status: 400 });
    }

    const fileName = file.name.toLowerCase();
    const buffer = Buffer.from(await file.arrayBuffer());
    let text = '';

    if (fileName.endsWith('.docx')) {
      const res = await mammoth.extractRawText({ buffer });
      text = res.value || '';
    } else if (fileName.endsWith('.txt') || fileName.endsWith('.md') || fileName.endsWith('.csv')) {
      text = buffer.toString('utf-8');
    } else {
      return NextResponse.json(
        { error: 'Định dạng chưa hỗ trợ. Vui lòng chọn file .docx, .txt hoặc .md.' },
        { status: 400 }
      );
    }

    const cleaned = cleanInputText(text).trim();
    if (!cleaned) {
      return NextResponse.json({ error: 'File không có nội dung văn bản.' }, { status: 422 });
    }

    return NextResponse.json({
      title: file.name,
      content: cleaned,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể đọc file.' },
      { status: 500 }
    );
  }
}
