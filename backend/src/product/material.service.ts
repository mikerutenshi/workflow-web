import { MaterialUnit, Prisma } from '@/generated/prisma/client';
import { Material } from '@/models/material.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { MaterialCreateDto } from './dto/material-create.dto';

export const MATERIAL_INCLUDE = {
  materialParts: {
    include: { part: true },
    orderBy: { part: { order: 'asc' } },
  },
} satisfies Prisma.MaterialInclude;

type MaterialWithParts = Prisma.MaterialGetPayload<{
  include: typeof MATERIAL_INCLUDE;
}>;

// Flattens the join table into `parts`.
export function toMaterialDto(material: MaterialWithParts): Material {
  const { materialParts, ...rest } = material;
  return { ...rest, parts: materialParts.map((link) => link.part) };
}

// Per-size materials are counted in pairs of a size (stock and usage later).
function assertPerSizeUnit(data: MaterialCreateDto): void {
  if (data.isPerSize && data.unit !== MaterialUnit.PAIR) {
    throw new Error('A material bought per shoe size must use the pair unit.');
  }
}

@Injectable()
export class MaterialService {
  constructor(private prisma: PrismaService) {}

  async createMaterial(data: MaterialCreateDto): Promise<Material> {
    assertPerSizeUnit(data);
    const { partIds, ...fields } = data;
    const material = await this.prisma.material.create({
      data: {
        ...fields,
        materialParts: {
          create: [...new Set(partIds)].map((partId) => ({ partId })),
        },
      },
      include: MATERIAL_INCLUDE,
    });
    return toMaterialDto(material);
  }

  async getMaterials(): Promise<Material[]> {
    const materials = await this.prisma.material.findMany({
      include: MATERIAL_INCLUDE,
      orderBy: { name: 'asc' },
    });
    return materials.map(toMaterialDto);
  }

  async getMaterial(id: number): Promise<Material> {
    const result = await this.prisma.material.findUnique({
      where: { id },
      include: MATERIAL_INCLUDE,
    });
    if (!result) throw new Error(`Material with ID ${id} not found.`);
    return toMaterialDto(result);
  }

  // The parts list is replaced as a whole.
  async updateMaterial(id: number, data: MaterialCreateDto): Promise<Material> {
    assertPerSizeUnit(data);
    const { partIds, ...fields } = data;
    const material = await this.prisma.material.update({
      where: { id },
      data: {
        ...fields,
        materialParts: {
          deleteMany: {},
          create: [...new Set(partIds)].map((partId) => ({ partId })),
        },
      },
      include: MATERIAL_INCLUDE,
    });
    return toMaterialDto(material);
  }

  // A material still chosen by a product is protected by the FK (Restrict);
  // the global Prisma error mapper turns that into a friendly IN_USE error.
  // Its part links are removed with it (Cascade).
  async deleteMaterial(id: number): Promise<boolean> {
    await this.prisma.material.delete({ where: { id } });
    return true;
  }
}
