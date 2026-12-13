import { Field, ID, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDecimal,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

// A line to price before saving: the shoe and, if typed, its discounts
// (a 50% discount raises the base price, so they matter).
@InputType()
export class PurchaseOrderPricePreviewInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  productId!: number;

  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsDecimal({ decimal_digits: '0,4' }, { each: true })
  discounts?: string[];
}

@InputType()
export class PurchaseOrderPricePreviewDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  customerId!: number;

  @Field(() => [PurchaseOrderPricePreviewInputDto])
  @Type(() => PurchaseOrderPricePreviewInputDto)
  @ValidateNested({ each: true })
  lines!: PurchaseOrderPricePreviewInputDto[];
}
