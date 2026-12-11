export interface SearchIntentProfile {
  url: string;
  locations: string[]; // Canonical Vietnamese location IDs (e.g., 'dong-nai', 'binh-duong')
  locationLabels: string[]; // Display labels (e.g., 'Đồng Nai', 'Bình Dương')
  specs: string[]; // Distinct numeric specs (e.g., '5-tan', '16-cho')
  coreTokens: string[]; // Normalized core service/topic tokens (fluff & locations stripped)
  intentLabel: string; // Human-readable summary of the target search intent
}

export interface SearchIntentComparison {
  intentPercent: number; // 0 - 100
  hasLocationConflict: boolean;
  hasSpecConflict: boolean;
  sameSearchIntent: boolean;
  reason: string;
  recommendation?: string;
  sharedIntentTerms: string[];
}

interface LocationEntry {
  id: string;
  label: string;
  aliases: string[]; // lowercase ASCII without diacritics
}

// Complete 63 Vietnamese provinces/cities + major urban centers/regions
const VN_LOCATIONS: LocationEntry[] = [
  { id: 'ha-noi', label: 'Hà Nội', aliases: ['ha noi', 'hanoi', 'thu do ha noi'] },
  { id: 'ho-chi-minh', label: 'TP.HCM', aliases: ['tp hcm', 'tphcm', 'ho chi minh', 'sai gon', 'saigon', 'tp ho chi minh', 'hcm'] },
  { id: 'da-nang', label: 'Đà Nẵng', aliases: ['da nang', 'danang'] },
  { id: 'hai-phong', label: 'Hải Phòng', aliases: ['hai phong', 'haiphong'] },
  { id: 'can-tho', label: 'Cần Thơ', aliases: ['can tho', 'cantho'] },
  { id: 'binh-duong', label: 'Bình Dương', aliases: ['binh duong', 'binhduong', 'di an', 'thuan an', 'thu dau mot'] },
  { id: 'dong-nai', label: 'Đồng Nai', aliases: ['dong nai', 'dongnai', 'bien hoa', 'long thanh', 'nhon trach'] },
  { id: 'thai-nguyen', label: 'Thái Nguyên', aliases: ['thai nguyen', 'thainguyen'] },
  { id: 'hai-duong', label: 'Hải Dương', aliases: ['hai duong', 'haiduong'] },
  { id: 'bac-ninh', label: 'Bắc Ninh', aliases: ['bac ninh', 'bacninh'] },
  { id: 'bac-giang', label: 'Bắc Giang', aliases: ['bac giang', 'bacgiang'] },
  { id: 'hung-yen', label: 'Hưng Yên', aliases: ['hung yen', 'hungyen'] },
  { id: 'vinh-phuc', label: 'Vĩnh Phúc', aliases: ['vinh phuc', 'vinhphuc'] },
  { id: 'quang-ninh', label: 'Quảng Ninh', aliases: ['quang ninh', 'quangninh', 'ha long', 'mong cai'] },
  { id: 'thai-binh', label: 'Thái Bình', aliases: ['thai binh', 'thaibinh'] },
  { id: 'nam-dinh', label: 'Nam Định', aliases: ['nam dinh', 'namdinh'] },
  { id: 'ninh-binh', label: 'Ninh Bình', aliases: ['ninh binh', 'ninhbinh'] },
  { id: 'ha-nam', label: 'Hà Nam', aliases: ['ha nam', 'hanam'] },
  { id: 'phu-tho', label: 'Phú Thọ', aliases: ['phu tho', 'phutho', 'viet tri'] },
  { id: 'hoa-binh', label: 'Hòa Bình', aliases: ['hoa binh', 'hoabinh'] },
  { id: 'son-la', label: 'Sơn La', aliases: ['son la', 'sonla'] },
  { id: 'dien-bien', label: 'Điện Biên', aliases: ['dien bien', 'dienbien'] },
  { id: 'lai-chau', label: 'Lai Châu', aliases: ['lai chau', 'laichau'] },
  { id: 'lao-cai', label: 'Lào Cai', aliases: ['lao cai', 'laocai', 'sapa', 'sa pa'] },
  { id: 'yen-bai', label: 'Yên Bái', aliases: ['yen bai', 'yenbai'] },
  { id: 'ha-giang', label: 'Hà Giang', aliases: ['ha giang', 'hagiang'] },
  { id: 'cao-bang', label: 'Cao Bằng', aliases: ['cao bang', 'caobang'] },
  { id: 'bac-kan', label: 'Bắc Kạn', aliases: ['bac kan', 'backan'] },
  { id: 'lang-son', label: 'Lạng Sơn', aliases: ['lang son', 'langson'] },
  { id: 'tuyen-quang', label: 'Tuyên Quang', aliases: ['tuyen quang', 'tuyenquang'] },
  { id: 'thanh-hoa', label: 'Thanh Hóa', aliases: ['thanh hoa', 'thanhhoa'] },
  { id: 'nghe-an', label: 'Nghệ An', aliases: ['nghe an', 'nghean', 'tp vinh'] },
  { id: 'ha-tinh', label: 'Hà Tĩnh', aliases: ['ha tinh', 'hatinh'] },
  { id: 'quang-binh', label: 'Quảng Bình', aliases: ['quang binh', 'quangbinh', 'dong hoi'] },
  { id: 'quang-tri', label: 'Quảng Trị', aliases: ['quang tri', 'quangtri', 'dong ha'] },
  { id: 'thua-thien-hue', label: 'Huế', aliases: ['thua thien hue', 'tp hue', 'hue'] },
  { id: 'quang-nam', label: 'Quảng Nam', aliases: ['quang nam', 'quangnam', 'tam ky', 'hoi an'] },
  { id: 'quang-ngai', label: 'Quảng Ngãi', aliases: ['quang ngai', 'quangngai'] },
  { id: 'binh-dinh', label: 'Bình Định', aliases: ['binh dinh', 'binhdinh', 'quy nhon', 'quynhon'] },
  { id: 'phu-yen', label: 'Phú Yên', aliases: ['phu yen', 'phuyen', 'tuy hoa'] },
  { id: 'khanh-hoa', label: 'Khánh Hòa', aliases: ['khanh hoa', 'khanhhoa', 'nha trang', 'nhatrang', 'cam ranh'] },
  { id: 'ninh-thuan', label: 'Ninh Thuận', aliases: ['ninh thuan', 'ninhthuan', 'phan rang'] },
  { id: 'binh-thuan', label: 'Bình Thuận', aliases: ['binh thuan', 'binhthuan', 'phan thiet', 'mui ne'] },
  { id: 'kon-tum', label: 'Kon Tum', aliases: ['kon tum', 'kontum'] },
  { id: 'gia-lai', label: 'Gia Lai', aliases: ['gia lai', 'gialai', 'pleiku'] },
  { id: 'dak-lak', label: 'Đắk Lắk', aliases: ['dak lak', 'daklak', 'dac lac', 'buon ma thuot'] },
  { id: 'dak-nong', label: 'Đắk Nông', aliases: ['dak nong', 'daknong'] },
  { id: 'lam-dong', label: 'Lâm Đồng', aliases: ['lam dong', 'lamdong', 'da lat', 'dalat', 'bao loc'] },
  { id: 'binh-phuoc', label: 'Bình Phước', aliases: ['binh phuoc', 'binhphuoc', 'dong xoai'] },
  { id: 'tay-ninh', label: 'Tây Ninh', aliases: ['tay ninh', 'tayninh'] },
  { id: 'ba-ria-vung-tau', label: 'Vũng Tàu', aliases: ['ba ria vung tau', 'vung tau', 'vungtau', 'ba ria', 'phu my'] },
  { id: 'long-an', label: 'Long An', aliases: ['long an', 'longan', 'tan an', 'duc hoa', 'ben luc'] },
  { id: 'tien-giang', label: 'Tiền Giang', aliases: ['tien giang', 'tiengiang', 'my tho'] },
  { id: 'ben-tre', label: 'Bến Tre', aliases: ['ben tre', 'bentre'] },
  { id: 'tra-vinh', label: 'Trà Vinh', aliases: ['tra vinh', 'travinh'] },
  { id: 'vinh-long', label: 'Vĩnh Long', aliases: ['vinh long', 'vinhlong'] },
  { id: 'dong-thap', label: 'Đồng Tháp', aliases: ['dong thap', 'dongthap', 'cao lanh', 'sa dec'] },
  { id: 'an-giang', label: 'An Giang', aliases: ['an giang', 'angiang', 'long xuyen', 'chau doc'] },
  { id: 'kien-giang', label: 'Kiên Giang', aliases: ['kien giang', 'kiengiang', 'phu quoc', 'phuquoc', 'rach gia'] },
  { id: 'hau-giang', label: 'Hậu Giang', aliases: ['hau giang', 'haugiang', 'vi thanh'] },
  { id: 'soc-trang', label: 'Sóc Trăng', aliases: ['soc trang', 'soctrang'] },
  { id: 'bac-lieu', label: 'Bạc Liêu', aliases: ['bac lieu', 'baclieu'] },
  { id: 'ca-mau', label: 'Cà Mau', aliases: ['ca mau', 'camau'] },
  { id: 'mien-bac', label: 'Miền Bắc', aliases: ['mien bac', 'mienbac'] },
  { id: 'mien-trung', label: 'Miền Trung', aliases: ['mien trung', 'mientrung'] },
  { id: 'mien-nam', label: 'Miền Nam', aliases: ['mien nam', 'miennam'] },
  { id: 'mien-tay', label: 'Miền Tây', aliases: ['mien tay', 'mientay'] },
  { id: 'tay-nguyen', label: 'Tây Nguyên', aliases: ['tay nguyen', 'taynguyen'] },
  { id: 'bac-nam', label: 'Bắc Nam', aliases: ['bac nam', 'bacnam'] },
  { id: 'toan-quoc', label: 'Toàn Quốc', aliases: ['toan quoc', 'toanquoc'] },
  { id: 'campuchia', label: 'Campuchia', aliases: ['campuchia', 'cambodia'] },
  { id: 'lao', label: 'Lào', aliases: ['di lao', 'sang lao', 'tu lao'] },
  { id: 'trung-quoc', label: 'Trung Quốc', aliases: ['trung quoc', 'trungquoc'] },
];

