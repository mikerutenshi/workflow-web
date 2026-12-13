import { PrismaModule } from '@/prisma/prisma.module';
import { Module } from '@nestjs/common';
import { CustomerResolver } from './customer.resolver';
import { CustomerService } from './customer.service';
import { PurchaseOrderResolver } from './purchase-order.resolver';
import { PurchaseOrderService } from './purchase-order.service';

@Module({
  providers: [
    CustomerResolver,
    CustomerService,
    PurchaseOrderResolver,
    PurchaseOrderService,
  ],
  imports: [PrismaModule],
})
export class CustomerModule {}
