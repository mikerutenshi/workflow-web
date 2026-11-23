import { Part } from '@/models/part.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { PartCreateDto } from './dto/part-create.dto';

@Injectable()
export class PartService {
  constructor(private prisma: PrismaService) {}

  createPart(data: PartCreateDto): Promise<Part> {
    return this.prisma.part.create({ data });
  }

  getParts(): Promise<Part[]> {
    return this.prisma.part.findMany({
      orderBy: [{ order: 'asc' }, { name: 'asc' }],
    });
  }

  async getPart(id: number): Promise<Part> {
    const result = await this.prisma.part.findUnique({ where: { id } });
    if (!result) throw new Error(`Part with ID ${id} not found.`);
    return result;
  }

  updatePart(id: number, data: PartCreateDto): Promise<Part> {
    return this.prisma.part.update({
      where: { id },
      data: { ...data, defaultKind: data.defaultKind ?? null },
    });
  }

  // A part used by any product group's BOM is protected by the FK (Restrict).
  async deletePart(id: number): Promise<boolean> {
    await this.prisma.part.delete({ where: { id } });
    return true;
  }
}
