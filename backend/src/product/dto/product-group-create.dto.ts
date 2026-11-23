import { Field, ID, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';
import { CuttingPartToProductGroupInputDto } from './cutting-part-to-product-group-input.dto';
import { SizedPartToProductGroupInputDto } from './sized-part-to-product-group-input.dto';

// The actor is taken from the authenticated context, never from the payload,
// so a client cannot claim to have acted as someone else.
@InputType()
export class ProductGroupCreateDto {
  @Field()
  @IsNotEmpty()
  @Matches(/^[0-9]{5}(ST)?$/, {
    message: 'Format support example: 12345 or 12345ST',
  })
  skuNumeric!: string;

  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  productCategoryId!: number;

  @Field(() => String, { nullable: true })
  @IsOptional()
  @IsString()
  name!: string | null;

  @Field(() => Number, { nullable: true })
  @IsInt()
  @IsOptional()
  @Min(100000)
  @Max(3000000)
  msrp?: number | null;

  // Bill of materials. Omitted = leave lines unchanged (on update).
  @Field(() => [CuttingPartToProductGroupInputDto], { nullable: true })
  @IsOptional()
  @Type(() => CuttingPartToProductGroupInputDto)
  @ValidateNested({ each: true })
  cuttingParts?: CuttingPartToProductGroupInputDto[];

  // Sized bill of materials (one pair per pair). Omitted = leave unchanged.
  @Field(() => [SizedPartToProductGroupInputDto], { nullable: true })
  @IsOptional()
  @Type(() => SizedPartToProductGroupInputDto)
  @ValidateNested({ each: true })
  sizedParts?: SizedPartToProductGroupInputDto[];
}
