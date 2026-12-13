import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, Min, ValidateNested } from 'class-validator';
import { SaleItemToSizeCreateDto } from './sale-item-to-size-create.dto';

@InputType()
export class SaleItemCreateDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  productId!: number;

  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @Min(1)
  invId!: number;

  // The price per pair the form showed (before discounts). When given, the
  // save is refused if the server's price differs. Omitted = don't check.
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  expectedPrice?: number | null;

  @Field(() => [SaleItemToSizeCreateDto])
  @Type(() => SaleItemToSizeCreateDto)
  @ValidateNested({ each: true })
  saleItemSizes!: SaleItemToSizeCreateDto[];
}
