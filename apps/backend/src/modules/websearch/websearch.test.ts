import { groupOf, sameKind } from './websearch.categories';
import { WebSearchService } from './websearch.service';

describe('categories', () => {
  it('knows English and Arabic words for the same kind', () => {
    expect(groupOf('أحذية رياضية')?.key).toBe('shoes');
    expect(groupOf('white sneakers')?.key).toBe('shoes');
    expect(groupOf('laptop')).toBeUndefined();
    expect(sameKind('أحذية', 'Running Sneakers')).toBe(true);
    expect(sameKind('shoes', 'Regular Fit Polo')).toBe(false);
  });
});

describe('WebSearchService', () => {
  it('maps SerpAPI shopping results and sorts them into a category', async () => {
    const calls: string[] = [];
    const service = new WebSearchService({
      provider: 'serpapi',
      serpApiKey: 'test-key',
      cacheMs: 0,
      fetcher: async url => {
        calls.push(url);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            shopping_results: [
              { title: 'Nike Air Sneaker', extracted_price: 89.5, thumbnail: 'https://img/x.jpg', source: 'Nike', link: 'https://nike.com/p/1' },
              { title: 'No picture', extracted_price: 5 }
            ]
          })
        };
      }
    });
    const out = await service.search('shoes', 'en');
    expect(out.demo).toBe(false);
    expect(out.results).toHaveLength(1);
    expect(out.results[0]).toMatchObject({ title: 'Nike Air Sneaker', price: '$ 89.5', store: 'Nike', url: 'https://nike.com/p/1', category: 'shoes' });
    expect(calls[0]).toContain('engine=google_shopping');
  });

  it('uses sample data without a key and marks it as demo', async () => {
    const service = new WebSearchService({
      provider: '',
      cacheMs: 0,
      fetcher: async () => ({ ok: true, status: 200, json: async () => ({ products: [{ id: 1, title: 'Shoe', price: 10, thumbnail: 'https://i/1.png', category: 'mens-shoes' }] }) })
    });
    const out = await service.search('shoes');
    expect(out.demo).toBe(true);
    expect(out.results[0].url).toBe('');
    expect(out.results[0].category).toBe('shoes');
  });
});
