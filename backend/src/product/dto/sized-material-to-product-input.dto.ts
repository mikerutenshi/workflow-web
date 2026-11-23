import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

// Picks a sized material for one sized BOM line (partId, order) of the
// product's own group. The group id is taken from the product, not the payload.
@InputType()
export class SizedMaterialToProductInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  partId!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  order!: number;

  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  sizedMaterialId!: number;
}
