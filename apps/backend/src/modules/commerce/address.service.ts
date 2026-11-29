import { db, Address } from '../../core/db';

export interface CreateAddressDto {
  title: string;
  city: string;
  street: string;
  phone: string;
  isDefault?: boolean;
}

export interface UpdateAddressDto {
  title?: string;
  city?: string;
  street?: string;
  phone?: string;
  isDefault?: boolean;
}

export class AddressService {
  public static async getAddresses(userId: string): Promise<Address[]> {
    return await db.address.findMany({
      where: { userId }
    });
  }

  public static async createAddress(userId: string, dto: CreateAddressDto): Promise<Address> {
    if (!dto.title?.trim() || !dto.city?.trim() || !dto.street?.trim() || !dto.phone?.trim()) {
      const err = new Error('Title, city, street, and phone are required');
      (err as Error & { statusCode: number }).statusCode = 400;
      throw err;
    }

    const existingAddresses = await db.address.findMany({ where: { userId } });
    const shouldBeDefault = dto.isDefault ?? existingAddresses.length === 0;

    if (shouldBeDefault) {
      for (const addr of existingAddresses) {
        if (addr.isDefault) {
          await db.address.update({ where: { id: addr.id }, data: { isDefault: false } });
        }
      }
    }

    return await db.address.create({
      data: {
        userId,
        title: dto.title.trim(),
        city: dto.city.trim(),
        street: dto.street.trim(),
        phone: dto.phone.trim(),
        isDefault: shouldBeDefault
      }
    });
  }

  public static async updateAddress(userId: string, addressId: string, dto: UpdateAddressDto): Promise<Address> {
    const address = await db.address.findUnique({ where: { id: addressId } });
    if (!address || address.userId !== userId) {
      const err = new Error('Address not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    if (dto.isDefault) {
      const existingAddresses = await db.address.findMany({ where: { userId } });
      for (const addr of existingAddresses) {
        if (addr.id !== addressId && addr.isDefault) {
          await db.address.update({ where: { id: addr.id }, data: { isDefault: false } });
        }
      }
    }

    return await db.address.update({
      where: { id: addressId },
      data: {
        ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
        ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
        ...(dto.street !== undefined ? { street: dto.street.trim() } : {}),
        ...(dto.phone !== undefined ? { phone: dto.phone.trim() } : {}),
        ...(dto.isDefault !== undefined ? { isDefault: dto.isDefault } : {})
      }
    });
  }

  public static async setDefaultAddress(userId: string, addressId: string): Promise<Address> {
    return await this.updateAddress(userId, addressId, { isDefault: true });
  }

  public static async deleteAddress(userId: string, addressId: string): Promise<void> {
    const address = await db.address.findUnique({ where: { id: addressId } });
    if (!address || address.userId !== userId) {
      const err = new Error('Address not found');
      (err as Error & { statusCode: number }).statusCode = 404;
      throw err;
    }

    await db.address.delete({ where: { id: addressId } });

    if (address.isDefault) {
      const remaining = await db.address.findMany({ where: { userId } });
      if (remaining.length > 0) {
        await db.address.update({ where: { id: remaining[0].id }, data: { isDefault: true } });
      }
    }
  }
}
