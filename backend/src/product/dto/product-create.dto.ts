import { Field, ID, InputType } from '@nestjs/graphql';
import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsInt,
  IsOptional,
  Matches,
  Min,
  ValidateNested,
} from 'class-validator';
import { CuttingMaterialToProductInputDto } from './cutting-material-to-product-input.dto';
import { SizedMaterialToProductInputDto } from './sized-material-to-product-input.dto';

// The actor is taken from the authenticated context, never from the payload,
// so a client cannot claim to have acted as someone else.
@InputType()
export class ProductCreateDto {
  @Field()
  @Matches(/^[A-Z]{1,2}[A-Za-z0-9]{5,7}-[a-zA-Z.\s]+(\/[a-zA-Z.\s]*)*$/, {
    message: 'Format support example: A12345-D.Brown/White',
  })
  sku!: string;

  @Field(() => ID)
  @Transform(({ value }) => parseInt(value, 10))
  @IsInt()
  @Min(1)
  productGroupId!: number;

  @Field(() => [ID])
  @Transform(({ value }) =>
    Array.isArray(value) ? value.map((v) => parseInt(v, 10)) : value,
  )
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  colorIds!: number[];

  // Material per BOM line of the product's group. Omitted = leave unchanged (on update).
  @Field(() => [CuttingMaterialToProductInputDto], { nullable: true })
  @IsOptional()
  @Type(() => CuttingMaterialToProductInputDto)
  @ValidateNested({ each: true })
  cuttingMaterials?: CuttingMaterialToProductInputDto[];

  // Sized material per sized BOM line. Omitted = leave unchanged (on update).
  @Field(() => [SizedMaterialToProductInputDto], { nullable: true })
  @IsOptional()
  @Type(() => SizedMaterialToProductInputDto)
  @ValidateNested({ each: true })
  sizedMaterials?: SizedMaterialToProductInputDto[];
}
