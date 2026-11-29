import { PrismaClient } from '@prisma/client';

export interface AddressRecord {
  id: string;
  deviceId: string;
  title: string;
  fullAddress: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: Date;
}

export interface NewAddress {
  id: string;
  deviceId: string;
  title: string;
  fullAddress: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
}

const DEFAULT_DATABASE_URL = 'file:./dev.db';

let sharedClient: PrismaClient | undefined;

/** Created on first query so importing the module (or building the app) never opens the database. */
function defaultClient(): PrismaClient {
  if (!sharedClient) {
    sharedClient = new PrismaClient({
      datasources: { db: { url: process.env.DATABASE_URL || DEFAULT_DATABASE_URL } }
    });
  }
  return sharedClient;
}

/** Prisma access for the saved delivery addresses of the app (StoreAddress only). */
export class AddressesRepository {
  constructor(private readonly injected?: PrismaClient) {}

  private get client(): PrismaClient {
    return this.injected ?? defaultClient();
  }

  /** The default address first, then the oldest. */
  public listOfDevice(deviceId: string): Promise<AddressRecord[]> {
    return this.client.storeAddress.findMany({
      where: { deviceId },
      orderBy: [{ isDefault: 'desc' }, { createdAt: 'asc' }]
    });
  }

  public listAll(): Promise<AddressRecord[]> {
    return this.client.storeAddress.findMany({ orderBy: { createdAt: 'desc' } });
  }

  public find(id: string): Promise<AddressRecord | null> {
    return this.client.storeAddress.findUnique({ where: { id } });
  }

  public countOfDevice(deviceId: string): Promise<number> {
    return this.client.storeAddress.count({ where: { deviceId } });
  }

  /** Saves the address; when it is the default, the other addresses of the device stop being it. */
  public async create(input: NewAddress): Promise<AddressRecord> {
    if (!input.isDefault) {
      return this.client.storeAddress.create({ data: { ...input, createdAt: new Date() } });
    }
    const [, created] = await this.client.$transaction([
      this.client.storeAddress.updateMany({ where: { deviceId: input.deviceId }, data: { isDefault: false } }),
      this.client.storeAddress.create({ data: { ...input, createdAt: new Date() } })
    ]);
    return created;
  }

  public async makeDefault(deviceId: string, id: string): Promise<void> {
    await this.client.$transaction([
      this.client.storeAddress.updateMany({ where: { deviceId }, data: { isDefault: false } }),
      this.client.storeAddress.update({ where: { id }, data: { isDefault: true } })
    ]);
  }

  public async remove(id: string): Promise<void> {
    await this.client.storeAddress.delete({ where: { id } });
  }
}