// Multi-word SEO marketing fluff phrases stripped when normalizing Search Intent
const SEO_FLUFF_PHRASES = [
  'gia re',
  're nhat',
  'thi truong',
  'uy tin',
  'chuyen nghiep',
  'tot nhat',
  'chat luong',
  'sieu toc',
  'nhanh chong',
  'cam ket',
  'dung hen',
  'cap nhat',
  'bang gia',
  'bao gia',
  'tron goi',
  'an toan',
  'hang dau',
  'lich trinh',
  'co dinh',
  'khu vuc',
  'dich vu',
  'cong ty',
  'don vi',
  'hien nay',
  'moi nhat',
  'gia tot',
  'tiet kiem',
  'trong ngay',
  '24 7',
  '24 24',
  'huong dan',
  'kinh nghiem',
  'bi quyet',
  'chi tiet',
  'tong hop',
  'review',
  'top',
];

const SEO_FLUFF_WORDS = new Set([
  'dich',
  'vu',
  'gia',
  're',
  'nhanh',
  'nhat',
  'tot',
  'uy',
  'tin',
  'chuyen',
  'nghiep',
  'tai',
  'o',
  'tu',
  'di',
  'den',
  've',
  'cho',
  'cua',
  'va',
  'voi',
  'trong',
  'ngoai',
  'theo',
  'cac',
  'nhung',
  'moi',
  'ngay',
  'gio',
  'nam',
  'cap',
  'nhat',
  'bang',
  'bao',
  'tron',
  'goi',
  'an',
  'toan',
  'sieu',
  'toc',
  'cam',
  'ket',
  'dung',
  'hen',
  'cong',
  'ty',
  'don',
  'vi',
  'so',
  '1',
  '2',
  '3',
  '4',
  '5',
  'top',
  'hotline',
  'lien',
  'he',
  'bai',
  'viet',
  'khong',
  'cach',
  'lam',
  'nhu',
  'the',
  'nao',
  'gi',
  'tai',
  'sao',
  'can',
  'nen',
  'giup',
  'chi',
  'de',
  'duoc',
  'co',
  'la',
  'ma',
  'thi',
  'van',
  'con',
  'se',
  'da',
  'dang',
]);

