import { Field, ID, InputType, Int } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsDecimal,
  IsInt,
  IsOptional,
  Min,
  ValidateNested,
} from 'class-validator';

@InputType()
export class PurchaseOrderItemSizeInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  sizeId!: number;

  @Field(() => Int)
  @IsInt()
  @Min(1)
  quantity!: number;
}

// One colorway on the order. A product appears once per order.
@InputType()
export class PurchaseOrderItemInputDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  productId!: number;

  // Discount chain ("0.2500"). Omitted: the line's current discounts, or the
  // customer's price formula for a new line.
  @Field(() => [String], { nullable: true })
  @IsOptional()
  @IsArray()
  @IsDecimal({ decimal_digits: '0,4' }, { each: true })
  discounts?: string[];

  // The price per pair the form previewed (before discounts). Checked only
  // when the server prices the line anew (a new line, or every line after a
  // customer change); refused if it differs. Omitted = don't check.
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  expectedPrice?: number | null;

  @Field(() => [PurchaseOrderItemSizeInputDto])
  @Type(() => PurchaseOrderItemSizeInputDto)
  @ValidateNested({ each: true })
  @ArrayNotEmpty()
  itemSizes!: PurchaseOrderItemSizeInputDto[];
}
