import { Gender } from '@/generated/prisma/enums';
import { Field, Float, ID, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class SalePerformanceDto {
  @Field(() => ID)
  productId!: number;

  @Field()
  sku!: string;

  @Field(() => String, { nullable: true })
  productGroupName!: string | null;

  @Field()
  productCategoryName!: string;

  @Field(() => Gender)
  gender!: Gender;

  @Field()
  totalQuantity!: number;

  // Net sales value in rupiah, from the prices frozen on each sale line.
  // Float, not Int: a period's total can pass 2^31.
  @Field(() => Float)
  totalAmount!: number;
}
