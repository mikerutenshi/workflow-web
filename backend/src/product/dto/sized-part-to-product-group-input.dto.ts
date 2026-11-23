import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

// One sized BOM line of a product group (one pair per pair). (partId, order)
// identifies the line, so keep `order` stable when editing.
@InputType()
export class SizedPartToProductGroupInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  partId!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  order!: number;
}
