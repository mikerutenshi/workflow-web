-- CreateEnum
CREATE TYPE "MaterialUnit" AS ENUM ('CM2', 'M2', 'SQFT', 'CM', 'M', 'YARD', 'PIECE', 'PAIR', 'SET', 'G', 'KG', 'ML', 'L', 'ROLL', 'SHEET', 'BOX', 'CONE');

-- CreateTable
CREATE TABLE "Material" (
    "id" SERIAL NOT NULL,
    "name" TEXT NOT NULL,
    "unit" "MaterialUnit" NOT NULL,
    "pricePerUnit" INTEGER,
    "perSize" BOOLEAN NOT NULL DEFAULT false,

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
INSERT INTO "Part" ("name", "order") VALUES
    ('Upper Primary', 1),
    ('Upper Combination', 2),
    ('Lining', 3),
    ('Padding', 4),
    ('Heel Counter', 5),
    ('Toe Puff', 6),
    ('Sock Liner', 7),
    ('Insole Board', 8),
    ('Outsole', 9),
    ('Heel', 10),
    ('Shoe Last', 11),
    ('Shank', 12),
    ('Eyelets', 13),
    ('Hook', 14),
    ('Buckle', 15),
    ('Laces', 16),
    ('Elastic', 17),
    ('Velcro', 18),
    ('Zipper', 19),
    ('Label', 20),
    ('Logo', 21),
    ('Shoe Box', 22),
    ('Thread', 23),
    ('Packing', 24),
    ('Accessory', 25);
