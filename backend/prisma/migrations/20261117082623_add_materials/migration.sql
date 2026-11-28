-- CreateEnum
CREATE TYPE "MaterialUnit" AS ENUM ('CM2', 'M2', 'SQFT', 'CM', 'M', 'YARD', 'PIECE', 'PAIR', 'SET', 'G', 'KG', 'ML', 'L', 'ROLL', 'SHEET', 'BOX', 'CONE');

-- CreateTable
CREATE TABLE "Material" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "MaterialUnit" NOT NULL,
    "pricePerUnit" INTEGER,
    "isPerSize" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Material_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaterialToPart" (
    "materialId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,

    CONSTRAINT "MaterialToPart_pkey" PRIMARY KEY ("materialId","partId")
);

-- CreateTable
CREATE TABLE "Part" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "isRepeatable" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Part_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PartToProductGroup" (
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL,
    "unit" "MaterialUnit" NOT NULL,

    CONSTRAINT "PartToProductGroup_pkey" PRIMARY KEY ("productGroupId","partId","order")
);

-- CreateTable
CREATE TABLE "MaterialToProduct" (
    "productId" INTEGER NOT NULL,
    "productGroupId" INTEGER NOT NULL,
    "partId" INTEGER NOT NULL,
    "order" INTEGER NOT NULL,
    "materialId" INTEGER NOT NULL,

    CONSTRAINT "MaterialToProduct_pkey" PRIMARY KEY ("productId","partId","order")
);

-- CreateIndex
CREATE UNIQUE INDEX "Material_name_key" ON "Material"("name");

-- CreateIndex
CREATE INDEX "MaterialToPart_partId_idx" ON "MaterialToPart"("partId");

-- CreateIndex
CREATE UNIQUE INDEX "Part_name_key" ON "Part"("name");

-- CreateIndex
CREATE INDEX "MaterialToProduct_productGroupId_partId_order_idx" ON "MaterialToProduct"("productGroupId", "partId", "order");

-- CreateIndex
CREATE INDEX "MaterialToProduct_materialId_idx" ON "MaterialToProduct"("materialId");

-- AddForeignKey
ALTER TABLE "MaterialToPart" ADD CONSTRAINT "MaterialToPart_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialToPart" ADD CONSTRAINT "MaterialToPart_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartToProductGroup" ADD CONSTRAINT "PartToProductGroup_productGroupId_fkey" FOREIGN KEY ("productGroupId") REFERENCES "ProductGroup"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PartToProductGroup" ADD CONSTRAINT "PartToProductGroup_partId_fkey" FOREIGN KEY ("partId") REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialToProduct" ADD CONSTRAINT "MaterialToProduct_productId_fkey" FOREIGN KEY ("productId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialToProduct" ADD CONSTRAINT "MaterialToProduct_productGroupId_partId_order_fkey" FOREIGN KEY ("productGroupId", "partId", "order") REFERENCES "PartToProductGroup"("productGroupId", "partId", "order") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialToProduct" ADD CONSTRAINT "MaterialToProduct_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Seed default parts (hand-written; editable later in Settings → Parts).
-- isRepeatable: a shoe group may list the part more than once.
INSERT INTO "Part" ("name", "order", "isRepeatable") VALUES
    ('Upper Primary', 1, false),
    ('Upper Combination', 2, true),
    ('Lining', 3, true),
    ('Padding', 4, true),
    ('Heel Counter', 5, false),
    ('Toe Puff', 6, false),
    ('Sock Liner', 7, false),
    ('Insole Board', 8, false),
    ('Outsole', 9, false),
    ('Heel', 10, false),
    ('Shoe Last', 11, false),
    ('Shank', 12, false),
    ('Eyelets', 13, false),
    ('Hook', 14, false),
    ('Buckle', 15, true),
    ('Laces', 16, false),
    ('Elastic', 17, false),
    ('Velcro', 18, false),
    ('Zipper', 19, false),
    ('Label', 20, true),
    ('Logo', 21, true),
    ('Shoe Box', 22, true),
    ('Thread', 23, true),
    ('Packing', 24, true),
    ('Accessory', 25, true);
