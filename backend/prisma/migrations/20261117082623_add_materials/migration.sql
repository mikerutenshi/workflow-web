-- CreateEnum
CREATE TYPE "AreaUnit" AS ENUM ('CM2', 'M2', 'SQFT');

-- CreateEnum
CREATE TYPE "PartKind" AS ENUM ('CUTTING', 'SIZED');

-- CreateTable
CREATE TABLE "CuttingMaterial" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pricePerUnit" INTEGER NOT NULL,
    "areaUnit" "AreaUnit" NOT NULL,

    CONSTRAINT "CuttingMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SizedMaterial" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pricePerPair" INTEGER NOT NULL,

    CONSTRAINT "SizedMaterial_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SizeToSizedMaterial" (
    "sizedMaterialId" INTEGER NOT NULL,
    "sizeId" INTEGER NOT NULL,

    CONSTRAINT "SizeToSizedMaterial_pkey" PRIMARY KEY ("sizedMaterialId","sizeId")
);

-- CreateTable
CREATE TABLE "Part" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "defaultKind" "PartKind",

    CONSTRAINT "Part_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CuttingPartToProductGroup" (
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "usage" DECIMAL(10,2) NOT NULL,
    "usageUnit" "AreaUnit" NOT NULL,

    CONSTRAINT "CuttingPartToProductGroup_pkey" PRIMARY KEY ("productGroupId","partId","order")
);

-- CreateTable
CREATE TABLE "CuttingMaterialToProduct" (
    "productId" INTEGER NOT NULL,
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "cuttingMaterialId" INTEGER NOT NULL,

    CONSTRAINT "CuttingMaterialToProduct_pkey" PRIMARY KEY ("productId","partId","order")
);

-- CreateTable
CREATE TABLE "SizedPartToProductGroup" (
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,

    CONSTRAINT "SizedPartToProductGroup_pkey" PRIMARY KEY ("productGroupId","partId","order")
);

-- CreateTable
CREATE TABLE "SizedMaterialToProduct" (
    "productId" INTEGER NOT NULL,
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "sizedMaterialId" INTEGER NOT NULL,

    CONSTRAINT "SizedMaterialToProduct_pkey" PRIMARY KEY ("productId","partId","order")
);

-- CreateIndex
CREATE UNIQUE INDEX "CuttingMaterial_code_key" ON "CuttingMaterial"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SizedMaterial_code_key" ON "SizedMaterial"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Part_name_key" ON "Part"("name");

-- CreateIndex
CREATE INDEX "CuttingMaterialToProduct_productGroupId_partId_order_idx" ON "CuttingMaterialToProduct"("productGroupId", "partId", "order");

-- CreateIndex
CREATE INDEX "CuttingMaterialToProduct_cuttingMaterialId_idx" ON "CuttingMaterialToProduct"("cuttingMaterialId");

-- CreateIndex
CREATE INDEX "SizedMaterialToProduct_productGroupId_partId_order_idx" ON "SizedMaterialToProduct"("productGroupId", "partId", "order");

-- CreateIndex
CREATE INDEX "SizedMaterialToProduct_sizedMaterialId_idx" ON "SizedMaterialToProduct"("sizedMaterialId");

-- AddForeignKey
ALTER TABLE "SizeToSizedMaterial" ADD CONSTRAINT "SizeToSizedMaterial_sizedMaterialId_fkey" FOREIGN KEY ("sizedMaterialId") REFERENCES "SizedMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizeToSizedMaterial" ADD CONSTRAINT "SizeToSizedMaterial_sizeId_fkey" FOREIGN KEY ("sizeId") REFERENCES "Size"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuttingPartToProductGroup" ADD CONSTRAINT "CuttingPartToProductGroup_productGroupId_fkey" FOREIGN KEY ("productGroupId") REFERENCES "ProductGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuttingPartToProductGroup" ADD CONSTRAINT "CuttingPartToProductGroup_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuttingMaterialToProduct" ADD CONSTRAINT "CuttingMaterialToProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuttingMaterialToProduct" ADD CONSTRAINT "CuttingMaterialToProduct_productGroupId_partId_order_fkey" FOREIGN KEY ("productGroupId", "partId", "order") REFERENCES "CuttingPartToProductGroup"("productGroupId", "partId", "order") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CuttingMaterialToProduct" ADD CONSTRAINT "CuttingMaterialToProduct_cuttingMaterialId_fkey" FOREIGN KEY ("cuttingMaterialId") REFERENCES "CuttingMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizedPartToProductGroup" ADD CONSTRAINT "SizedPartToProductGroup_productGroupId_fkey" FOREIGN KEY ("productGroupId") REFERENCES "ProductGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizedPartToProductGroup" ADD CONSTRAINT "SizedPartToProductGroup_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizedMaterialToProduct" ADD CONSTRAINT "SizedMaterialToProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizedMaterialToProduct" ADD CONSTRAINT "SizedMaterialToProduct_productGroupId_partId_order_fkey" FOREIGN KEY ("productGroupId", "partId", "order") REFERENCES "SizedPartToProductGroup"("productGroupId", "partId", "order") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SizedMaterialToProduct" ADD CONSTRAINT "SizedMaterialToProduct_sizedMaterialId_fkey" FOREIGN KEY ("sizedMaterialId") REFERENCES "SizedMaterial"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed default parts (hand-written; editable later in Settings → Parts).
-- defaultKind only filters dropdowns; NULL = sourced either way depending on the model.
INSERT INTO "Part" ("name", "order", "defaultKind") VALUES
    ('Upper Primary', 1, 'CUTTING'),
    ('Upper Combination', 2, 'CUTTING'),
    ('Lining', 3, 'CUTTING'),
    ('Collar Padding', 4, 'CUTTING'),
    ('Heel Counter', 5, 'CUTTING'),
    ('Toe Puff', 6, 'CUTTING'),
    ('Sock Liner', 7, NULL),
    ('Insole Board', 8, NULL),
    ('Outsole', 9, 'SIZED'),
    ('Heel', 10, 'SIZED'),
    ('Shoe Last', 11, 'SIZED');
