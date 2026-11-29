import fs from 'fs';
import os from 'os';
import path from 'path';
import { DatabaseClient } from '../../core/db';
import { DEFAULT_LEGAL_DOCUMENTS, LegalRepository } from './legal.repository';

const TEMPLATE_DB = path.resolve(__dirname, '../../../prisma/test.db');

describe('LegalRepository', () => {
  let dir: string;
  let url: string;
  let client: DatabaseClient;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'legal-repo-'));
    const file = path.join(dir, 'legal.db');
    fs.copyFileSync(TEMPLATE_DB, file);
    url = `file:${file.replace(/\\/g, '/')}`;
    client = new DatabaseClient(url);
  });

  afterEach(async () => {
    await client.$disconnect();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('adds the default pages when the table is empty', async () => {
    const repository = new LegalRepository(client.legalPolicy);
    const pages = await repository.list();
    expect(pages.map(page => page.slug).sort()).toEqual(DEFAULT_LEGAL_DOCUMENTS.map(doc => doc.slug).sort());
    expect(await client.legalPolicy.count()).toBe(DEFAULT_LEGAL_DOCUMENTS.length);
  });

  it('adds the defaults only once even when called at the same time', async () => {
    const repository = new LegalRepository(client.legalPolicy);
    await Promise.all([repository.list(), repository.findBySlug('terms'), repository.list()]);
    expect(await client.legalPolicy.count()).toBe(DEFAULT_LEGAL_DOCUMENTS.length);
  });

  it('keeps existing pages and their content and does not add defaults over them', async () => {
    const saved = await client.legalPolicy.create({
      data: { slug: 'terms', title: 'Our Terms', content: 'Custom terms written by the owner.', updatedAt: new Date() }
    });

    const repository = new LegalRepository(client.legalPolicy);
    const pages = await repository.list();
    expect(pages).toHaveLength(1);
    expect(pages[0].id).toBe(saved.id);
    expect(pages[0].title).toBe('Our Terms');
    expect(pages[0].content).toBe('Custom terms written by the owner.');
  });

  it('persists create, update and delete across a new database connection', async () => {
    const repository = new LegalRepository(client.legalPolicy);
    const created = await repository.create({ slug: 'returns', title: 'Returns', content: 'Within 14 days.' });
    await repository.update(created.id, { title: 'Returns Policy' });
    const terms = await repository.findBySlug('terms');
    if (!terms) throw new Error('default terms page missing');
    await repository.remove(terms.id);
    await client.$disconnect();

    client = new DatabaseClient(url);
    const reopened = new LegalRepository(client.legalPolicy);
    const returns = await reopened.findBySlug('returns');
    expect(returns?.title).toBe('Returns Policy');
    expect(returns?.content).toBe('Within 14 days.');
    expect(returns?.updatedAt).toBeInstanceOf(Date);
    expect(await reopened.findBySlug('terms')).toBeNull();
    expect((await reopened.list()).map(page => page.slug).sort()).toEqual(['cookies', 'privacy', 'returns']);
  });

  it('moves updatedAt forward on update', async () => {
    const repository = new LegalRepository(client.legalPolicy);
    const created = await repository.create({ slug: 'shipping', title: 'Shipping', content: 'Ships in 3 days.' });
    await new Promise(resolve => setTimeout(resolve, 5));
    const updated = await repository.update(created.id, { content: 'Ships in 2 days.' });
    expect(updated.updatedAt.getTime()).toBeGreaterThan(created.updatedAt.getTime());
  });
});
