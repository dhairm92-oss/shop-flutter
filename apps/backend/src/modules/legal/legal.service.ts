import { LegalPolicyRow, LegalRepository } from './legal.repository';

export interface LegalDocumentRecord {
  id: string;
  slug: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface LegalDocumentInput {
  slug?: unknown;
  title?: unknown;
  content?: unknown;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function statusError(message: string, statusCode: number): Error {
  const error = new Error(message);
  (error as Error & { statusCode: number }).statusCode = statusCode;
  return error;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function toRecord(row: LegalPolicyRow): LegalDocumentRecord {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    content: row.content,
    updatedAt: toIsoString(row.updatedAt)
  };
}

function requiredText(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw statusError(`${label} is required`, 400);
  }
  return value.trim();
}

function validSlug(value: unknown): string {
  const slug = requiredText(value, 'Slug').toLowerCase();
  if (!SLUG_PATTERN.test(slug)) {
    throw statusError('Slug may only contain lowercase letters, digits and hyphens', 400);
  }
  return slug;
}

let repository = new LegalRepository();

/** Legal pages read and written through the Prisma LegalPolicy model. */
export class LegalService {
  /** Points the service at another repository (tests use an isolated database). */
  public static useRepository(next: LegalRepository): void {
    repository = next;
  }

  public static async list(): Promise<LegalDocumentRecord[]> {
    return (await repository.list()).map(toRecord);
  }

  public static async getBySlug(slug: string): Promise<LegalDocumentRecord> {
    const row = await repository.findBySlug(slug.trim().toLowerCase());
    if (!row) throw statusError('Legal document not found', 404);
    return toRecord(row);
  }

  public static async create(input: LegalDocumentInput): Promise<LegalDocumentRecord> {
    const slug = validSlug(input.slug);
    const title = requiredText(input.title, 'Title');
    const content = requiredText(input.content, 'Content');

    if (await repository.findBySlug(slug)) {
      throw statusError('A legal document with this slug already exists', 409);
    }
    return toRecord(await repository.create({ slug, title, content }));
  }

  public static async update(id: string, input: LegalDocumentInput): Promise<LegalDocumentRecord> {
    const existing = await repository.findById(id);
    if (!existing) throw statusError('Legal document not found', 404);

    const slug = input.slug === undefined ? existing.slug : validSlug(input.slug);
    const title = input.title === undefined ? existing.title : requiredText(input.title, 'Title');
    const content = input.content === undefined ? existing.content : requiredText(input.content, 'Content');

    if (slug !== existing.slug && (await repository.findBySlug(slug))) {
      throw statusError('A legal document with this slug already exists', 409);
    }
    return toRecord(await repository.update(id, { slug, title, content }));
  }

  public static async remove(id: string): Promise<void> {
    const existing = await repository.findById(id);
    if (!existing) throw statusError('Legal document not found', 404);
    await repository.remove(id);
  }

  /**
   * The legal module now shares the app's database connection, so there is no
   * separate client to close; this only forgets the one-time default check.
   */
  public static async disconnect(): Promise<void> {
    repository.reset();
  }
}