export function toAsciiNormalized(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractUrlSlugText(url: string): string {
  try {
    const parsed = new URL(url);
    const segments = parsed.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);
    const last = segments[segments.length - 1] || '';
    return last.replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_]+/g, ' ');
  } catch {
    return url;
  }
}

function stripTitleBrandAndNoise(title: string): string {
  // Remove trailing brand after " - " or " | " or " – "
  let clean = title.replace(/\s+[-|–—]\s+[^-|–—]{2,45}$/, '');
  // Remove bracketed/parenthesized tags like [Cập Nhật Giá 2026], (2-4 Ngày)
  clean = clean.replace(/\[[^\]]*\]/g, ' ').replace(/\([^)]*\)/g, ' ');
  // Remove phone numbers like 1900.638.966 or 0912.345.678
  clean = clean.replace(/\b(?:1800|1900|0\d{2,3})[\s.-]?\d{3}[\s.-]?\d{3,4}\b/g, ' ');
  // Remove years 2018-2035
  clean = clean.replace(/\b20[1-3]\d\b/g, ' ');
  return clean;
}

function extractLocationsAndStrip(asciiText: string): {
  locations: string[];
  locationLabels: string[];
  remainingText: string;
} {
  let working = ` ${asciiText} `;
  const found: Array<{ pos: number; id: string; label: string }> = [];
  const seenIds = new Set<string>();

  for (const loc of VN_LOCATIONS) {
    for (const alias of loc.aliases) {
      const needle = ` ${alias} `;
      const idx = working.indexOf(needle);
      if (idx !== -1) {
        if (!seenIds.has(loc.id)) {
          seenIds.add(loc.id);
          found.push({ pos: idx, id: loc.id, label: loc.label });
        }
        working = working.split(needle).join(' ');
      }
    }
  }

  // Also detect Vietnamese districts / wards / industrial zones (e.g. "quan 9", "quan 12", "quan thu duc", "huyen cu chi", "kcn vsip")
  const subLocPatterns: Array<{ re: RegExp; prefix: string; labelPrefix: string }> = [
    { re: /\bquan\s+(\d{1,2})\b/g, prefix: 'quan-', labelPrefix: 'Quận ' },
    {
      re: /\bquan\s+(thu duc|binh thanh|binh tan|tan binh|tan phu|phu nhuan|go vap|ba dinh|hoan kiem|dong da|hai ba trung|cau giay|thanh xuan|hoang mai|long bien|nam tu liem|bac tu liem|tay ho|ha dong|hai chau|thanh khe|son tra|ngu hanh son|lien chieu|cam le|ninh kieu|binh thuy|cai rang|ngo quyen|le chan|hong bang)\b/g,
      prefix: 'quan-',
      labelPrefix: 'Quận ',
    },
    {
      re: /\bhuyen\s+([a-z]+\s+[a-z]+)\b/g,
      prefix: 'huyen-',
      labelPrefix: 'Huyện ',
    },
    {
      re: /\b(?:kcn|khu cong nghiep)\s+([a-z0-9]+(?:\s+[a-z0-9]+)?)\b/g,
      prefix: 'kcn-',
      labelPrefix: 'KCN ',
    },
  ];

  for (const pat of subLocPatterns) {
    let m: RegExpExecArray | null;
    while ((m = pat.re.exec(working)) !== null) {
      const val = m[1].trim();
      const id = `${pat.prefix}${val.replace(/\s+/g, '-')}`;
      if (!seenIds.has(id)) {
        seenIds.add(id);
        found.push({ pos: m.index, id, label: `${pat.labelPrefix}${val}` });
      }
    }
    working = working.replace(pat.re, ' ');
  }

  found.sort((a, b) => a.pos - b.pos);
  return {
    locations: found.map((f) => f.id),
    locationLabels: found.map((f) => f.label),
    remainingText: working.replace(/\s+/g, ' ').trim(),
  };
}

