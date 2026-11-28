import { MaterialUnit } from '@/generated/prisma/client';
import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform } from 'class-transformer';
import { IsDecimal, IsEnum, IsInt, Min } from 'class-validator';

// One BOM line of a product group. (partId, order) identifies the line, so keep
// `order` stable when editing: products' material choices are attached to it.
@InputType()
export class PartToProductGroupInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  partId!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  order!: number;

  @Field()
  @IsDecimal(
    { decimal_digits: '0,2' },
    { message: 'Quantity must be a number with up to 2 decimals' },
  )
  quantity!: string;

  @Field(() => MaterialUnit)
  @IsEnum(MaterialUnit)
  unit!: MaterialUnit;
}
