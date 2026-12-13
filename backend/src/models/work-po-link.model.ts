import { PoStatus } from '@/generated/prisma/client';
import { Field, ID, ObjectType } from '@nestjs/graphql';

// The purchase order a work order is made for, flattened for the
// Production table. Null on a work order made for stock.
@ObjectType()
export class WorkPoLink {
  @Field(() => ID)
  purchaseOrderId!: number;

  @Field()
  poNo!: string;

  @Field()
  customerName!: string;

  @Field(() => PoStatus)
  status!: PoStatus;
}