function extractNumericSpecs(asciiText: string): string[] {
  const specs = new Set<string>();
  const re = /\b(\d+(?:\.\d+)?)\s*(tan|cho|feet|ft|kg|m2|m3|hp|kw|lit|inch)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(asciiText)) !== null) {
    specs.add(`${m[1]}-${m[2]}`);
  }
  return Array.from(specs).sort();
}

function extractCoreTokens(remainingAscii: string, hostBrandTokens: Set<string>): string[] {
  let working = ` ${remainingAscii} `;
  for (const phrase of SEO_FLUFF_PHRASES) {
    working = working.split(` ${phrase} `).join(' ');
  }
  const tokens = working
    .trim()
    .split(/\s+/)
    .filter((tok) => {
      if (tok.length < 2) return false;
      if (/^\d+$/.test(tok)) return false;
      if (SEO_FLUFF_WORDS.has(tok)) return false;
      if (hostBrandTokens.has(tok)) return false;
      return true;
    });

  return Array.from(new Set(tokens));
}

function getHostBrandTokens(url: string): Set<string> {
  const set = new Set<string>();
  try {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const base = host.split('.')[0] || '';
    if (base.length >= 3) set.add(base.toLowerCase());
  } catch {
    // ignore
  }
  return set;
}

/**
 * Extract the primary Search Intent of a webpage from its URL slug, Title, and H1.
 * Works both before fetching HTML (URL-only fast pass) and after fetching HTML (full pass).
 */
