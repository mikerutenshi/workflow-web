import { PriceFormulaCreateDto } from '@/inventory/dto/price-formula-create.dto';
import { Cities } from '@/models/cities.enum';
import {
  normalizePhone,
  PHONE_MESSAGE,
  PHONE_PATTERN,
} from '@/utils/phone.util';
import { Field, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateNested,
} from 'class-validator';

// Trims text; an empty value becomes null so "" never lands in the table.
export const trimToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

@InputType()
export class CustomerCreateDto {
  // Unique. Trimmed so "Toko Abadi " and "Toko Abadi" count as the same.
  @Field()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsEnum(Cities)
  city?: string | null;

  // Below city level (Gombong, Cipanas...).
  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  town?: string | null;

  // Stored normalized: "+62 812-3456-7890" is saved as "081234567890".
  @Field(() => String, { nullable: true })
  @Transform(({ value }) => {
    const text = trimToNull({ value });
    return typeof text === 'string' ? normalizePhone(text) : text;
  })
  @IsOptional()
  @IsString()
  @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE })
  phone?: string | null;

  @Field(() => String, { nullable: true })
  @Transform(trimToNull)
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string | null;

  // Prices this customer's purchase order lines. Omitted: keep (on update);
  // null: remove, so lines are priced at plain MSRP with no discounts.
  @Field(() => PriceFormulaCreateDto, { nullable: true })
  @IsOptional()
  @Type(() => PriceFormulaCreateDto)
  @ValidateNested()
  priceFormula?: PriceFormulaCreateDto | null;
}
