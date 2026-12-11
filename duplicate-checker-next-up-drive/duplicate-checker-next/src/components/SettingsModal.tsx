'use client';

import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Database,
  ExternalLink,
  Globe2,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type { CheckDensity, SearchConfig, SearchProvider } from '@/lib/types';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  config: SearchConfig;
  onChange: (next: SearchConfig) => void;
}

export function SettingsModal({ open, onClose, config, onChange }: SettingsModalProps) {
  const [cacheStats, setCacheStats] = useState<{ searchEntries: number; pageEntries: number } | null>(
    null
  );
  const [clearing, setClearing] = useState(false);
  const [showCocCocApi, setShowCocCocApi] = useState(
    Boolean(config.coccocApiUrl || config.coccocApiKey)
  );

  const loadCacheStats = async () => {
    try {
      const res = await fetch('/api/cache');
      if (res.ok) {
        setCacheStats(await res.json());
      }
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!open) return;
    let active = true;
    fetch('/api/cache')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data) setCacheStats(data);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [open]);

  if (!open) return null;

  const handleClearCache = async () => {
    setClearing(true);
    try {
      const res = await fetch('/api/cache', { method: 'DELETE' });
      if (res.ok) {
        setCacheStats(await res.json());
      }
    } finally {
      setClearing(false);
    }
  };

  const providers: Array<{
    id: SearchProvider;
    name: string;
    badge: string;
    desc: string;
    signupUrl?: string;
  }> = [
    {
      id: 'serper',
      name: 'Serper.dev (Google Search)',
      badge: '2.500 lượt Free (không cần thẻ)',
      desc: 'Trả kết quả trực tiếp từ Google Search tốc độ cao, không bị CAPTCHA.',
      signupUrl: 'https://serper.dev',
    },
    {
      id: 'tavily',
      name: 'Tavily Search API',
      badge: '1.000 lượt/tháng Free (tự reset)',
      desc: 'Miễn phí hàng tháng không cần thẻ tín dụng, phù hợp dùng nội bộ đều đặn.',
      signupUrl: 'https://tavily.com',
    },
    {
      id: 'serpapi',
      name: 'SerpApi (Google + Bing + Yandex + DuckDuckGo)',
      badge: '250 lượt/tháng Free (4 công cụ)',
      desc: '1 API Key duy nhất quét được cả Google, Bing, Yandex và DuckDuckGo chính chủ không CAPTCHA.',
      signupUrl: 'https://serpapi.com',
    },
    {
      id: 'searxng',
      name: 'SearXNG (Self-hosted — Đa công cụ)',
      badge: '100% Free không giới hạn',
      desc: 'Kết nối tới server SearXNG nội bộ (đã bật format: json) để quét miễn phí cả Google, Bing, Yandex, DuckDuckGo.',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">
              Cấu hình Công cụ Tìm kiếm & Độ chính xác
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Cài đặt được lưu trên trình duyệt của bạn (hoặc cấu hình chung trong Environment Variables trên Vercel)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-6">
          {/* Provider selection for Google / Primary */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              1. Nguồn chính cho Google Search
            </label>
            <div className="space-y-2.5">
              {providers.map((p) => {
                const active = config.provider === p.id;
                return (
                  <div
                    key={p.id}
                    onClick={() => onChange({ ...config, provider: p.id })}
                    className={`cursor-pointer rounded-xl border p-3.5 transition-all ${
                      active
                        ? 'border-indigo-500 bg-indigo-50/50 ring-1 ring-indigo-500'
                        : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="radio"
                          checked={active}
                          onChange={() => onChange({ ...config, provider: p.id })}
                          className="accent-indigo-600"
                        />
                        <span className="font-medium text-sm text-slate-900">{p.name}</span>
                      </div>
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-100 text-emerald-800 shrink-0">
                        {p.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-1 ml-6">{p.desc}</p>
                    {p.signupUrl && (
                      <a
                        href={p.signupUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1 text-xs text-indigo-600 hover:underline mt-1.5 ml-6"
                      >
                        Lấy API Key miễn phí tại {p.signupUrl}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Primary API Key / SearXNG URL */}
          {config.provider === 'searxng' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                SearXNG Base URL (dùng chung cho Google, Bing, Yandex, DuckDuckGo)
              </label>
              <input
                type="url"
                value={config.searxngUrl || ''}
                onChange={(e) => onChange({ ...config, searxngUrl: e.target.value })}
                placeholder="http://localhost:8080"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          ) : config.provider === 'serpapi' ? (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                SerpApi Key (dùng chung cho Google, Bing, Yandex & DuckDuckGo)
              </label>
              <input
                type="password"
                value={config.serpapiKey || config.apiKey || ''}
                onChange={(e) =>
                  onChange({ ...config, serpapiKey: e.target.value, apiKey: e.target.value })
                }
                placeholder="Dán SerpApi Key (hoặc đặt SERPAPI_KEY trong Environment Variables)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Chỉ cần 1 Key này để quét đồng thời cả Google, Bing, Yandex và DuckDuckGo.
              </p>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                API Key ({config.provider === 'serper' ? 'Serper.dev' : 'Tavily'})
              </label>
              <input
                type="password"
                value={config.apiKey || ''}
                onChange={(e) => onChange({ ...config, apiKey: e.target.value })}
                placeholder={
                  config.provider === 'serper'
                    ? 'Dán Serper API Key (hoặc để trống nếu đã đặt SERPER_API_KEY trên server)'
                    : 'Dán Tavily API Key (hoặc để trống nếu đã đặt TAVILY_API_KEY trên server)'
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                Key chỉ lưu trong trình duyệt của bạn và gửi trực tiếp tới server để truy vấn.
              </p>
            </div>
          )}

          {/* Multi-Engine Key (Bing / Yandex / DuckDuckGo) when primary is Serper or Tavily */}
          {config.provider !== 'serpapi' && config.provider !== 'searxng' && (
            <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                    <Globe2 className="w-4 h-4 text-indigo-600" />
                    2. Key bổ sung cho Bing, Yandex & DuckDuckGo
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Nhập 1 <strong>SerpApi Key</strong> để quét tự động thêm <strong>Bing, Yandex, DuckDuckGo</strong> cùng lúc với Google mà không bị chặn CAPTCHA trên Vercel.
                  </p>
                </div>
                <a
                  href="https://serpapi.com"
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 hover:underline"
                >
                  Lấy 250 lượt Free
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <input
                type="password"
                value={config.serpapiKey || ''}
                onChange={(e) => onChange({ ...config, serpapiKey: e.target.value })}
                placeholder="Dán SerpApi Key (hoặc đặt biến SERPAPI_KEY trên Vercel)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          )}

          {/* Gemini AI Semantic Key (Free Tier — for deep "Trùng ý" detection in Sitemap Audit) */}
          <div className="rounded-xl border border-purple-200 bg-purple-50/40 p-4 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  AI Gemini Key — Bắt bài TRÙNG Ý siêu sâu (Tùy chọn, Miễn phí)
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Mặc định Sitemap Audit đã tự bắt <strong>trùng ý</strong> miễn phí bằng thuật toán TF-IDF + Mục lục (H1/H2/H3). Nếu dán thêm <strong>Gemini API Key miễn phí</strong>, AI sẽ đọc hiểu ngữ nghĩa để bắt cả 2 bài <strong>trùng ý nhưng không trùng 1 từ nào</strong> (dùng toàn từ đồng nghĩa) và giải thích lý do.
                </p>
              </div>
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noreferrer"
                className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-purple-700 hover:underline"
              >
                Lấy Key Free
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              type="password"
              value={config.geminiApiKey || ''}
              onChange={(e) => onChange({ ...config, geminiApiKey: e.target.value })}
              placeholder="Dán Gemini API Key (AIza...) hoặc đặt biến GEMINI_API_KEY trong .env.local..."
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
            />
          </div>

          {/* Cốc Cốc Enterprise API (optional collapsible) */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 space-y-2.5">
            <button
              type="button"
              onClick={() => setShowCocCocApi((v) => !v)}
              className="w-full flex items-center justify-between text-left"
            >
              <div>
                <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                  {showCocCocApi ? (
                    <ChevronDown className="w-4 h-4 text-emerald-700" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-emerald-700" />
                  )}
                  Cốc Cốc Search (Đối chiếu 1-click miễn phí / API doanh nghiệp)
                </div>
                <p className="text-xs text-slate-600 mt-0.5 ml-5">
                  Cốc Cốc chặn truy cập bot tự động và không có API công khai miễn phí. Bạn luôn dùng được nút{' '}
                  <strong>Đối chiếu 1-click trên Cốc Cốc</strong> ngay trong kết quả — hoặc nhập Cốc Cốc Search API nếu team có tài khoản doanh nghiệp.
                </p>
              </div>
            </button>

            {showCocCocApi && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 ml-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cốc Cốc API Endpoint
                  </label>
                  <input
                    type="url"
                    value={config.coccocApiUrl || ''}
                    onChange={(e) => onChange({ ...config, coccocApiUrl: e.target.value })}
                    placeholder="https://api.coccoc.com/..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Cốc Cốc API Key
                  </label>
                  <input
                    type="password"
                    value={config.coccocApiKey || ''}
                    onChange={(e) => onChange({ ...config, coccocApiKey: e.target.value })}
                    placeholder="COCCOC_API_KEY..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-500 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Density & Threshold */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Mật độ tách cụm câu
              </label>
              <select
                value={config.density}
                onChange={(e) => onChange({ ...config, density: e.target.value as CheckDensity })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white focus:border-indigo-500 focus:outline-none"
              >
                <option value="economy">Tiết kiệm quota (~1 cụm / 2-3 câu — Nên dùng khi quét nhiều công cụ)</option>
                <option value="standard">Tiêu chuẩn (Mỗi câu 1 cụm — Khuyên dùng)</option>
                <option value="deep">Quét sâu (Tách câu dài thành nhiều cụm)</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Ngưỡng nhận diện trùng gần đúng: {Math.round(config.nearMatchThreshold * 100)}%
              </label>
              <input
                type="range"
                min={0.4}
                max={0.9}
                step={0.05}
                value={config.nearMatchThreshold}
                onChange={(e) =>
                  onChange({ ...config, nearMatchThreshold: parseFloat(e.target.value) })
                }
                className="w-full accent-indigo-600 mt-2"
              />
              <div className="flex justify-between text-[11px] text-slate-400">
                <span>Nhạy hơn (40%)</span>
                <span>Chặt chẽ (90%)</span>
              </div>
            </div>
          </div>

          {/* Locale + Excluded domains */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Thị trường & Ngôn ngữ tìm kiếm
              </label>
              <div className="flex gap-2">
                <select
                  value={config.country || 'vn'}
                  onChange={(e) => onChange({ ...config, country: e.target.value })}
                  className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
                >
                  <option value="vn">Việt Nam (vn)</option>
                  <option value="us">Mỹ (us)</option>
                  <option value="uk">Anh (uk)</option>
                </select>
                <select
                  value={config.language || 'vi'}
                  onChange={(e) => onChange({ ...config, language: e.target.value })}
                  className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
                >
                  <option value="vi">Tiếng Việt</option>
                  <option value="en">English</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Loại trừ tên miền (cách nhau dấu phẩy)
              </label>
              <input
                type="text"
                value={(config.excludeDomains || []).join(', ')}
                onChange={(e) =>
                  onChange({
                    ...config,
                    excludeDomains: e.target.value
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean),
                  })
                }
                placeholder="vd: webcuaban.com, blog.webcuaban.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Local Cache */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <input
                  id="useCacheToggle"
                  type="checkbox"
                  checked={config.useCache}
                  onChange={(e) => onChange({ ...config, useCache: e.target.checked })}
                  className="accent-indigo-600 w-4 h-4"
                />
                <label htmlFor="useCacheToggle" className="text-sm font-medium text-slate-800">
                  Bật Cache tạm (tiết kiệm quota miễn phí & tăng tốc)
                </label>
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 ml-6">
                <Database className="w-3.5 h-3.5" />
                {cacheStats
                  ? `Đang lưu ${cacheStats.searchEntries} truy vấn tìm kiếm & ${cacheStats.pageEntries} trang web.`
                  : 'Đang kiểm tra cache...'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadCacheStats}
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                title="Làm mới"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleClearCache}
                disabled={clearing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 bg-white text-rose-600 text-xs font-medium hover:bg-rose-50 disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Xóa Cache
              </button>
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 rounded-b-2xl flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 transition-colors"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
}