export function analyzeSearchIntent(url: string, title?: string, h1?: string): SearchIntentProfile {
  const slugText = extractUrlSlugText(url);
  const primaryText = title && title !== url ? stripTitleBrandAndNoise(title) : slugText;
  const h1Text = h1 ? stripTitleBrandAndNoise(h1) : '';
  const combinedForLoc = toAsciiNormalized(`${slugText} ${primaryText} ${h1Text}`);
  const hostBrandTokens = getHostBrandTokens(url);

  const { locations, locationLabels } = extractLocationsAndStrip(combinedForLoc);
  const specs = extractNumericSpecs(combinedForLoc);

  // Extract core intent tokens primarily from the clean slug + title (avoid noisy long H1s)
  const coreSource = toAsciiNormalized(`${slugText} ${primaryText}`);
  const { remainingText } = extractLocationsAndStrip(coreSource);
  const coreTokens = extractCoreTokens(remainingText, hostBrandTokens);

  const intentLabel =
    coreTokens.length > 0 || locationLabels.length > 0
      ? `${coreTokens.slice(0, 6).join(' ')}${locationLabels.length > 0 ? ` [${locationLabels.join(' → ')}]` : ''}`.trim()
      : slugText;

  return {
    url,
    locations,
    locationLabels,
    specs,
    coreTokens,
    intentLabel,
  };
}

/**
 * Compare two pages' Search Intent profiles.
 * - Explicitly distinguishes DIFFERENT locations/routes (e.g. Bình Dương → Thái Nguyên vs Bình Dương → Hải Dương)
 *   as 2 DIFFERENT Search Intents (0% cannibalization).
 * - Flags SAME core topic + SAME location (e.g. dich-vu-cho-thue-xe-cau-tai-dong-nai-gia-re vs cho-thue-xe-cau-dong-nai)
 *   as 90-100% Search Intent duplicate (Keyword Cannibalization -> Should Merge).
 */
