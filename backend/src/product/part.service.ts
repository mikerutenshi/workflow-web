import { Prisma } from '@/generated/prisma/client';
import { Part } from '@/models/part.model';
import { PrismaService } from '@/prisma/prisma.service';
import { Injectable } from '@nestjs/common';
import { PartCreateDto } from './dto/part-create.dto';

// Turning "repeatable" off is refused while groups still list the part twice.
async function assertNotRepeated(
  tx: Prisma.TransactionClient,
  partId: number,
): Promise<void> {
  const rows = await tx.partToProductGroup.groupBy({
    by: ['productGroupId'],
    where: { partId },
    _count: { _all: true },
  });
  const groups = rows.filter((r) => r._count._all > 1).length;
  if (groups) {
    const part = await tx.part.findUniqueOrThrow({
      where: { id: partId },
      select: { name: true },
    });
    throw new Error(
      `${groups} shoe group(s) already have more than one ${part.name} line; remove the extra lines first.`,
    );
  }
}

@Injectable()
export class PartService {
  constructor(private prisma: PrismaService) {}

  // `order` is a part's position, kept as 1…n without gaps. Saving a part at
  // position k moves it there and shifts the parts in between by one; no
  // position means the end (on create) or where it is (on update).
  private async placePart(
    tx: Prisma.TransactionClient,
    id: number | null,
    position?: number | null,
  ): Promise<void> {
    // Serialize concurrent saves so two renumberings can't interleave.
    await tx.$queryRaw`SELECT id FROM "Part" FOR UPDATE`;
    const parts = await tx.part.findMany({
      select: { id: true, order: true },
      orderBy: [{ order: 'asc' }, { name: 'asc' }, { id: 'asc' }],
    });
    const ids = parts.map((p) => p.id);
    if (id !== null && position != null) {
      ids.splice(ids.indexOf(id), 1);
      const index = Math.min(Math.max(position - 1, 0), ids.length);
      ids.splice(index, 0, id);
    }
    const current = new Map(parts.map((p) => [p.id, p.order]));
    for (const [index, partId] of ids.entries()) {
      if (current.get(partId) !== index + 1) {
        await tx.part.update({
          where: { id: partId },
          data: { order: index + 1 },
        });
      }
    }
  }

  createPart(data: PartCreateDto): Promise<Part> {
    return this.prisma.$transaction(async (tx) => {
      // Start past the end; placePart moves it to the requested position.
      const created = await tx.part.create({
        data: {
          name: data.name,
          isRepeatable: data.isRepeatable ?? false,
          order: 2147483647,
        },
      });
      await this.placePart(tx, created.id, data.order);
      return tx.part.findUniqueOrThrow({ where: { id: created.id } });
    });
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
    return this.prisma.$transaction(async (tx) => {
      if (data.isRepeatable === false) await assertNotRepeated(tx, id);
      await tx.part.update({
        where: { id },
        data: {
          name: data.name,
          ...(data.isRepeatable != null && { isRepeatable: data.isRepeatable }),
        },
      });
      await this.placePart(tx, id, data.order);
      return tx.part.findUniqueOrThrow({ where: { id } });
    });
  }

  // A part used by any product group's BOM is protected by the FK (Restrict);
  // the remaining parts close the gap.
  deletePart(id: number): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      await tx.part.delete({ where: { id } });
      await this.placePart(tx, null);
      return true;
    });
  }
}
