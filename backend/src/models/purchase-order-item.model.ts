import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Product } from './product.model';
import { PurchaseOrderItemToSize } from './purchase-order-item-to-size.model';

@ObjectType()
export class PurchaseOrderItem {
  @Field(() => ID)
  id!: number;
  @Field(() => ID)
  purchaseOrderId!: number;
  @Field(() => ID)
  productId!: number;
  @Field(() => Product)
  product!: Product;
  // Per pair, fixed when the line was added. Null: the group has no MSRP.
  @Field(() => Int, { nullable: true })
  price!: number | null;
  // Discount chain on price, 4-place decimals ("0.2500").
  @Field(() => [String])
  discounts!: string[];
  @Field(() => [PurchaseOrderItemToSize])
  itemSizes!: PurchaseOrderItemToSize[];
}
