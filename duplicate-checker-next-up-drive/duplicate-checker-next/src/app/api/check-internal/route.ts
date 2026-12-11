import { NextRequest } from 'next/server';
import { buildDuplicateReport, mapWithConcurrency, type CorpusSourceEntry } from '@/lib/report-builder';
import { cleanInputText, splitIntoSentences } from '@/lib/text-processor';
import type { FilteredSource, InternalDocInput, StreamProgressEvent } from '@/lib/types';
import { fetchAndExtractUrl, parseSitemapUrls } from '@/lib/web-fetcher';

export const maxDuration = 300;

export async function POST(req: NextRequest) {
  let body: {
    text: string;
    docs?: InternalDocInput[];
    urls?: string[];
    sitemapUrl?: string;
    excludeUrl?: string;
    nearMatchThreshold?: number;
    useCache?: boolean;
    maxSitemapUrls?: number;
  };

  try {
    body = await req.json();
  } catch {
    return new Response(JSON.stringify({ error: 'Dữ liệu JSON không hợp lệ' }), { status: 400 });
  }

  const rawText = cleanInputText(body.text || '');
  if (rawText.trim().length < 20) {
    return new Response(JSON.stringify({ error: 'Vui lòng nhập ít nhất 20 ký tự để kiểm tra.' }), {
      status: 400,
    });
  }

  const docs = body.docs || [];
  const directUrls = (body.urls || []).map((u) => u.trim()).filter(Boolean);
  const sitemapUrl = body.sitemapUrl?.trim() || '';
  const excludeUrl = body.excludeUrl?.trim() || '';
  const nearThreshold = body.nearMatchThreshold ?? 0.55;
  const useCache = body.useCache ?? true;
  const maxSitemapUrls = Math.min(100, Math.max(5, body.maxSitemapUrls ?? 40));

  const encoder = new TextEncoder();
  const startedAt = Date.now();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: StreamProgressEvent) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      };

      try {
        const sentences = splitIntoSentences(rawText);
        const allTargetUrls = new Set<string>(directUrls);
        const filteredInitial: FilteredSource[] = [];

        if (sitemapUrl) {
          send({
            type: 'progress',
            phase: 'searching',
            current: 0,
            total: 1,
            message: `Đang đọc danh sách URL từ Sitemap: ${sitemapUrl}...`,
          });

          const sitemapRes = await parseSitemapUrls(sitemapUrl, maxSitemapUrls);
          for (const u of sitemapRes.urls) {
            allTargetUrls.add(u);
          }
        }

        if (excludeUrl) {
          allTargetUrls.delete(excludeUrl);
        }

        const urlList = Array.from(allTargetUrls);
        const corpusEntries: CorpusSourceEntry[] = [];

        // Add pasted / uploaded internal documents
        docs.forEach((doc, idx) => {
          const content = cleanInputText(doc.content || '').trim();
          if (content.length >= 20) {
            corpusEntries.push({
              sourceId: doc.id || `doc-${idx}`,
              url: doc.url || `#internal-doc-${idx + 1}`,
              title: doc.title || `Tài liệu nội bộ #${idx + 1}`,
              httpStatus: 200,
              fromCache: false,
              sourceType: 'internal',
              content,
            });
          }
        });

        // Fetch internal URLs
        let fetchedCount = 0;
        if (urlList.length > 0) {
          send({
            type: 'progress',
            phase: 'fetching',
            current: 0,
            total: urlList.length,
            message: `Đang tải và trích xuất nội dung từ ${urlList.length} URL nội bộ...`,
          });

          await mapWithConcurrency(urlList, 5, async (u, idx) => {
            const page = await fetchAndExtractUrl(u, useCache);
            fetchedCount++;

            if (!page.ok) {
              filteredInitial.push({
                url: u,
                title: u,
                reason: page.errorReason || 'http_error',
                httpStatus: page.httpStatus,
                detail: page.errorDetail || 'Không tải được URL nội bộ',
              });
            } else {
              corpusEntries.push({
                sourceId: `int-url-${idx}`,
                url: page.finalUrl || u,
                title: page.title || u,
                httpStatus: page.httpStatus,
                fromCache: page.fromCache,
                sourceType: 'internal',
                content: page.content,
              });
            }

            send({
              type: 'progress',
              phase: 'fetching',
              current: fetchedCount,
              total: urlList.length,
              message: `Đã tải ${fetchedCount}/${urlList.length} URL nội bộ...`,
            });
          });
        }

        if (corpusEntries.length === 0) {
          throw new Error(
            'Không có tài liệu hoặc URL nội bộ hợp lệ nào để đối chiếu. Vui lòng thêm văn bản đối chiếu, danh sách URL hoặc Sitemap.'
          );
        }

        send({
          type: 'progress',
          phase: 'verifying',
          current: 1,
          total: 1,
          message: `Đang đối chiếu với ${corpusEntries.length} nguồn nội bộ...`,
        });

        const report = buildDuplicateReport({
          mode: 'internal',
          sentences,
          sources: corpusEntries,
          initialFiltered: filteredInitial,
          nearThreshold,
          queriesExecuted: 0,
          queriesFromCache: 0,
          pagesFetched: urlList.length,
          durationMs: Date.now() - startedAt,
        });

        send({
          type: 'complete',
          report,
        });
      } catch (err) {
        send({
          type: 'error',
          error: err instanceof Error ? err.message : 'Lỗi kiểm tra nội bộ.',
        });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
    },
  });
}
