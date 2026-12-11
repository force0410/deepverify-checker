'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  FileText,
  FileUp,
  FolderSearch,
  Globe,
  Layers,
  Loader2,
  Plus,
  Search,
  Settings,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { PairCompareTab } from '@/components/PairCompareTab';
import { ReportView } from '@/components/ReportView';
import { SettingsModal } from '@/components/SettingsModal';
import { SiteAuditTab } from '@/components/SiteAuditTab';
import { ALL_SEARCH_ENGINES, SEARCH_ENGINE_META } from '@/lib/search-engines';
import type {
  DuplicateReport,
  InternalDocInput,
  SearchConfig,
  SearchEngineId,
  StreamProgressEvent,
} from '@/lib/types';

type ActiveTab = 'web' | 'internal' | 'pair';

const DEFAULT_CONFIG: SearchConfig = {
  provider: 'serper',
  engines: ['google'],
  apiKey: '',
  serpapiKey: '',
  coccocApiUrl: '',
  coccocApiKey: '',
  searxngUrl: '',
  country: 'vn',
  language: 'vi',
  excludeDomains: [],
  density: 'standard',
  nearMatchThreshold: 0.55,
  useCache: true,
};

const STORAGE_KEY = 'deepverify_search_config_v1';

const SAMPLE_LONG_ARTICLE = `Tối ưu hóa công cụ tìm kiếm (SEO) bền vững trong năm 2026 đòi hỏi doanh nghiệp phải tập trung sâu vào chất lượng nội dung thực tế và trải nghiệm của người đọc. Thay vì sản xuất hàng loạt bài viết xào nấu lại từ các nguồn có sẵn trên mạng, đội ngũ biên tập cần xây dựng những tài liệu mang lại góc nhìn chuyên môn rõ ràng và dữ liệu kiểm chứng được.

Một trong những sai lầm phổ biến nhất của các website tin tức và blog doanh nghiệp hiện nay là hiện tượng ăn thịt từ khóa và trùng lặp nội dung nội bộ. Khi nhiều bài viết trên cùng một tên miền khai thác chung một chủ đề với cấu trúc câu chữ tương đồng, công cụ tìm kiếm sẽ gặp khó khăn trong việc xác định đâu là trang gốc cần ưu tiên xếp hạng. Kết quả là cả hai trang đều suy giảm thứ hạng hoặc bị đánh giá thấp về mức độ uy tín chuyên đề.

Bên cạnh vấn đề trùng lặp nội bộ, việc kiểm tra xem nội dung mới viết có vô tình giống với các đối thủ trên Google hay không cũng là bước kiểm duyệt bắt buộc trước khi xuất bản. Tuy nhiên, nhiều công cụ kiểm tra trùng lặp miễn phí hiện tại thường giới hạn độ dài tối đa 1.000 từ cho mỗi lần quét. Điều này khiến người làm nội dung phải cắt nhỏ bài viết chuyên sâu thành nhiều phần rời rạc, làm gián đoạn quy trình làm việc và dễ bỏ sót những đoạn chuyển tiếp quan trọng.

Một nhược điểm lớn khác của các website kiểm tra truyền thống là hiện tượng báo trùng lặp ảo dựa trên đoạn mô tả ngắn của kết quả tìm kiếm. Khi người dùng bấm vào đường link đối chứng được công cụ liệt kê, trang đích có thể đã bị xóa (lỗi 404), chuyển hướng sang trang chủ hoặc hoàn toàn không chứa đoạn văn bản bị đánh dấu trùng lặp. Nguyên nhân là do các công cụ cũ không thực hiện bước tải lại toàn bộ nội dung trang đích để đối chiếu trực tiếp.

Để khắc phục triệt để các hạn chế nêu trên, hệ thống kiểm tra hiện đại cần thực hiện quy trình xác minh hai lớp tự động hoàn toàn. Đầu tiên, văn bản đầu vào bất kỳ độ dài nào sẽ được tách thành từng câu và cụm từ đại diện một cách thông minh theo ngữ nghĩa tiếng Việt. Sau khi thu thập danh sách các đường dẫn ứng viên từ máy tìm kiếm, máy chủ sẽ tự động truy cập vào từng đường dẫn, kiểm tra mã trạng thái HTTP để loại bỏ link chết, bóc tách phần thân bài viết chính và chạy thuật toán đối chiếu chuỗi chính xác kết hợp với N-gram để phát hiện cả những câu bị thay đổi một vài từ ngữ.

Cuối cùng, kết quả trả về không chỉ dừng lại ở một con số phần trăm chung chung. Biên tập viên cần nhìn thấy rõ từng câu bị đánh dấu đỏ hoặc vàng trực tiếp trên bản thảo, kèm theo đoạn trích thực tế đang hiển thị trên trang đối thủ. Nhờ vậy, việc chỉnh sửa và làm mới nội dung trở nên nhanh chóng, minh bạch và chính xác tuyệt đối trước khi đưa bài viết lên hệ thống chính thức.

Ngoài việc kiểm tra với dữ liệu toàn Internet, bộ phận nội dung nội bộ cũng cần thường xuyên rà soát chéo thông qua Sitemap XML của chính website mình. Bằng cách tự động nạp danh sách liên kết từ Sitemap và lưu bộ nhớ đệm cục bộ, đội ngũ có thể kiểm tra hàng nghìn từ mỗi ngày hoàn toàn miễn phí mà không phụ thuộc vào hạn mức truy vấn bên ngoài. Đây là giải pháp tiết kiệm chi phí nhưng vẫn đảm bảo tiêu chuẩn chất lượng cao cho toàn bộ chiến dịch tiếp thị nội dung dài hạn.

Khi áp dụng quy trình kiểm duyệt chặt chẽ kết hợp giữa đối chiếu nội bộ và xác minh thực tế trên Google, tỷ lệ bài viết đạt chuẩn độc nhất trên 95 phần trăm sẽ tăng lên rõ rệt. Người đọc nhận được thông tin giá trị thực sự, còn website duy trì được sự tăng trưởng lưu lượng truy cập tự nhiên ổn định qua các đợt cập nhật thuật toán lớn.

Tóm lại, đầu tư vào quy trình kiểm soát trùng lặp bài bản ngay từ khâu biên tập không chỉ giúp tránh các án phạt về nội dung mỏng mà còn xây dựng nền tảng thương hiệu đáng tin cậy trong mắt khách hàng. Đội ngũ viết bài nên kết hợp linh hoạt giữa mật độ quét tiêu chuẩn cho bài đăng hàng ngày và mật độ quét sâu đối với các bài pillar quan trọng có độ dài từ hai nghìn đến ba nghìn từ trở lên.`;

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('web');
  const [config, setConfig] = useState<SearchConfig>(DEFAULT_CONFIG);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Shared editor state
  const [articleText, setArticleText] = useState('');
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [loadingExtract, setLoadingExtract] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Internal mode sources
  const [sitemapUrl, setSitemapUrl] = useState('');
  const [maxSitemapUrls, setMaxSitemapUrls] = useState(30);
  const [internalUrlsText, setInternalUrlsText] = useState('');
  const [internalDocs, setInternalDocs] = useState<InternalDocInput[]>([]);
  const internalFileRef = useRef<HTMLInputElement | null>(null);

  // Run & Progress state
  const [running, setRunning] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [report, setReport] = useState<DuplicateReport | null>(null);

  // Load config from localStorage
  useEffect(() => {
    const id = window.setTimeout(() => {
      try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<SearchConfig>;
          setConfig((prev) => ({ ...prev, ...parsed }));
        }
      } catch {
        // ignore
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  const updateConfig = (next: SearchConfig) => {
    setConfig(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const selectedEngines = useMemo<SearchEngineId[]>(() => {
    const valid = (config.engines || ['google']).filter((e): e is SearchEngineId =>
      ALL_SEARCH_ENGINES.includes(e)
    );
    return valid.length > 0 ? valid : ['google'];
  }, [config.engines]);

  const toggleEngine = (engine: SearchEngineId) => {
    const exists = selectedEngines.includes(engine);
    if (exists && selectedEngines.length === 1) return; // keep at least 1 engine selected
    const nextEngines = exists
      ? selectedEngines.filter((e) => e !== engine)
      : [...selectedEngines, engine];
    updateConfig({ ...config, engines: nextEngines });
  };

  const wordStats = useMemo(() => {
    const trimmed = articleText.trim();
    if (!trimmed) return { words: 0, sentences: 0, estQueries: 0, totalEstQueries: 0 };
    const words = trimmed.split(/\s+/).filter(Boolean).length;
    const sentences = trimmed
      .split(/[.!?\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.split(/\s+/).filter(Boolean).length >= 7).length;
    const estQueries =
      config.density === 'economy'
        ? Math.ceil(sentences / (sentences > 35 ? 3 : 2))
        : config.density === 'deep'
          ? Math.ceil(sentences * 1.25)
          : sentences;
    const autoEngineCount = selectedEngines.filter(
      (e) => e !== 'coccoc' || Boolean(config.coccocApiUrl && config.coccocApiKey)
    ).length;
    return {
      words,
      sentences,
      estQueries,
      totalEstQueries: estQueries * Math.max(1, autoEngineCount),
    };
  }, [articleText, config.density, config.coccocApiKey, config.coccocApiUrl, selectedEngines]);

  const handleExtractFromUrl = async () => {
    if (!sourceUrlInput.trim()) return;
    setErrorMsg(null);
    setLoadingExtract(true);
    try {
      const res = await fetch('/api/extract-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: sourceUrlInput.trim(), useCache: config.useCache }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không trích xuất được URL');
      setArticleText(data.content);
      setReport(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi tải URL');
    } finally {
      setLoadingExtract(false);
    }
  };

  const handleUploadMainFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/parse-file', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Không đọc được file');
      setArticleText(data.content);
      setReport(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Lỗi đọc file');
    } finally {
      e.target.value = '';
    }
  };

  const handleUploadInternalFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setErrorMsg(null);
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      try {
        const res = await fetch('/api/parse-file', { method: 'POST', body: formData });
        const data = await res.json();
        if (res.ok) {
          setInternalDocs((prev) => [
            ...prev,
            {
              id: `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
              title: data.title || file.name,
              content: data.content,
            },
          ]);
        }
      } catch {
        // skip bad file
      }
    }
    e.target.value = '';
  };

  const runStreamCheck = async (endpoint: string, payload: Record<string, unknown>) => {
    setErrorMsg(null);
    setReport(null);
    setRunning(true);
    setProgressPct(5);
    setProgressMsg('Đang khởi tạo tiến trình kiểm tra...');

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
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
          const ev = JSON.parse(trimmed) as StreamProgressEvent;

          if (ev.type === 'progress') {
            setProgressMsg(ev.message || 'Đang xử lý...');
            const cur = ev.current || 0;
            const tot = Math.max(1, ev.total || 1);
            let base = 10;
            let span = 20;
            if (ev.phase === 'searching') {
              base = 10;
              span = 40;
            } else if (ev.phase === 'fetching') {
              base = 50;
              span = 40;
            } else if (ev.phase === 'verifying') {
              base = 92;
              span = 6;
            }
            setProgressPct(Math.min(98, Math.round(base + (cur / tot) * span)));
          } else if (ev.type === 'error') {
            throw new Error(ev.error || 'Quá trình kiểm tra gặp lỗi.');
          } else if (ev.type === 'complete' && ev.report) {
            setProgressPct(100);
            setReport(ev.report);
          }
        }
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể hoàn thành kiểm tra.');
    } finally {
      setRunning(false);
    }
  };

  const handleStartCheck = () => {
    if (activeTab === 'web') {
      runStreamCheck('/api/check-web', {
        text: articleText,
        config,
      });
    } else if (activeTab === 'internal') {
      const urls = internalUrlsText
        .split('\n')
        .map((u) => u.trim())
        .filter(Boolean);

      runStreamCheck('/api/check-internal', {
        text: articleText,
        docs: internalDocs,
        urls,
        sitemapUrl,
        excludeUrl: sourceUrlInput.trim(),
        nearMatchThreshold: config.nearMatchThreshold,
        useCache: config.useCache,
        maxSitemapUrls,
      });
    }
  };

  const loadDemoInternal = () => {
    setArticleText(SAMPLE_LONG_ARTICLE);
    if (activeTab === 'internal' && internalDocs.length === 0) {
      setInternalDocs([
        {
          id: 'sample-doc-1',
          title: 'Bài nội bộ cũ: Tối ưu SEO và chống ăn thịt từ khóa 2025',
          content:
            'Một trong những sai lầm phổ biến nhất của các website tin tức và blog doanh nghiệp hiện nay là hiện tượng ăn thịt từ khóa và trùng lặp nội dung nội bộ. Khi nhiều bài viết trên cùng một tên miền khai thác chung một chủ đề với cấu trúc câu chữ tương đồng, công cụ tìm kiếm sẽ gặp khó khăn trong việc xác định đâu là trang gốc cần ưu tiên xếp hạng.\n\nNgoài ra, đội ngũ biên tập nên lập kế hoạch từ khóa rõ ràng cho từng chuyên mục để tránh trùng lặp chủ đề không đáng có.',
        },
      ]);
    }
    setReport(null);
  };

  const providerBadgeText =
    config.provider === 'serper'
      ? 'Serper Google (2.500 Free)'
      : config.provider === 'tavily'
        ? 'Tavily (1.000/tháng Free)'
        : config.provider === 'serpapi'
          ? 'SerpApi (Đa công cụ Free)'
          : 'SearXNG (Self-host Free)';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold text-slate-900 tracking-tight">
                  DeepVerify Checker
                </h1>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-100 text-emerald-800">
                  Không giới hạn số từ
                </span>
              </div>
              <p className="text-xs text-slate-500 hidden sm:block">
                Tự động tách cụm, fetch trang đích xác minh thật & lọc link chết 404
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 shadow-2xs"
            >
              <Settings className="w-4 h-4 text-indigo-600" />
              <span className="hidden md:inline">{providerBadgeText}</span>
              <span className="md:hidden">Cài đặt</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Mode Tabs */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-slate-200/70 w-fit">
          <button
            type="button"
            onClick={() => {
              setActiveTab('web');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'web'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Globe className="w-4 h-4" />
            Check Internet (Đa công cụ)
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('internal');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'internal'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <FolderSearch className="w-4 h-4" />
            Check Nội Bộ / Sitemap (100% Free)
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('pair');
              setErrorMsg(null);
            }}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all ${
              activeTab === 'pair'
                ? 'bg-white text-indigo-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowLeftRight className="w-4 h-4" />
            So sánh 1-1
          </button>
        </div>

        {activeTab === 'pair' ? (
          <PairCompareTab nearMatchThreshold={config.nearMatchThreshold} />
        ) : activeTab === 'internal' ? (
          <SiteAuditTab
            nearMatchThreshold={config.nearMatchThreshold}
            useCache={config.useCache}
            geminiApiKey={config.geminiApiKey}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : (
          <div className="space-y-6">
            {/* Input Panel */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Main Article Editor */}
              <div className="lg:col-span-12 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Nội dung bài viết cần kiểm tra
                    </h2>
                    <p className="text-xs text-slate-500">
                      Dán toàn bộ bài viết (2.000, 5.000+ từ đều chạy tự động trong 1 lần bấm)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".txt,.md,.docx"
                      onChange={handleUploadMainFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <FileUp className="w-3.5 h-3.5" />
                      Tải .docx / .txt
                    </button>
                    <button
                      type="button"
                      onClick={loadDemoInternal}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 hover:bg-indigo-100"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      Dán bài mẫu
                    </button>
                    {articleText && (
                      <button
                        type="button"
                        onClick={() => {
                          setArticleText('');
                          setReport(null);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-500 hover:text-rose-600 hover:border-rose-200"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Xóa
                      </button>
                    )}
                  </div>
                </div>

                {/* Multi-Engine Selector Bar (Web Tab) */}
                {activeTab === 'web' && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Chọn công cụ tìm kiếm để quét chéo ({selectedEngines.length}/5):
                      </span>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() =>
                            updateConfig({
                              ...config,
                              engines: ['google', 'bing', 'yandex', 'duckduckgo', 'coccoc'],
                            })
                          }
                          className="text-indigo-600 hover:underline font-medium"
                        >
                          Chọn tất cả
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => updateConfig({ ...config, engines: ['google'] })}
                          className="text-slate-500 hover:text-slate-800"
                        >
                          Chỉ Google
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {ALL_SEARCH_ENGINES.map((eng) => {
                        const meta = SEARCH_ENGINE_META[eng];
                        const active = selectedEngines.includes(eng);
                        return (
                          <button
                            key={eng}
                            type="button"
                            onClick={() => toggleEngine(eng)}
                            title={meta.backendHint}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-all ${
                              active
                                ? `${meta.badgeClass} ring-1 ring-inset ring-current/20 shadow-2xs`
                                : 'border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700'
                            }`}
                          >
                            <span
                              className={`w-2 h-2 rounded-full ${
                                active ? meta.dotClass : 'bg-slate-300'
                              }`}
                            />
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>

                    {selectedEngines.some((e) => e === 'bing' || e === 'yandex' || e === 'duckduckgo') &&
                      !config.serpapiKey &&
                      config.provider !== 'serpapi' &&
                      config.provider !== 'searxng' && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200/80 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span>
                            Để quét tự động <strong>Bing / Yandex / DuckDuckGo</strong>, hãy nhập thêm 1{' '}
                            <strong>SerpApi Key</strong> (miễn phí 250 lượt/tháng) trong Cài đặt.
                          </span>
                          <button
                            type="button"
                            onClick={() => setSettingsOpen(true)}
                            className="font-semibold text-indigo-700 hover:underline shrink-0"
                          >
                            Nhập Key ngay →
                          </button>
                        </p>
                      )}

                    {selectedEngines.includes('coccoc') &&
                      (!config.coccocApiUrl || !config.coccocApiKey) && (
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200/80 rounded-lg px-2.5 py-1.5">
                          <strong>Cốc Cốc:</strong> Nếu chưa có Cốc Cốc Search API doanh nghiệp, hệ thống vẫn tạo sẵn nút{' '}
                          <strong>đối chiếu 1-click trực tiếp trên Cốc Cốc</strong> cho từng câu trong báo cáo kết quả.
                        </p>
                      )}
                  </div>
                )}

                {/* Extract from URL bar */}
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={sourceUrlInput}
                    onChange={(e) => setSourceUrlInput(e.target.value)}
                    placeholder="Hoặc dán URL bài viết để tự động bóc tách nội dung..."
                    className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={handleExtractFromUrl}
                    disabled={loadingExtract || !sourceUrlInput.trim()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {loadingExtract ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Globe className="w-3.5 h-3.5" />
                    )}
                    Lấy bài từ URL
                  </button>
                </div>

                {/* Textarea */}
                <textarea
                  value={articleText}
                  onChange={(e) => setArticleText(e.target.value)}
                  rows={12}
                  placeholder="Dán bài viết tiếng Việt hoặc tiếng Anh vào đây... Hệ thống tự động chia cụm câu ngầm, đối chiếu trực tiếp với HTML thật của trang đích và loại bỏ link chết."
                  className="w-full rounded-xl border border-slate-200 p-4 text-sm leading-relaxed text-slate-800 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />

                {/* Footer metrics + Submit */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                      <FileText className="w-3.5 h-3.5 text-indigo-600" />
                      {wordStats.words.toLocaleString('vi-VN')} từ
                    </span>
                    <span>• {wordStats.sentences} câu đủ dài</span>
                    {activeTab === 'web' && (
                      <span>
                        • Dự kiến ~<strong className="text-slate-700">{wordStats.totalEstQueries}</strong> truy vấn
                        {selectedEngines.length > 1
                          ? ` (${wordStats.estQueries} cụm × ${selectedEngines.length} công cụ, ${config.density})`
                          : ` (${config.density})`}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {activeTab === 'web' && (
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                      >
                        Đổi nguồn / API Key
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleStartCheck}
                      disabled={running || articleText.trim().length < 20}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition-colors"
                    >
                      {running ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          Đang kiểm tra...
                        </>
                      ) : (
                        <>
                          <Search className="w-4 h-4" />
                          {activeTab === 'web'
                            ? selectedEngines.length === 1
                              ? `Kiểm tra trên ${SEARCH_ENGINE_META[selectedEngines[0]].label} ngay`
                              : `Kiểm tra trên ${selectedEngines.length} công cụ ngay`
                            : 'Kiểm tra trùng lặp nội bộ'}
                        </>
                      )}
                    </button>
                  </div>
                </div>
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
              <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span>{errorMsg}</span>
                {(errorMsg.includes('API Key') || errorMsg.includes('SerpApi Key')) && (
                  <button
                    type="button"
                    onClick={() => setSettingsOpen(true)}
                    className="shrink-0 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
                  >
                    Mở Cài đặt nhập Key
                  </button>
                )}
              </div>
            )}

            {/* Report Results */}
            {report && <ReportView originalText={articleText} report={report} />}
          </div>
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        config={config}
        onChange={updateConfig}
      />
    </div>
  );
}
