import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

// A line's price as it would be saved now: per pair before discounts (null
// when the group has no MSRP), with the discounts it would get.
@ObjectType()
export class PurchaseOrderLinePrice {
  @Field(() => ID)
  productId!: number;

  @Field(() => Int, { nullable: true })
  price!: number | null;

  @Field(() => [String])
  discounts!: string[];
}