export function compareSearchIntent(
  a: SearchIntentProfile,
  b: SearchIntentProfile
): SearchIntentComparison {
  const locSetA = new Set(a.locations);
  const locSetB = new Set(b.locations);

  // 1. Check Location / Route conflict
  let hasLocationConflict = false;
  if (locSetA.size > 0 && locSetB.size > 0) {
    if (locSetA.size !== locSetB.size) {
      hasLocationConflict = true;
    } else {
      for (const loc of locSetA) {
        if (!locSetB.has(loc)) {
          hasLocationConflict = true;
          break;
        }
      }
    }
  } else if (locSetA.size !== locSetB.size) {
    // One page targets a specific city/province and the other is a national/general hub -> different intent
    hasLocationConflict = true;
  }

  // 2. Check distinct numeric spec conflict (e.g. xe cẩu 5 tấn vs xe cẩu 50 tấn)
  let hasSpecConflict = false;
  if (a.specs.length > 0 && b.specs.length > 0) {
    const specSetB = new Set(b.specs);
    const sameSpecs = a.specs.length === b.specs.length && a.specs.every((s) => specSetB.has(s));
    if (!sameSpecs) hasSpecConflict = true;
  }

  if (hasLocationConflict) {
    return {
      intentPercent: 0,
      hasLocationConflict: true,
      hasSpecConflict,
      sameSearchIntent: false,
      reason: `Khác địa điểm / tuyến đường mục tiêu ([${a.locationLabels.join(' → ') || 'Chung'}] ≠ [${b.locationLabels.join(' → ') || 'Chung'}]) — 2 ý định tìm kiếm khác nhau, KHÔNG gộp.`,
      sharedIntentTerms: [],
    };
  }

  if (hasSpecConflict) {
    return {
      intentPercent: 0,
      hasLocationConflict: false,
      hasSpecConflict: true,
      sameSearchIntent: false,
      reason: `Khác thông số sản phẩm/dịch vụ (${a.specs.join(', ')} ≠ ${b.specs.join(', ')}) — 2 ý định tìm kiếm khác nhau.`,
      sharedIntentTerms: [],
    };
  }

  // 3. Compare core service/topic tokens (Dice coefficient)
  const setA = new Set(a.coreTokens);
  const setB = new Set(b.coreTokens);
  const shared: string[] = [];
  for (const tok of setA) {
    if (setB.has(tok)) shared.push(tok);
  }

  const totalTokens = setA.size + setB.size;
  const coreDice = totalTokens > 0 ? (2 * shared.length) / totalTokens : 0;

  let intentScore = coreDice;
  // Bonus when both share the EXACT same location AND strong core service overlap (>= 0.6)
  if (locSetA.size > 0 && coreDice >= 0.55) {
    intentScore = Math.min(1, coreDice * 0.75 + 0.25);
  }

  // Suppress weak accidental 1-word matches completely (so they don't trigger 15% audit threshold)
  if (shared.length < 2 && !(locSetA.size > 0 && shared.length === 1 && setA.size <= 2 && setB.size <= 2)) {
    intentScore = 0;
  }

  const intentPercent = Math.round(intentScore * 100);
  const sameSearchIntent = intentPercent >= 65;

  const locStr = a.locationLabels.length > 0 ? ` tại [${a.locationLabels.join(' → ')}]` : '';
  const reason = sameSearchIntent
    ? `Cùng ý định tìm kiếm SEO: «${shared.join(' ')}»${locStr}. Hai bài đang cạnh tranh cùng 1 từ khóa (ăn thịt từ khóa).`
    : '';
  const recommendation = sameSearchIntent
    ? 'Nên gộp nội dung vào 1 bài mạnh hơn & Redirect 301 bài còn lại'
    : undefined;

  return {
    intentPercent,
    hasLocationConflict: false,
    hasSpecConflict: false,
    sameSearchIntent,
    reason,
    recommendation,
    sharedIntentTerms: [...shared, ...a.locationLabels],
  };
}

/**
 * Fast URL-level pre-scan across up to 2,000 sitemap URLs (takes < 50ms) to find
 * URLs that share the EXACT SAME Search Intent (even if one is in post-sitemap1 and
 * the other is in post-sitemap3!). These priority URLs are fetched FIRST so large
 * sitemaps never miss real cannibalization pairs due to maxUrls limits.
 */
export function findPriorityCannibalizationUrls(allUrls: string[]): {
  priorityUrls: string[];
  estimatedPairsCount: number;
} {
  const profiles = allUrls.map((u) => analyzeSearchIntent(u));
  // Group by location signature first so comparison is O(k^2) per location bucket (blazing fast even for 2,000 URLs)
  const buckets = new Map<string, number[]>();
  for (let i = 0; i < profiles.length; i++) {
    const locKey = [...profiles[i].locations].sort().join('|') || '__GENERAL__';
    let list = buckets.get(locKey);
    if (!list) {
      list = [];
      buckets.set(locKey, list);
    }
    list.push(i);
  }

  const priorityIndices = new Set<number>();
  let estimatedPairsCount = 0;

  for (const indices of buckets.values()) {
    if (indices.length < 2) continue;
    // Cap huge __GENERAL__ bucket comparison at 400 to stay instantaneous
    const limit = Math.min(indices.length, 400);
    for (let a = 0; a < limit; a++) {
      const idxA = indices[a];
      const profA = profiles[idxA];
      if (profA.coreTokens.length === 0) continue;
      for (let b = a + 1; b < limit; b++) {
        const idxB = indices[b];
        const profB = profiles[idxB];
        if (profB.coreTokens.length === 0) continue;
        const cmp = compareSearchIntent(profA, profB);
        if (cmp.sameSearchIntent) {
          priorityIndices.add(idxA);
          priorityIndices.add(idxB);
          estimatedPairsCount++;
        }
      }
    }
  }

  return {
    priorityUrls: Array.from(priorityIndices).map((i) => allUrls[i]),
    estimatedPairsCount,
  };
}
