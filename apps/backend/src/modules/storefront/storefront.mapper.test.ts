import {
  formatPrice,
  parseImages,
  parsePrice,
  slugify,
  toStoreCategory,
  toStoreFavorite,
  toStoreItem,
  toStoreReview
} from './storefront.mapper';

const CREATED = new Date('2026-01-02T03:04:05.000Z');

describe('parsePrice', () => {
  it('reads the first number of a display price', () => {
    expect(parsePrice('$ 1,690')).toBe(1690);
    expect(parsePrice('$ 1,100 -52%')).toBe(1100);
    expect(parsePrice('$12.50')).toBe(12.5);
  });

  it('accepts finite numbers and Arabic-Indic digits', () => {
    expect(parsePrice(45)).toBe(45);
    expect(parsePrice('١٢٠')).toBe(120);
  });

  it('returns null when there is no usable number', () => {
    expect(parsePrice('free')).toBeNull();
    expect(parsePrice('')).toBeNull();
    expect(parsePrice(Number.NaN)).toBeNull();
    expect(parsePrice(null)).toBeNull();
    expect(parsePrice(undefined)).toBeNull();
    expect(parsePrice({})).toBeNull();
  });
});

describe('formatPrice', () => {
  it('formats the mobile display price', () => {
    expect(formatPrice(1690)).toBe('$ 1,690');
    expect(formatPrice(250)).toBe('$ 250');
    expect(formatPrice(12.5)).toBe('$ 12.5');
  });

  it('round-trips through parsePrice', () => {
    expect(parsePrice(formatPrice(1290))).toBe(1290);
  });
});

describe('slugify', () => {
  it('lowercases and dashes latin names', () => {
    expect(slugify('Tops & Shirts')).toBe('tops-shirts');
    expect(slugify('  Tshirts ')).toBe('tshirts');
  });

  it('keeps non latin names deterministic and distinct', () => {
    expect(slugify('ملابس')).toBe(slugify('ملابس'));
    expect(slugify('ملابس')).not.toBe(slugify('أحذية'));
  });
});

describe('parseImages', () => {
  it('reads arrays and JSON strings and drops non strings', () => {
    expect(parseImages(['/images/a.png', 3, null])).toEqual(['/images/a.png']);
    expect(parseImages('["/images/a.png","/images/b.png"]')).toEqual(['/images/a.png', '/images/b.png']);
  });

  it('returns an empty list for invalid values', () => {
    expect(parseImages('not json')).toEqual([]);
    expect(parseImages('{"a":1}')).toEqual([]);
    expect(parseImages(undefined)).toEqual([]);
    expect(parseImages(12)).toEqual([]);
  });
});

describe('toStoreItem', () => {
  it('keeps the field names and value types the mobile app reads', () => {
    const item = toStoreItem(
      {
        id: 'p1',
        categoryId: 'c1',
        titleEn: 'Regular Fit Black',
        price: 1690,
        images: JSON.stringify(['/images/first.png', '/images/second.png']),
        createdAt: CREATED
      },
      'Tshirts'
    );
    expect(item).toEqual({
      id: 'p1',
      regularFitSlogan: 'Regular Fit Black',
      price: '$ 1,690',
      image: '/images/first.png',
      imageUrl: '/images/first.png',
      category: 'Tshirts',
      createdAt: '2026-01-02T03:04:05.000Z'
    });
  });

  it('uses an empty image when the product has none', () => {
    const item = toStoreItem(
      { id: 'p2', categoryId: 'c1', titleEn: 'Bare', price: '10', images: '[]', createdAt: CREATED },
      ''
    );
    expect(item.image).toBe('');
    expect(item.imageUrl).toBe('');
    expect(item.price).toBe('$ 10');
  });
});

describe('toStoreCategory', () => {
  it('prefers the English name and falls back to Arabic', () => {
    expect(toStoreCategory({ id: 'c1', nameAr: 'قمصان', nameEn: 'Tshirts', slug: 'tshirts' })).toEqual({
      id: 'c1',
      name: 'Tshirts'
    });
    expect(toStoreCategory({ id: 'c2', nameAr: 'أحذية', nameEn: '', slug: 'x' })).toEqual({
      id: 'c2',
      name: 'أحذية'
    });
  });
});

describe('favourite and review mapping', () => {
  it('serialises dates as ISO strings', () => {
    expect(toStoreFavorite({ id: 'f1', deviceId: 'd1', itemId: 'p1', createdAt: CREATED })).toEqual({
      id: 'f1',
      deviceId: 'd1',
      itemId: 'p1',
      createdAt: '2026-01-02T03:04:05.000Z'
    });
    expect(
      toStoreReview({
        id: 'r1',
        itemId: 'p1',
        deviceId: 'd1',
        authorName: 'd1',
        rating: 4,
        comment: 'Nice',
        createdAt: CREATED
      })
    ).toEqual({
      id: 'r1',
      itemId: 'p1',
      deviceId: 'd1',
      authorName: 'd1',
      rating: 4,
      comment: 'Nice',
      createdAt: '2026-01-02T03:04:05.000Z'
    });
  });
});
