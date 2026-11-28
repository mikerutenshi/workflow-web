-- DropForeignKey
ALTER TABLE "MaterialToPart" DROP CONSTRAINT "MaterialToPart_materialId_fkey";

-- DropForeignKey
ALTER TABLE "MaterialToPart" DROP CONSTRAINT "MaterialToPart_partId_fkey";

-- DropForeignKey
ALTER TABLE "PartToProductGroup" DROP CONSTRAINT "PartToProductGroup_productGroupId_fkey";

-- DropForeignKey
ALTER TABLE "PartToProductGroup" DROP CONSTRAINT "PartToProductGroup_partId_fkey";

-- DropForeignKey
ALTER TABLE "MaterialToProduct" DROP CONSTRAINT "MaterialToProduct_productId_fkey";

-- DropForeignKey
ALTER TABLE "MaterialToProduct" DROP CONSTRAINT "MaterialToProduct_productGroupId_partId_order_fkey";

-- DropForeignKey
ALTER TABLE "MaterialToProduct" DROP CONSTRAINT "MaterialToProduct_materialId_fkey";

-- DropTable
DROP TABLE "Material";

-- DropTable
DROP TABLE "MaterialToPart";

-- DropTable
DROP TABLE "Part";

-- DropTable
DROP TABLE "PartToProductGroup";

-- DropTable
DROP TABLE "MaterialToProduct";

-- DropEnum
DROP TYPE "MaterialUnit";

