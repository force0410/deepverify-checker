export interface SemanticPageSummary {
  idx: number;
  url: string;
  title: string;
  headings: string[];
  excerpt: string;
}

export interface SemanticCandidatePair {
  pairId: string; // `${idxA}-${idxB}`
  idxA: number;
  idxB: number;
  localIdeaPercent: number;
  localTextPercent: number;
}

export interface AiPairJudgment {
  pairId: string;
  ideaPercent: number; // 0 - 100
  reason: string;
  recommendation: string;
}

export interface AiSemanticBatchResult {
  judgments: Map<string, AiPairJudgment>;
  used: boolean;
  warning?: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_TIMEOUT_MS = 25000;

function extractJsonArray(rawText: string): unknown[] {
  const cleaned = rawText
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned);
  if (Array.isArray(parsed)) return parsed;
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { results?: unknown[] }).results)) {
    return (parsed as { results: unknown[] }).results;
  }
  return [];
}

async function callGeminiBatch(
  pagesByIdx: Map<number, SemanticPageSummary>,
  batch: SemanticCandidatePair[],
  apiKey: string
): Promise<AiPairJudgment[]> {
  const pairBlocks = batch
    .map((pair) => {
      const a = pagesByIdx.get(pair.idxA);
      const b = pagesByIdx.get(pair.idxB);
      if (!a || !b) return '';
      const headingsA = a.headings.slice(0, 8).join(' | ') || '(không có)';
      const headingsB = b.headings.slice(0, 8).join(' | ') || '(không có)';
      return [
        `### PAIR_ID: ${pair.pairId}`,
        `Bài A: ${a.title}`,
        `- Mục lục A: ${headingsA}`,
        `- Tóm tắt A: ${a.excerpt}`,
        `Bài B: ${b.title}`,
        `- Mục lục B: ${headingsB}`,
        `- Tóm tắt B: ${b.excerpt}`,
      ].join('\n');
    })
    .filter(Boolean)
    .join('\n\n');

  const prompt = [
    'Bạn là chuyên gia SEO Audit & Content Cannibalization (ăn thịt từ khóa / trùng lặp ý tưởng).',
    'Nhiệm vụ: Đánh giá từng cặp bài viết dưới đây xem chúng có TRÙNG Ý TƯỞNG / TRÙNG CHỦ ĐỀ / TRÙNG SEARCH INTENT hay không — KỂ CẢ KHI 2 BÀI VIẾT BẰNG CÂU TỪ HOÀN TOÀN KHÁC NHAU (dùng từ đồng nghĩa, viết lại hoàn toàn).',
    '',
    'Thang điểm ideaPercent (0 đến 100):',
    '- 80–100: Cùng 1 chủ đề, cùng ý định tìm kiếm, giải quyết đúng 1 vấn đề (trùng ý nặng / ăn thịt từ khóa rõ ràng).',
    '- 50–79: Trùng phần lớn ý chính hoặc nhiều luận điểm chồng chéo đáng kể.',
    '- 25–49: Có một phần ý liên quan nhưng góc tiếp cận/mục tiêu khác nhau.',
    '- 0–24: Khác chủ đề hoặc khác hoàn toàn mục đích bài viết.',
    '',
    'Trả về DUY NHẤT một JSON array (không thêm text ngoài JSON), mỗi phần tử có đúng các trường:',
    '{"pairId": "...", "ideaPercent": 0-100, "reason": "1 câu tiếng Việt ngắn gọn giải thích vì sao trùng ý hoặc khác ý", "recommendation": "1 cụm gợi ý ngắn (vd: Nên gộp 2 bài & redirect 301, Giữ 1 bài chính & viết lại góc nhìn khác, hoặc Không trùng ý)"}',
    '',
    pairBlocks,
  ].join('\n');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Gemini API lỗi HTTP ${res.status}${errText ? `: ${errText.slice(0, 140)}` : ''}`);
    }

    const data = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '';
    if (!rawText) return [];

    const items = extractJsonArray(rawText);
    const results: AiPairJudgment[] = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      const obj = item as Record<string, unknown>;
      const pairId = typeof obj.pairId === 'string' ? obj.pairId.trim() : '';
      const rawScore = Number(obj.ideaPercent);
      if (!pairId || Number.isNaN(rawScore)) continue;
      const ideaPercent = Math.max(0, Math.min(100, Math.round(rawScore)));
      const reason = typeof obj.reason === 'string' ? obj.reason.trim().slice(0, 260) : '';
      const recommendation =
        typeof obj.recommendation === 'string' ? obj.recommendation.trim().slice(0, 140) : '';
      results.push({ pairId, ideaPercent, reason, recommendation });
    }
    return results;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Optionally judge candidate pairs with Gemini 2.5 Flash (Free Tier) to detect pure semantic/synonym
 * idea duplicates even when 0 words overlap. Gracefully falls back on error without breaking the audit.
 */
export async function evaluatePairsWithGemini(
  pages: SemanticPageSummary[],
  candidates: SemanticCandidatePair[],
  apiKey?: string,
  onBatchProgress?: (done: number, total: number) => void
): Promise<AiSemanticBatchResult> {
  const key = apiKey?.trim();
  if (!key || candidates.length === 0) {
    return { judgments: new Map(), used: false };
  }

  const pagesByIdx = new Map<number, SemanticPageSummary>();
  for (const p of pages) pagesByIdx.set(p.idx, p);

  const BATCH_SIZE = 12;
  const batches: SemanticCandidatePair[][] = [];
  for (let i = 0; i < candidates.length; i += BATCH_SIZE) {
    batches.push(candidates.slice(i, i + BATCH_SIZE));
  }

  const judgments = new Map<string, AiPairJudgment>();
  let warning: string | undefined;
  let done = 0;

  for (const batch of batches) {
    try {
      const batchRes = await callGeminiBatch(pagesByIdx, batch, key);
      for (const j of batchRes) {
        judgments.set(j.pairId, j);
      }
    } catch (err) {
      warning =
        err instanceof Error
          ? `AI Gemini tạm không phản hồi (${err.message}). Đã tự động dùng chế độ phân tích trùng ý nội bộ (TF-IDF + Heading).`
          : 'AI Gemini gặp lỗi kết nối. Đã tự động dùng chế độ phân tích trùng ý nội bộ.';
      break;
    }
    done += batch.length;
    onBatchProgress?.(done, candidates.length);
  }

  return {
    judgments,
    used: judgments.size > 0,
    warning,
  };
}
