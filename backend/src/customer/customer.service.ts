import { Prisma } from '@/generated/prisma/client';
import { User } from '@/models/user.model';
import { PrismaService } from '@/prisma/prisma.service';
import { toPriceFormulaModel } from '@/utils/price-formula.util';
import { Injectable } from '@nestjs/common';
import { CustomerCreateDto } from './dto/customer-create.dto';
import { CustomerUpdateDto } from './dto/customer-update.dto';
import { CustomerDto } from './dto/customer.dto';

const CUSTOMER_INCLUDE = {
  priceFormula: true,
  _count: { select: { purchaseOrders: true } },
} satisfies Prisma.CustomerInclude;

type CustomerRow = Prisma.CustomerGetPayload<{
  include: typeof CUSTOMER_INCLUDE;
}>;

function toCustomerDto(row: CustomerRow): CustomerDto {
  const { priceFormula, _count, ...rest } = row;
  return {
    ...rest,
    priceFormula: toPriceFormulaModel(priceFormula),
    purchaseOrderCount: _count.purchaseOrders,
  };
}

@Injectable()
export class CustomerService {
  constructor(private prisma: PrismaService) {}

  async createCustomer(
    data: CustomerCreateDto,
    user: User,
  ): Promise<CustomerDto> {
    const { priceFormula, ...fields } = data;
    const row = await this.prisma.customer.create({
      data: {
        ...fields,
        createdBy: user.id,
        ...(priceFormula && { priceFormula: { create: priceFormula } }),
      },
      include: CUSTOMER_INCLUDE,
    });
    return toCustomerDto(row);
  }

  // priceFormula: omitted keeps it, null removes it, a value replaces it.
  updateCustomer(
    id: number,
    data: CustomerUpdateDto,
    user: User,
  ): Promise<CustomerDto> {
    const { priceFormula, ...fields } = data;
    return this.prisma.$transaction(async (tx) => {
      await tx.customer.update({
        where: { id },
        data: { ...fields, updatedBy: user.id },
      });
      if (priceFormula === null) {
        await tx.priceFormula.deleteMany({ where: { customerId: id } });
      } else if (priceFormula) {
        // A replacement: fields left out are cleared, not kept.
        const values = {
          multiplier: priceFormula.multiplier ?? null,
          offset: priceFormula.offset ?? null,
          profitMargins: priceFormula.profitMargins,
        };
        await tx.priceFormula.upsert({
          where: { customerId: id },
          create: { ...values, customerId: id },
          update: values,
        });
      }
      return toCustomerDto(
        await tx.customer.findUniqueOrThrow({
          where: { id },
          include: CUSTOMER_INCLUDE,
        }),
      );
    });
  }

  // Archived customers are left out unless asked for (pickers vs. the list page).
  async getCustomers(includeArchived = false): Promise<CustomerDto[]> {
    const rows = await this.prisma.customer.findMany({
      where: includeArchived ? undefined : { archived: false },
      include: CUSTOMER_INCLUDE,
      orderBy: { name: 'asc' },
    });
    return rows.map(toCustomerDto);
  }

  async getCustomer(id: number): Promise<CustomerDto> {
    const row = await this.prisma.customer.findUnique({
      where: { id },
      include: CUSTOMER_INCLUDE,
    });
    if (!row) throw new Error(`Customer with ID ${id} not found.`);
    return toCustomerDto(row);
  }

  // A customer with purchase orders is protected by the FK (Restrict); the
  // global Prisma error mapper reports IN_USE. Archive it instead. Its price
  // formula goes with it (Cascade).
  async deleteCustomer(id: number): Promise<boolean> {
    await this.prisma.customer.delete({ where: { id } });
    return true;
  }
}
