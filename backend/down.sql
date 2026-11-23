-- DropForeignKey
ALTER TABLE "SizeToSizedMaterial" DROP CONSTRAINT "SizeToSizedMaterial_sizedMaterialId_fkey";

-- DropForeignKey
ALTER TABLE "SizeToSizedMaterial" DROP CONSTRAINT "SizeToSizedMaterial_sizeId_fkey";

-- DropForeignKey
ALTER TABLE "CuttingPartToProductGroup" DROP CONSTRAINT "CuttingPartToProductGroup_productGroupId_fkey";

-- DropForeignKey
ALTER TABLE "CuttingPartToProductGroup" DROP CONSTRAINT "CuttingPartToProductGroup_partId_fkey";

-- DropForeignKey
ALTER TABLE "CuttingMaterialToProduct" DROP CONSTRAINT "CuttingMaterialToProduct_productId_fkey";

-- DropForeignKey
ALTER TABLE "CuttingMaterialToProduct" DROP CONSTRAINT "CuttingMaterialToProduct_productGroupId_partId_order_fkey";

-- DropForeignKey
ALTER TABLE "CuttingMaterialToProduct" DROP CONSTRAINT "CuttingMaterialToProduct_cuttingMaterialId_fkey";

-- DropForeignKey
ALTER TABLE "SizedPartToProductGroup" DROP CONSTRAINT "SizedPartToProductGroup_productGroupId_fkey";

-- DropForeignKey
ALTER TABLE "SizedPartToProductGroup" DROP CONSTRAINT "SizedPartToProductGroup_partId_fkey";

-- DropForeignKey
ALTER TABLE "SizedMaterialToProduct" DROP CONSTRAINT "SizedMaterialToProduct_productId_fkey";

-- DropForeignKey
ALTER TABLE "SizedMaterialToProduct" DROP CONSTRAINT "SizedMaterialToProduct_productGroupId_partId_order_fkey";

-- DropForeignKey
ALTER TABLE "SizedMaterialToProduct" DROP CONSTRAINT "SizedMaterialToProduct_sizedMaterialId_fkey";

-- DropTable
DROP TABLE "CuttingMaterial";

-- DropTable
DROP TABLE "SizedMaterial";

-- DropTable
DROP TABLE "SizeToSizedMaterial";

-- DropTable
DROP TABLE "Part";

-- DropTable
DROP TABLE "CuttingPartToProductGroup";

-- DropTable
DROP TABLE "CuttingMaterialToProduct";

-- DropTable
DROP TABLE "SizedPartToProductGroup";

-- DropTable
DROP TABLE "SizedMaterialToProduct";

-- DropEnum
DROP TYPE "AreaUnit";

-- DropEnum
DROP TYPE "PartKind";

