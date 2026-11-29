import fs from 'fs';
import os from 'os';
import path from 'path';
import { loadStorefrontData, parsePrice, slugify } from './migrate-storefront-catalog';

describe('storefront catalog migration helpers', () => {
  it('parses currency, thousands separators and Arabic-Indic digits', () => {
    expect(parsePrice('$1,299.50', 'item-1')).toBe(1299.5);
    expect(parsePrice('١٢٠', 'item-2')).toBe(120);
    expect(parsePrice(45, 'item-3')).toBe(45);
  });

  it('throws with the item id when the price is not numeric', () => {
    expect(() => parsePrice('free', 'item-42')).toThrow(/item-42/);
    expect(() => parsePrice('', 'item-43')).toThrow(/item-43/);
  });

  it('slugifies latin names and keeps non latin names deterministic and distinct', () => {
    expect(slugify('Tops & Shirts')).toBe('tops-shirts');
    const first = slugify('ملابس');
    expect(first).toBe(slugify('ملابس'));
    expect(first).not.toBe(slugify('أحذية'));
  });

  it('loads categories, items, reviews and favourites defensively', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'storefront-catalog-'));
    const file = path.join(dir, 'storefront.json');
    fs.writeFileSync(
      file,
      JSON.stringify({
        categories: [{ id: 'c1', name: 'Tops' }],
        items: [
          { id: 'i1', regularFitSlogan: 'Regular Fit', price: '$10', image: '/x.png', category: 'Tops' }
        ],
        reviews: [],
        favorites: []
      })
    );
    const data = loadStorefrontData(file);
    expect(data.categories).toHaveLength(1);
    expect(data.categories[0].name).toBe('Tops');
    expect(data.items[0].id).toBe('i1');
    expect(data.reviews).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('throws a clear error when the data file is missing', () => {
    expect(() => loadStorefrontData(path.join(os.tmpdir(), 'missing-storefront.json'))).toThrow(
      /not found/
    );
  });
});
