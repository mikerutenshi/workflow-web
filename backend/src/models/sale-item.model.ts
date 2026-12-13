import { ObjectType, Field, ID, Int } from '@nestjs/graphql';
import { SaleItemToSize } from './sale-item-to-size.model';

@ObjectType()
export class SaleItem {
  @Field(() => ID)
  id!: number;

  @Field(() => ID)
  saleId!: number;

  @Field(() => ID)
  invId!: number;

  @Field(() => ID)
  productId!: number;

  // Frozen on save: price per pair before discounts, and the discounts.
  @Field(() => Int, { nullable: true })
  price!: number | null;

  @Field(() => [String])
  discounts!: string[];

  @Field(() => [SaleItemToSize])
  saleItemSizes!: SaleItemToSize[];
}
