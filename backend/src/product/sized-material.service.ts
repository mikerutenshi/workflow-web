import { Prisma } from '@/generated/prisma/client';
import { SizedMaterial } from '@/models/sized-material.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { SizedMaterialCreateDto } from './dto/sized-material-create.dto';

export const SIZED_MATERIAL_INCLUDE = {
  materialSizes: {
    include: { size: true },
    orderBy: [{ size: { gender: 'asc' } }, { size: { eu: 'asc' } }],
  },
} satisfies Prisma.SizedMaterialInclude;

type SizedMaterialWithSizes = Prisma.SizedMaterialGetPayload<{
  include: typeof SIZED_MATERIAL_INCLUDE;
}>;

// Flattens the join table, like userInventories in AuthService.
export function toSizedMaterialDto(
  material: SizedMaterialWithSizes,
): SizedMaterial {
  const { materialSizes, ...rest } = material;
  return { ...rest, sizes: materialSizes.map((link) => link.size) };
}

@Injectable()
export class SizedMaterialService {
  constructor(private prisma: PrismaService) {}

  async createSizedMaterial(
    data: SizedMaterialCreateDto,
  ): Promise<SizedMaterial> {
    const { sizeIds, ...fields } = data;
    const material = await this.prisma.sizedMaterial.create({
      data: {
        ...fields,
        materialSizes: {
          create: [...new Set(sizeIds)].map((sizeId) => ({ sizeId })),
        },
      },
      include: SIZED_MATERIAL_INCLUDE,
    });
    return toSizedMaterialDto(material);
  }

  async getSizedMaterials(): Promise<SizedMaterial[]> {
    const materials = await this.prisma.sizedMaterial.findMany({
      include: SIZED_MATERIAL_INCLUDE,
      orderBy: { code: 'asc' },
    });
    return materials.map(toSizedMaterialDto);
  }

  async getSizedMaterial(id: number): Promise<SizedMaterial> {
    const result = await this.prisma.sizedMaterial.findUnique({
      where: { id },
      include: SIZED_MATERIAL_INCLUDE,
    });
    if (!result) throw new Error(`Sized material with ID ${id} not found.`);
    return toSizedMaterialDto(result);
  }

  async updateSizedMaterial(
    id: number,
    data: SizedMaterialCreateDto,
  ): Promise<SizedMaterial> {
    const { sizeIds, ...fields } = data;
    const material = await this.prisma.sizedMaterial.update({
      where: { id },
      data: {
        ...fields,
        materialSizes: {
          deleteMany: {},
          create: [...new Set(sizeIds)].map((sizeId) => ({ sizeId })),
        },
      },
      include: SIZED_MATERIAL_INCLUDE,
    });
    return toSizedMaterialDto(material);
  }

  // A material still chosen by a product is protected by the FK (Restrict);
  // its size links are deleted with it (Cascade).
  async deleteSizedMaterial(id: number): Promise<boolean> {
    await this.prisma.sizedMaterial.delete({ where: { id } });
    return true;
  }
}
