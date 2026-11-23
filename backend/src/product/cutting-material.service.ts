import { CuttingMaterial } from '@/models/cutting-material.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { CuttingMaterialCreateDto } from './dto/cutting-material-create.dto';

@Injectable()
export class CuttingMaterialService {
  constructor(private prisma: PrismaService) {}

  createCuttingMaterial(
    data: CuttingMaterialCreateDto,
  ): Promise<CuttingMaterial> {
    return this.prisma.cuttingMaterial.create({ data });
  }

  getCuttingMaterials(): Promise<CuttingMaterial[]> {
    return this.prisma.cuttingMaterial.findMany({ orderBy: { code: 'asc' } });
  }

  async getCuttingMaterial(id: number): Promise<CuttingMaterial> {
    const result = await this.prisma.cuttingMaterial.findUnique({
      where: { id },
    });
    if (!result) throw new Error(`Cutting material with ID ${id} not found.`);
    return result;
  }

  updateCuttingMaterial(
    id: number,
    data: CuttingMaterialCreateDto,
  ): Promise<CuttingMaterial> {
    return this.prisma.cuttingMaterial.update({ where: { id }, data });
  }

  // A material still chosen by a product is protected by the FK (Restrict);
  // the global Prisma error mapper turns that into a friendly IN_USE error.
  async deleteCuttingMaterial(id: number): Promise<boolean> {
    await this.prisma.cuttingMaterial.delete({ where: { id } });
    return true;
  }
}
