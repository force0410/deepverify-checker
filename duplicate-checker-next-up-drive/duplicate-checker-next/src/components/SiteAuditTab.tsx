'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderSearch,
  Globe,
  Loader2,
  Settings,
  Sparkles,
} from 'lucide-react';
import type { SiteAuditPair, SiteAuditReport, SiteAuditStreamEvent } from '@/lib/types';

interface SiteAuditTabProps {
  nearMatchThreshold: number;
  useCache: boolean;
  geminiApiKey?: string;
  onOpenSettings?: () => void;
}

const SEVERITY_META: Record<
  SiteAuditPair['severity'],
  { label: string; badgeClass: string }
> = {
  high: { label: 'Nghiêm trọng', badgeClass: 'bg-rose-100 text-rose-800 border-rose-200' },
  medium: { label: 'Cần chỉnh sửa', badgeClass: 'bg-amber-100 text-amber-800 border-amber-200' },
  low: { label: 'Trùng nhẹ', badgeClass: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
};

const CATEGORY_META: Record<
  SiteAuditPair['matchCategory'],
  { label: string; badgeClass: string }
> = {
  both: { label: 'Trùng cả ý & chữ', badgeClass: 'bg-rose-50 text-rose-700 border-rose-200' },
  idea: { label: 'Trùng ý / Chủ đề', badgeClass: 'bg-purple-100 text-purple-800 border-purple-200' },
  text: { label: 'Trùng câu từ', badgeClass: 'bg-orange-50 text-orange-800 border-orange-200' },
};

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '').replace(/\r?\n/g, ' ');
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeTsvCell(val: string | number): string {
  return String(val ?? '')
    .replace(/\t/g, ' ')
    .replace(/\r?\n/g, ' ');
}

function buildExportRows(report: SiteAuditReport): Array<Array<string | number>> {
  const header = [
    'STT',
    'Mức độ',
    'Loại trùng',
    '% Trùng tổng',
    '% Trùng câu từ',
    '% Trùng ý / Chủ đề',
    'Tiêu đề bài A',
    'URL bài A',
    'Tiêu đề bài B',
    'URL bài B',
    'Câu trùng 100%',
    'Câu gần đúng',
    'Chủ đề chung / Lý do trùng ý',
    'Đoạn trùng tiêu biểu',
  ];

  const rows = report.duplicatePairs.map((p, idx) => [
    idx + 1,
    SEVERITY_META[p.severity].label,
    CATEGORY_META[p.matchCategory || 'text'].label,
    `${p.duplicatePercent}%`,
    `${p.textDuplicatePercent ?? p.duplicatePercent}%`,
    `${p.ideaDuplicatePercent ?? 0}%`,
    p.titleA,
    p.urlA,
    p.titleB,
    p.urlB,
    p.exactSentenceCount,
    p.nearSentenceCount,
    p.aiReason || (p.sharedTopics?.length ? `Chủ đề chung: ${p.sharedTopics.join(', ')}` : ''),
    p.samples[0]?.sentenceA || '',
  ]);

  return [header, ...rows];
}

