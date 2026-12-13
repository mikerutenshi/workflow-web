import { PoStatus } from '@/generated/prisma/client';
import { Field, ID, ObjectType } from '@nestjs/graphql';
import { BaseModel } from './base.model';
import { Customer } from './customer.model';
import { PurchaseOrderItem } from './purchase-order-item.model';

@ObjectType()
export class PurchaseOrder extends BaseModel {
  @Field()
  poNo!: string;
  // The customer's own PO number.
  @Field(() => String, { nullable: true })
  customerRef!: string | null;
  @Field(() => ID)
  customerId!: number;
  @Field(() => Date)
  date!: Date;
  @Field(() => Date, { nullable: true })
  dueDate!: Date | null;
  @Field(() => PoStatus)
  status!: PoStatus;
  // Why the order was closed before every pair was produced.
  @Field(() => String, { nullable: true })
  closeReason!: string | null;
  @Field(() => String, { nullable: true })
  note!: string | null;
}

@ObjectType()
export class PurchaseOrderDetail extends PurchaseOrder {
  @Field(() => Customer)
  customer!: Customer;
  @Field(() => [PurchaseOrderItem])
  items!: PurchaseOrderItem[];
}
