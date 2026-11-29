import { CATEGORY_GROUPS, groupOf } from './websearch.categories';

export interface WebProduct {
  id: string;
  title: string;
  /** Shown as it is in the store ("$ 49"). */
  price: string;
  image: string;
  /** The shop that sells it (Zara, Amazon ...). */
  store: string;
  /** The page of the product at that shop; empty for demo results. */
  url: string;
  /** One of the store's own category keys (shoes, tshirts, jeans, hoodie ...) or empty. */
  category: string;
}

export interface WebSearchResult {
  provider: 'serpapi' | 'demo';
  /** True when the results are sample data, not real shops (no search key is set). */
  demo: boolean;
  results: WebProduct[];
}

type Fetcher = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface WebSearchOptions {
  provider?: string;
  serpApiKey?: string;
  fetcher?: Fetcher;
  /** Cache time in ms (0 = no cache). */
  cacheMs?: number;
}

const TIMEOUT_MS = 8000;

function money(value: number | undefined, fallback: string | undefined): string {
  if (typeof value === 'number' && Number.isFinite(value)) return `$ ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  return (fallback ?? '').toString();
}

export class WebSearchService {
  private readonly cache = new Map<string, { at: number; value: WebSearchResult }>();
  private readonly provider: string;
  private readonly key: string;
  private readonly fetcher: Fetcher;
  private readonly cacheMs: number;

  public constructor(options: WebSearchOptions = {}) {
    this.key = (options.serpApiKey ?? process.env.SERPAPI_KEY ?? '').trim();
    const wanted = (options.provider ?? process.env.WEB_SEARCH_PROVIDER ?? '').trim().toLowerCase();
    this.provider = wanted === 'serpapi' && this.key ? 'serpapi' : 'demo';
    this.fetcher = options.fetcher ?? ((url, init) => fetch(url, init) as ReturnType<Fetcher>);
    this.cacheMs = options.cacheMs ?? 10 * 60 * 1000;
  }

  public async search(rawQuery: string, language = 'en'): Promise<WebSearchResult> {
    const query = rawQuery.trim().slice(0, 80);
    if (!query) return { provider: this.provider as 'serpapi' | 'demo', demo: this.provider === 'demo', results: [] };
    const cacheKey = `${this.provider}|${language}|${query.toLowerCase()}`;
    const hit = this.cache.get(cacheKey);
    if (hit && Date.now() - hit.at < this.cacheMs) return hit.value;

    const value = this.provider === 'serpapi' ? await this.searchSerp(query, language) : await this.searchDemo(query);
    if (this.cacheMs > 0 && value.results.length > 0) this.cache.set(cacheKey, { at: Date.now(), value });
    return value;
  }

  private async getJson(url: string): Promise<unknown> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await this.fetcher(url, { signal: controller.signal });
      if (!response.ok) throw new Error(`The search service answered ${response.status}`);
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  /** Google Shopping through SerpAPI: real products from real shops. */
  private async searchSerp(query: string, language: string): Promise<WebSearchResult> {
    const params = new URLSearchParams({
      engine: 'google_shopping',
      q: query,
      hl: language === 'ar' ? 'ar' : 'en',
      api_key: this.key
    });
    const json = (await this.getJson(`https://serpapi.com/search.json?${params.toString()}`)) as {
      shopping_results?: Array<Record<string, unknown>>;
    };
    const rows = Array.isArray(json.shopping_results) ? json.shopping_results : [];
    const results: WebProduct[] = rows.slice(0, 24).flatMap((row, index) => {
      const title = String(row.title ?? '').trim();
      const image = String(row.thumbnail ?? '').trim();
      const url = String(row.link ?? row.product_link ?? '').trim();
      if (!title || !image) return [];
      return [
        {
          id: `web-${String(row.product_id ?? index)}`,
          title,
          price: money(row.extracted_price as number | undefined, row.price as string | undefined),
          image,
          store: String(row.source ?? '').trim(),
          url,
          category: groupOf(`${query} ${title}`)?.key ?? ''
        }
      ];
    });
    return { provider: 'serpapi', demo: false, results };
  }

  /** Keyless sample data (DummyJSON): lets the whole flow work before a search key is set. */
  private async searchDemo(query: string): Promise<WebSearchResult> {
    const group = groupOf(query);
    const urls = group
      ? group.demoSlugs.map(slug => `https://dummyjson.com/products/category/${slug}?limit=12`)
      : [`https://dummyjson.com/products/search?q=${encodeURIComponent(query)}&limit=12`];
    const pages = await Promise.all(urls.map(url => this.getJson(url).catch(() => ({ products: [] }))));
    const results: WebProduct[] = [];
    for (const page of pages as Array<{ products?: Array<Record<string, unknown>> }>) {
      for (const row of page.products ?? []) {
        const title = String(row.title ?? '').trim();
        const image = String(row.thumbnail ?? '').trim();
        if (!title || !image) continue;
        const kind = CATEGORY_GROUPS.find(entry => entry.demoSlugs.includes(String(row.category ?? '')));
        results.push({
          id: `demo-${String(row.id)}`,
          title,
          price: money(row.price as number | undefined, undefined),
          image,
          store: String(row.brand ?? 'Demo shop'),
          url: '',
          category: (group ?? kind)?.key ?? ''
        });
      }
    }
    return { provider: 'demo', demo: true, results };
  }
}
