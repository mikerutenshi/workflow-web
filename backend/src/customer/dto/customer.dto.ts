import { Customer } from '@/models/customer.model';
import { PriceFormula } from '@/models/price-formula.model';
import { Field, Int, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class CustomerDto extends Customer {
  @Field(() => PriceFormula, { nullable: true })
  priceFormula!: PriceFormula | null;

  @Field(() => Int)
  purchaseOrderCount!: number;
}
