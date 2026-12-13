import { Field, ID, Int, ObjectType } from '@nestjs/graphql';
import { Size } from './size.model';

@ObjectType()
export class PurchaseOrderItemToSize {
  @Field(() => ID)
  purchaseOrderItemId!: number;
  @Field(() => ID)
  sizeId!: number;
  @Field(() => Size)
  size!: Size;
  // Pairs ordered.
  @Field(() => Int)
  quantity!: number;
  // In linked work orders that aren't canceled or failed (includes produced).
  @Field(() => Int)
  planned!: number;
  // In linked work orders that are completed.
  @Field(() => Int)
  produced!: number;
  // Ordered minus produced, never below 0.
  @Field(() => Int)
  remaining!: number;
}
