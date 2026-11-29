import crypto from 'crypto';
import { StorefrontError } from '../storefront/storefront.service';
import { AddressRecord, AddressesRepository } from './addresses.repository';

export const MAX_ADDRESSES = 10;
const MAX_TITLE = 40;
const MAX_ADDRESS = 300;

export interface StoreAddress {
  id: string;
  title: string;
  fullAddress: string;
  latitude: number | null;
  longitude: number | null;
  isDefault: boolean;
  createdAt: string;
}

export interface AdminAddress extends StoreAddress {
  deviceId: string;
}

function toAddress(record: AddressRecord): StoreAddress {
  return {
    id: record.id,
    title: record.title,
    fullAddress: record.fullAddress,
    latitude: record.latitude,
    longitude: record.longitude,
    isDefault: record.isDefault,
    createdAt: record.createdAt.toISOString()
  };
}

function text(value: unknown, field: string, max: number): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new StorefrontError(400, `${field} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > max) throw new StorefrontError(400, `${field} must be at most ${max} characters`);
  return trimmed;
}

function coordinate(value: unknown, field: string, limit: number): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'number' || !Number.isFinite(value) || Math.abs(value) > limit) {
    throw new StorefrontError(400, `${field} is not a valid coordinate`);
  }
  return value;
}

export class AddressesService {
  constructor(private readonly repository: AddressesRepository) {}

  private requireDevice(deviceId: string | undefined): string {
    const device = deviceId?.trim();
    if (!device) throw new StorefrontError(400, 'x-device-id header is required');
    return device;
  }

  private async own(device: string, id: string): Promise<AddressRecord> {
    const record = await this.repository.find(id);
    if (!record || record.deviceId !== device) throw new StorefrontError(404, 'Address not found');
    return record;
  }

  public async list(deviceId: string | undefined): Promise<StoreAddress[]> {
    return (await this.repository.listOfDevice(this.requireDevice(deviceId))).map(toAddress);
  }

  /** The first address of a device is its default; a later one is the default only when asked. */
  public async create(deviceId: string | undefined, input: Record<string, unknown>): Promise<StoreAddress> {
    const device = this.requireDevice(deviceId);
    const title = text(input.title, 'title', MAX_TITLE);
    const fullAddress = text(input.fullAddress, 'fullAddress', MAX_ADDRESS);
    const latitude = coordinate(input.latitude, 'latitude', 90);
    const longitude = coordinate(input.longitude, 'longitude', 180);
    if (input.isDefault !== undefined && typeof input.isDefault !== 'boolean') {
      throw new StorefrontError(400, 'isDefault must be true or false');
    }
    const count = await this.repository.countOfDevice(device);
    if (count >= MAX_ADDRESSES) throw new StorefrontError(400, `You can save up to ${MAX_ADDRESSES} addresses`);
    const created = await this.repository.create({
      id: crypto.randomUUID(),
      deviceId: device,
      title,
      fullAddress,
      latitude,
      longitude,
      isDefault: count === 0 || input.isDefault === true
    });
    return toAddress(created);
  }

  public async setDefault(deviceId: string | undefined, id: string): Promise<StoreAddress[]> {
    const device = this.requireDevice(deviceId);
    await this.own(device, id);
    await this.repository.makeDefault(device, id);
    return this.list(device);
  }

  /** Deleting the default address makes the oldest remaining one the default. */
  public async remove(deviceId: string | undefined, id: string): Promise<StoreAddress[]> {
    const device = this.requireDevice(deviceId);
    const record = await this.own(device, id);
    await this.repository.remove(record.id);
    if (record.isDefault) {
      const rest = await this.repository.listOfDevice(device);
      if (rest.length > 0) await this.repository.makeDefault(device, rest[0].id);
    }
    return this.list(device);
  }

  public async listAll(): Promise<AdminAddress[]> {
    return (await this.repository.listAll()).map(record => ({ ...toAddress(record), deviceId: record.deviceId }));
  }

  public async adminRemove(id: string): Promise<AdminAddress> {
    const record = await this.repository.find(id);
    if (!record) throw new StorefrontError(404, 'Address not found');
    await this.repository.remove(id);
    if (record.isDefault) {
      const rest = await this.repository.listOfDevice(record.deviceId);
      if (rest.length > 0) await this.repository.makeDefault(record.deviceId, rest[0].id);
    }
    return { ...toAddress(record), deviceId: record.deviceId };
  }
}
