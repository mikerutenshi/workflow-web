import { CuttingMaterialToProduct } from '@/models/cutting-material-to-product.model';
import { SizedMaterialToProduct } from '@/models/sized-material-to-product.model';
import { Field, ObjectType } from '@nestjs/graphql';
import { ProductDto } from './product.dto';

// ProductDto plus its cutting and sized materials. Kept separate because ProductDto is
// also embedded in inventory results, which don't load the BOM.
@ObjectType()
export class ProductDetailDto extends ProductDto {
  @Field(() => [CuttingMaterialToProduct])
  cuttingMaterials: CuttingMaterialToProduct[];

  @Field(() => [SizedMaterialToProduct])
  sizedMaterials: SizedMaterialToProduct[];
}
