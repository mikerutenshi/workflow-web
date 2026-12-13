import { Field, ID, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsDate,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { trimToNull } from './customer-create.dto';
import { PurchaseOrderItemInputDto } from './purchase-order-item-input.dto';

// The order number (ORD-261209-0001) and line prices are set by the server.
// The actor is taken from the authenticated context.
@InputType()
export class PurchaseOrderCreateDto {
  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  customerId!: number;

  // The customer's own PO number.
  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(50)
  customerRef?: string | null;

  @Field(() => Date)
  @IsDate()
  date!: Date;

  // Requested delivery.
  @Field(() => Date, { nullable: true })
  @IsOptional()
  @IsDate()
  dueDate?: Date | null;

  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string | null;

  @Field(() => [PurchaseOrderItemInputDto])
  @Type(() => PurchaseOrderItemInputDto)
  @ValidateNested({ each: true })
  @ArrayNotEmpty()
  items!: PurchaseOrderItemInputDto[];
}
