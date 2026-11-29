import { Collection, LegalPolicy, db } from '../../core/db';

export type LegalPolicyRow = LegalPolicy;

export interface NewLegalPolicy {
  slug: string;
  title: string;
  content: string;
}

export type LegalPolicyPatch = Partial<NewLegalPolicy>;

export const DEFAULT_LEGAL_DOCUMENTS: ReadonlyArray<NewLegalPolicy> = [
  {
    slug: 'terms',
    title: 'Terms of Service',
    content:
      'By using the store you agree to these terms. Orders are subject to availability, prices may change without notice, and you are responsible for keeping your account details secure.'
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy',
    content:
      'We collect only the data needed to process your orders and improve the service. Your personal information is never sold, and you may ask us to delete your account at any time.'
  },
  {
    slug: 'cookies',
    title: 'Cookie Use',
    content:
      'We use essential cookies to keep you signed in and remember your preferences such as language and theme. You can disable cookies in your browser settings.'
  }
];

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

/**
 * Legal pages stored in the Prisma LegalPolicy model.
 * Existing rows are never replaced: the default pages are only added when the table is empty.
 */
export class LegalRepository {
  private seeding: Promise<void> | null = null;

  constructor(private readonly store: Collection<LegalPolicy> = db.legalPolicy) {}

  /** Adds the default pages once, and only when no legal page exists yet. */
  public ensureDefaults(): Promise<void> {
    if (!this.seeding) {
      this.seeding = this.seedIfEmpty().catch(error => {
        this.seeding = null;
        throw error;
      });
    }
    return this.seeding;
  }

  public async list(): Promise<LegalPolicyRow[]> {
    await this.ensureDefaults();
    return this.store.findMany({ orderBy: { slug: 'asc' } });
  }

  public async findBySlug(slug: string): Promise<LegalPolicyRow | null> {
    await this.ensureDefaults();
    return this.store.findFirst({ where: { slug } });
  }

  public async findById(id: string): Promise<LegalPolicyRow | null> {
    await this.ensureDefaults();
    return this.store.findFirst({ where: { id } });
  }

  public async create(input: NewLegalPolicy): Promise<LegalPolicyRow> {
    await this.ensureDefaults();
    return this.store.create({ data: { ...input, updatedAt: new Date() } });
  }

  public async update(id: string, patch: LegalPolicyPatch): Promise<LegalPolicyRow> {
    await this.ensureDefaults();
    return this.store.update({ where: { id }, data: { ...patch, updatedAt: new Date() } });
  }

  public async remove(id: string): Promise<void> {
    await this.ensureDefaults();
    await this.store.delete({ where: { id } });
  }

  /** Lets the next call check the table again (used when tests swap databases). */
  public reset(): void {
    this.seeding = null;
  }

  private async seedIfEmpty(): Promise<void> {
    if ((await this.store.count()) > 0) return;
    for (const doc of DEFAULT_LEGAL_DOCUMENTS) {
      try {
        await this.store.create({ data: { ...doc, updatedAt: new Date() } });
      } catch (error) {
        // Another process added this page at the same moment: keep its row.
        if (!isUniqueViolation(error)) throw error;
      }
    }
  }
}