export function SiteAuditTab({
  nearMatchThreshold,
  useCache,
  geminiApiKey,
  onOpenSettings,
}: SiteAuditTabProps) {
  const [siteInput, setSiteInput] = useState('');
  const [maxUrls, setMaxUrls] = useState(60);
  const [minDuplicatePercent, setMinDuplicatePercent] = useState(15);
  const [checkIdeaDuplicate, setCheckIdeaDuplicate] = useState(true);
  const [ignoreDifferentLocationIntent, setIgnoreDifferentLocationIntent] = useState(true);
  const [showManualUrls, setShowManualUrls] = useState(false);
  const [manualUrlsText, setManualUrlsText] = useState('');

  const [inspecting, setInspecting] = useState(false);
  const [sitemapPreview, setSitemapPreview] = useState<{
    kind: 'urlset' | 'sitemapindex';
    sitemapUrl: string;
    subSitemaps: string[];
    totalDirectUrls: number;
  } | null>(null);

  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<SiteAuditReport | null>(null);

  const [expandedPairId, setExpandedPairId] = useState<string | null>(null);
  const [copiedSheet, setCopiedSheet] = useState(false);
  const [showCrawled, setShowCrawled] = useState(false);
  const [showFailed, setShowFailed] = useState(false);

  const handleInspectSitemap = async () => {
    if (!siteInput.trim()) return;
    setErrorMsg(null);
    setInspecting(true);
    setSitemapPreview(null);
    try {
      const res = await fetch('/api/inspect-sitemap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sitemapUrl: siteInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không đọc được Sitemap');
      setSitemapPreview(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc Sitemap');
    } finally {
      setInspecting(false);
    }
  };

  const handleRunAudit = async () => {
    setErrorMsg(null);
    setReport(null);
    setExpandedPairId(null);
    setRunning(true);
    setProgressPct(5);
    setProgressMsg('Đang khởi tạo quét chéo Sitemap...');

    const urls = manualUrlsText
      .split('\n')
      .map((u) => u.trim())
      .filter(Boolean);

    try {
      const res = await fetch('/api/audit-sitemap', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteOrSitemapUrl: siteInput.trim(),
          urls,
          maxUrls,
          minDuplicatePercent,
          nearMatchThreshold,
          checkIdeaDuplicate,
          ignoreDifferentLocationIntent,
          geminiApiKey,
          useCache,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Lỗi máy chủ (${res.status})`);
      }

      if (!res.body) {
        throw new Error('Trình duyệt không hỗ trợ streaming response.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          const ev = JSON.parse(trimmed) as SiteAuditStreamEvent;

          if (ev.type === 'progress') {
            setProgressMsg(ev.message || 'Đang xử lý...');
            const cur = ev.current || 0;
            const tot = Math.max(1, ev.total || 1);
            if (ev.phase === 'discovering') {
              setProgressPct(10);
            } else if (ev.phase === 'fetching') {
              setProgressPct(Math.min(88, Math.round(15 + (cur / tot) * 73)));
            } else if (ev.phase === 'comparing') {
              setProgressPct(94);
            }
          } else if (ev.type === 'error') {
            throw new Error(ev.error || 'Quá trình quét Sitemap gặp lỗi.');
          } else if (ev.type === 'complete' && ev.report) {
            setProgressPct(100);
            setReport(ev.report);
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể hoàn thành quét Sitemap.');
    } finally {
      setRunning(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const rows = buildExportRows(report);
    const csvContent = '\uFEFF' + rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `duplicate-sitemap-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyForGoogleSheets = async () => {
    if (!report) return;
    const rows = buildExportRows(report);
    const tsv = rows.map((r) => r.map(escapeTsvCell).join('\t')).join('\n');
    await navigator.clipboard.writeText(tsv);
    setCopiedSheet(true);
    setTimeout(() => setCopiedSheet(false), 3500);
  };

  const canRun =
    !running &&
    (siteInput.trim().length > 3 ||
      manualUrlsText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean).length >= 2);

  return (
    <div className="space-y-6">
      {/* Main Input Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-xs space-y-5">
        <div>
          <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
            <FolderSearch className="w-5 h-5 text-indigo-600" />
            Quét Sitemap / Website — Tự động lọc các bài trùng nhau (100% Free)
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Chỉ cần nhập tên miền website (vd: <code>https://webcuaban.com</code>) hoặc link XML Sitemap (vd:{' '}
            <code>https://webcuaban.com/post-sitemap.xml</code>). Hệ thống tự lấy danh sách bài, đối chiếu chéo toàn bộ với nhau và xuất bảng ra Google Sheets.
          </p>
        </div>

        {/* URL / Sitemap Input */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Globe className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="url"
              value={siteInput}
              onChange={(e) => {
                setSiteInput(e.target.value);
                setSitemapPreview(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && canRun) handleRunAudit();
              }}
              placeholder="Nhập tên miền website hoặc link Sitemap (vd: https://webcuaban.com/post-sitemap.xml)..."
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>
          <button
            type="button"
            onClick={handleInspectSitemap}
            disabled={inspecting || running || !siteInput.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 shrink-0"
            title="Kiểm tra xem Sitemap có những mục con nào và tổng cộng bao nhiêu bài"
          >
            {inspecting ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Xem cấu trúc'}
          </button>
          <button
            type="button"
            onClick={handleRunAudit}
            disabled={!canRun}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors shrink-0"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang quét...
              </>
            ) : (
              <>
                <FolderSearch className="w-4 h-4" />
                Quét & Lọc bài trùng ngay
              </>
            )}
          </button>
        </div>

        {sitemapPreview && (
          <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-xs space-y-2">
            {sitemapPreview.kind === 'sitemapindex' ? (
              <>
                <div className="font-semibold text-indigo-900">
                  Tìm thấy {sitemapPreview.subSitemaps.length} sitemap con trong{' '}
                  <span className="font-mono">{sitemapPreview.sitemapUrl}</span> (bấm chọn 1 mục nếu muốn quét riêng):
                </div>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {sitemapPreview.subSitemaps.map((sub) => (
                    <button
                      key={sub}
                      type="button"
                      onClick={() => {
                        setSiteInput(sub);
                        setSitemapPreview(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-indigo-200 text-xs text-indigo-700 hover:bg-indigo-100 truncate max-w-full"
                      title={sub}
                    >
                      {sub.split('/').pop() || sub}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-indigo-900 flex flex-wrap items-center gap-2">
                <span>
                  Sitemap <strong className="font-mono">{sitemapPreview.sitemapUrl}</strong> chứa{' '}
                  <strong>{sitemapPreview.totalDirectUrls} URL</strong>.
                </span>
                {sitemapPreview.totalDirectUrls > maxUrls && (
                  <button
                    type="button"
                    onClick={() => setMaxUrls(Math.min(300, sitemapPreview.totalDirectUrls))}
                    className="underline font-semibold text-indigo-700"
                  >
                    Tăng giới hạn quét lên {Math.min(300, sitemapPreview.totalDirectUrls)} bài
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {/* Idea / Semantic Duplicate & Search Intent Toggle */}
        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-3.5 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={checkIdeaDuplicate}
                onChange={(e) => setCheckIdeaDuplicate(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-purple-600"
              />
              <div>
                <div className="text-xs font-semibold text-purple-950 flex items-center gap-1.5">
                  <Brain className="w-3.5 h-3.5 text-purple-600" />
                  Phát hiện bài TRÙNG Ý ĐỊNH TÌM KIẾM SEO (ăn thịt từ khóa — cần gộp bài)
                </div>
                <div className="text-[11px] text-purple-800/80 mt-0.5">
                  Quét toàn bộ Sitemap (tới 2.000 URL) để tìm các bài cạnh tranh cùng 1 từ khóa/ý định tìm kiếm dù nằm ở sitemap khác nhau hoặc viết khác câu từ (vd: <em>cho thuê xe cẩu Đồng Nai</em> ↔ <em>dịch vụ cho thuê xe cẩu tại Đồng Nai giá rẻ</em>).
                </div>
              </div>
            </label>
            <div className="shrink-0 flex items-center gap-2 pl-6 sm:pl-0">
              {geminiApiKey ? (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-purple-100 text-purple-800 text-[11px] font-semibold border border-purple-200">
                  <Sparkles className="w-3 h-3" />
                  Đã bật AI Gemini Semantic
                </span>
              ) : (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-purple-200 text-[11px] font-medium text-purple-700 hover:bg-purple-100 transition-colors"
                  title="Chế độ nội bộ miễn phí đang bật. Bạn có thể thêm Gemini API Key miễn phí để AI hiểu cả từ đồng nghĩa không trùng chữ nào."
                >
                  <Settings className="w-3 h-3" />
                  Nội bộ 100% Free • Thêm AI Gemini (tùy chọn)
                </button>
              )}
            </div>
          </div>

          <label className="flex items-start gap-2.5 cursor-pointer pt-2 border-t border-purple-200/70">
            <input
              type="checkbox"
              checked={ignoreDifferentLocationIntent}
              onChange={(e) => setIgnoreDifferentLocationIntent(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded accent-emerald-600"
            />
            <div className="text-[11px] text-slate-700">
              <strong className="text-slate-900">
                Bỏ qua cặp bài khác địa điểm / tuyến đường / thông số
              </strong>{' '}
              (vd: <em>Bình Dương đi Thái Nguyên</em> ≠ <em>Bình Dương đi Hải Dương</em> là 2 ý định tìm kiếm riêng biệt → không báo trùng gộp nhầm dù dùng chung form bài viết công ty).
            </div>
          </label>
        </div>

        {/* Settings Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-800">Ngưỡng lọc bài trùng tối thiểu</div>
              <div className="text-[11px] text-slate-500">
                Mặc định 15% (bắt được cả trường hợp chỉ trùng 1-2 đoạn trong bài dài)
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                min={5}
                max={95}
                step={5}
                value={minDuplicatePercent}
                onChange={(e) => setMinDuplicatePercent(Math.min(95, Math.max(5, Number(e.target.value) || 15)))}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-semibold text-center text-indigo-700"
              />
              <span className="text-xs font-semibold text-slate-600">%</span>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-800">Số bài quét tối đa từ Sitemap</div>
              <div className="text-[11px] text-slate-500">
                Mặc định 60 bài (có thể tăng tối đa 300 bài/lần)
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <input
                type="number"
                min={5}
                max={300}
                step={10}
                value={maxUrls}
                onChange={(e) => setMaxUrls(Math.min(300, Math.max(5, Number(e.target.value) || 60)))}
                className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm font-semibold text-center text-indigo-700"
              />
              <span className="text-xs font-semibold text-slate-600">bài</span>
            </div>
          </div>
        </div>

        {/* Optional Manual URL List */}
        <div>
          <button
            type="button"
            onClick={() => setShowManualUrls((v) => !v)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-indigo-700"
          >
            {showManualUrls ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            Hoặc dán danh sách URL bài viết cụ thể để quét chéo (tùy chọn)
          </button>

          {showManualUrls && (
            <textarea
              value={manualUrlsText}
              onChange={(e) => setManualUrlsText(e.target.value)}
              rows={4}
              placeholder={'https://webcuaban.com/bai-viet-1\nhttps://webcuaban.com/bai-viet-2\nhttps://webcuaban.com/bai-viet-3'}
              className="mt-2 w-full rounded-xl border border-slate-200 p-3 text-xs font-mono focus:border-indigo-500 focus:outline-none"
            />
          )}
        </div>
      </div>

      {/* Progress Bar */}
      {running && (
        <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-indigo-900">
            <span className="flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
              {progressMsg}
            </span>
            <span>{progressPct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-indigo-100 overflow-hidden">
            <div
              className="h-full bg-indigo-600 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Error Alert */}
      {errorMsg && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
          {errorMsg}
        </div>
      )}

      {/* Results Report */}
      {report && (
        <div className="space-y-5">
          {/* KPI + Google Sheets Export Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Cặp bài trùng (≥ {report.minDuplicatePercent}%)
                  </div>
                  <div
                    className={`text-3xl font-bold mt-0.5 ${
                      report.stats.duplicatePairsFound > 0 ? 'text-rose-600' : 'text-emerald-600'
                    }`}
                  >
                    {report.stats.duplicatePairsFound}
                  </div>
                </div>
                <div className="h-10 w-px bg-slate-200 hidden sm:block" />
                <div>
                  <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Bài viết liên quan
                  </div>
                  <div className="text-3xl font-bold text-slate-800 mt-0.5">
                    {report.stats.affectedArticlesCount}
                    <span className="text-sm font-normal text-slate-400">
                      /{report.stats.pagesCrawledOk}
                    </span>
                  </div>
                </div>
                <div className="h-10 w-px bg-slate-200 hidden sm:block" />
                <div className="text-xs text-slate-600 space-y-1">
                  <div>
                    Đã đọc nội dung thật:{' '}
                    <strong>
                      {report.stats.pagesCrawledOk} bài (
                      {(report.stats.totalWordsExtracted || 0).toLocaleString('vi-VN')} từ)
                    </strong>{' '}
                    • Đã đối chiếu{' '}
                    <strong>{report.stats.totalPairsCompared.toLocaleString('vi-VN')} cặp</strong>
                  </div>
                  <div>
                    Thời gian: <strong>{(report.stats.durationMs / 1000).toFixed(1)}s</strong>
                    {report.stats.pagesFailed > 0 && (
                      <span className="text-amber-700 ml-2">
                        • {report.stats.pagesFailed} URL không tải được
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Export to Google Sheets buttons */}
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyForGoogleSheets}
                  disabled={report.duplicatePairs.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 shadow-xs transition-colors"
                >
                  {copiedSheet ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Đã copy! Bấm Ctrl+V vào Google Sheets
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy dán thẳng Google Sheets
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadCsv}
                  disabled={report.duplicatePairs.length === 0}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  Tải CSV (Google Sheets)
                </button>

                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  title="Mở một trang Google Sheets trống mới rồi bấm Ctrl+V"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                  Mở sheets.new
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </a>
              </div>
            </div>

            {report.resolvedSitemapUrl && (
              <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>
                  Sitemap đã dùng:{' '}
                  <a
                    href={report.resolvedSitemapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 hover:underline font-mono"
                  >
                    {report.resolvedSitemapUrl}
                  </a>
                </span>
                {report.checkIdeaDuplicate && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[11px] font-medium">
                    <Brain className="w-3 h-3" />
                    {report.aiSemanticUsed
                      ? 'Đã phân tích trùng ý bằng TF-IDF + AI Gemini'
                      : 'Đã phân tích trùng ý bằng TF-IDF + Mục lục H1-H3 (Free)'}
                  </span>
                )}
              </div>
            )}

            {report.aiWarning && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                <span>{report.aiWarning}</span>
              </div>
            )}
          </div>

          {/* Duplicate Pairs Table */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-800">
                Danh sách các cặp bài trùng lặp (≥ {report.minDuplicatePercent}%)
              </span>
              <span className="text-xs text-slate-500">
                Bấm vào từng dòng để xem chi tiết câu bị trùng
              </span>
            </div>

            {report.duplicatePairs.length === 0 ? (
              <div className="p-10 text-center">
                <Sparkles className="w-9 h-9 text-emerald-500 mx-auto mb-2" />
                <div className="text-sm font-semibold text-slate-800">
                  Tuyệt vời! Không có cặp bài nào trùng từ {report.minDuplicatePercent}% trở lên.
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Đã kiểm tra chéo {report.stats.pagesCrawledOk} bài viết ({report.stats.totalPairsCompared.toLocaleString('vi-VN')} cặp). Bạn có thể hạ ngưỡng lọc xuống 15% nếu muốn soi kỹ hơn.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {report.duplicatePairs.map((pair, idx) => {
                  const isExpanded = expandedPairId === pair.id;
                  const sev = SEVERITY_META[pair.severity];
                  const cat = CATEGORY_META[pair.matchCategory || 'text'];
                  return (
                    <div key={pair.id} className="transition-colors">
                      <div
                        onClick={() => setExpandedPairId(isExpanded ? null : pair.id)}
                        className={`p-4 cursor-pointer flex flex-col md:flex-row md:items-center gap-3 ${
                          isExpanded ? 'bg-indigo-50/40' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {isExpanded ? (
                            <ChevronDown className="w-4 h-4 text-indigo-600" />
                          ) : (
                            <ChevronRight className="w-4 h-4 text-slate-400" />
                          )}
                          <span className="text-xs font-semibold text-slate-400 w-6">#{idx + 1}</span>
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-rose-100 text-rose-800 text-xs font-bold">
                            {pair.duplicatePercent}%
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${cat.badgeClass}`}
                          >
                            {cat.label}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium ${sev.badgeClass}`}
                          >
                            {sev.label}
                          </span>
                        </div>

                        <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-2.5 min-w-0">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              A: {pair.titleA}
                            </div>
                            <a
                              href={pair.urlA}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline truncate max-w-full"
                            >
                              <span className="truncate">{pair.urlA}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>

                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              B: {pair.titleB}
                            </div>
                            <a
                              href={pair.urlB}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="inline-flex items-center gap-1 text-[11px] text-indigo-600 hover:underline truncate max-w-full"
                            >
                              <span className="truncate">{pair.urlB}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          </div>
                        </div>

                        <div className="text-[11px] text-slate-500 shrink-0 md:text-right">
                          <div>Trùng chữ: <strong>{pair.textDuplicatePercent ?? pair.duplicatePercent}%</strong></div>
                          <div className="text-purple-700">Trùng ý: <strong>{pair.ideaDuplicatePercent ?? 0}%</strong></div>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="px-5 pb-4 pt-2 bg-slate-50/70 border-t border-slate-100 space-y-3">
                          <div className="text-[11px] text-slate-600 flex flex-wrap gap-4">
                            <span>
                              Bài A ({pair.wordCountA} từ): trùng câu từ <strong>{pair.percentAInB}%</strong> trong B
                            </span>
                            <span>
                              Bài B ({pair.wordCountB} từ): trùng câu từ <strong>{pair.percentBInA}%</strong> trong A
                            </span>
                            <span>
                              Câu 100%: <strong>{pair.exactSentenceCount}</strong> • Gần đúng: <strong>{pair.nearSentenceCount}</strong>
                            </span>
                            <span className="text-purple-700">
                              Trùng ý / chủ đề: <strong>{pair.ideaDuplicatePercent ?? 0}%</strong>
                            </span>
                          </div>

                          {pair.aiReason && (
                            <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3 text-xs space-y-1">
                              <div className="font-semibold text-purple-900 flex items-center gap-1.5">
                                <Sparkles className="w-3.5 h-3.5 text-purple-600" />
                                Nhận định AI Gemini (Trùng ý):
                              </div>
                              <p className="text-purple-950">{pair.aiReason}</p>
                              {pair.aiRecommendation && (
                                <p className="text-purple-700 font-medium">
                                  Gợi ý xử lý: {pair.aiRecommendation}
                                </p>
                              )}
                            </div>
                          )}

                          {pair.sharedTopics && pair.sharedTopics.length > 0 && (
                            <div className="space-y-1.5">
                              <div className="text-xs font-semibold text-purple-900">
                                Chủ đề / từ khóa cốt lõi trùng ý giữa 2 bài:
                              </div>
                              <div className="flex flex-wrap gap-1.5">
                                {pair.sharedTopics.map((topic, ti) => (
                                  <span
                                    key={ti}
                                    className="px-2.5 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200 text-[11px] font-medium"
                                  >
                                    {topic}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {pair.samples.length > 0 && (
                            <div className="space-y-2">
                              <div className="text-xs font-semibold text-slate-700">
                                Đoạn văn trùng câu từ tiêu biểu:
                              </div>
                              {pair.samples.map((s, si) => (
                                <div
                                  key={si}
                                  className="rounded-xl border border-slate-200 bg-white p-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-xs"
                                >
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-0.5">
                                      Trong bài A ({s.matchType === 'exact' ? 'Trùng 100%' : `Gần đúng ${Math.round(s.similarity * 100)}%`}):
                                    </span>
                                    <p className="text-slate-700 leading-relaxed">“{s.sentenceA}”</p>
                                  </div>
                                  <div>
                                    <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-0.5">
                                      Trong bài B:
                                    </span>
                                    <p className="text-slate-600 leading-relaxed">“{s.sentenceB}”</p>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Crawled pages transparency list */}
          {report.crawledPages && report.crawledPages.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setShowCrawled((v) => !v)}
                className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  Danh sách bài viết đã vào đọc nội dung thật ({report.crawledPages.length} bài •{' '}
                  {(report.stats.totalWordsExtracted || 0).toLocaleString('vi-VN')} từ)
                </span>
                {showCrawled ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
              {showCrawled && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 max-h-80 overflow-y-auto">
                  {report.crawledPages.map((cp, i) => (
                    <div key={`${cp.url}-${i}`} className="px-5 py-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <a
                          href={cp.url}
                          target="_blank"
                          rel="noreferrer"
                          className="font-semibold text-indigo-700 hover:underline truncate"
                        >
                          {i + 1}. {cp.title || cp.url}
                        </a>
                        <span className="shrink-0 px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-medium">
                          {cp.wordCount.toLocaleString('vi-VN')} từ
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{cp.url}</div>
                      {cp.contentPreview && (
                        <p className="text-[11px] text-slate-600 bg-slate-50 rounded p-2 line-clamp-2">
                          {cp.contentPreview}...
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Failed pages collapsible */}
          {report.failedPages.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <button
                type="button"
                onClick={() => setShowFailed((v) => !v)}
                className="w-full px-5 py-3 flex items-center justify-between text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                <span className="inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-500" />
                  Các URL không tải được ({report.failedPages.length})
                </span>
                {showFailed ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
              </button>
              {showFailed && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 max-h-60 overflow-y-auto">
                  {report.failedPages.map((fp, i) => (
                    <div key={`${fp.url}-${i}`} className="px-5 py-2.5 text-xs flex items-center justify-between gap-3">
                      <a
                        href={fp.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-600 hover:text-indigo-600 truncate"
                      >
                        {fp.url}
                      </a>
                      <span className="text-[11px] text-slate-400 shrink-0">{fp.errorDetail}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
