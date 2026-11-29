/**
 * Groups of words (English and Arabic) that mean the same kind of clothes. A search for "أحذية" finds
 * "Sneakers", a search for "shoes" finds "حذاء", and the web results are sorted into the same groups.
 */
export interface CategoryGroup {
  key: string;
  /** The store category names this group maps to (lower case). */
  storeNames: string[];
  words: string[];
  /** DummyJSON category slugs used by the keyless demo provider. */
  demoSlugs: string[];
}

export const CATEGORY_GROUPS: CategoryGroup[] = [
  {
    key: 'shoes',
    storeNames: ['shoes', 'sneakers'],
    words: ['shoe', 'sneaker', 'boot', 'sandal', 'loafer', 'heel', 'slipper', 'trainer', 'حذاء', 'احذية', 'أحذية', 'جزمة', 'جزم', 'صندل', 'بوت', 'كوتشي'],
    demoSlugs: ['mens-shoes', 'womens-shoes']
  },
  {
    key: 'tshirts',
    storeNames: ['tshirts', 't-shirts', 'shirts'],
    words: ['tshirt', 't-shirt', 'tee', 'shirt', 'polo', 'top', 'blouse', 'تيشيرت', 'تيشرت', 'قميص', 'قمصان', 'بلوزة'],
    demoSlugs: ['mens-shirts', 'tops']
  },
  {
    key: 'jeans',
    storeNames: ['jeans', 'pants'],
    words: ['jean', 'denim', 'pants', 'trouser', 'جينز', 'بنطلون', 'بنطال', 'بناطيل'],
    demoSlugs: ['mens-shirts']
  },
  {
    key: 'hoodie',
    storeNames: ['hoodie', 'hoodies', 'jackets'],
    words: ['hoodie', 'sweatshirt', 'jacket', 'coat', 'sweater', 'هودي', 'جاكيت', 'معطف', 'سويتر', 'كنزة'],
    demoSlugs: ['mens-shirts']
  },
  {
    key: 'dresses',
    storeNames: ['dresses'],
    words: ['dress', 'gown', 'abaya', 'فستان', 'فساتين', 'عباية', 'عبايات'],
    demoSlugs: ['womens-dresses']
  },
  {
    key: 'bags',
    storeNames: ['bags'],
    words: ['bag', 'handbag', 'backpack', 'شنطة', 'شنط', 'حقيبة', 'حقائب'],
    demoSlugs: ['womens-bags']
  },
  {
    key: 'watches',
    storeNames: ['watches'],
    words: ['watch', 'ساعة', 'ساعات'],
    demoSlugs: ['mens-watches', 'womens-watches']
  }
];

function normalise(text: string): string {
  return text.toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').trim();
}

/** A Latin word must start a word of the text ("top" is not in "laptop"); an Arabic word may sit inside one. */
function hasWord(value: string, word: string): boolean {
  const w = normalise(word);
  if (/[a-z]/.test(w)) return new RegExp(`(^|[^a-z])${w.replace(/[-]/g, '\\-')}`).test(value);
  return value.includes(w);
}

/** The group a text (a search, a product title, a category name) belongs to, if any. */
export function groupOf(text: string): CategoryGroup | undefined {
  const value = normalise(text);
  if (!value) return undefined;
  return CATEGORY_GROUPS.find(group => group.words.some(word => hasWord(value, word)));
}

/** True when [text] says the same kind of clothes as the search [query]. */
export function sameKind(query: string, text: string): boolean {
  const wanted = groupOf(query);
  if (!wanted) return false;
  const value = normalise(text);
  return wanted.words.some(word => hasWord(value, word)) || wanted.storeNames.some(name => value === name);
}
