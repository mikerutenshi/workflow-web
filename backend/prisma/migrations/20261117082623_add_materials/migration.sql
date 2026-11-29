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
    ('Upper Utama', 1, false),
    ('Upper Kombinasi', 2, true),
    ('Lapis', 3, true),
    ('Busa', 4, true),
    ('Penguat Tumit', 5, false),
    ('Penguat Ujung', 6, false),
    ('Sock', 7, false),
    ('Insole Board', 8, false),
    ('Sol', 9, false),
    ('Hak', 10, false),
    ('Last', 11, false),
    ('Tamsin', 12, false),
    ('Mata Itik', 13, false),
    ('Kait', 14, false),
    ('Gesper', 15, true),
    ('Tali Sepatu', 16, false),
    ('Elastis', 17, false),
    ('Velcro', 18, false),
    ('Seleting', 19, false),
    ('Label', 20, true),
    ('Logo', 21, true),
    ('Dus', 22, true),
    ('Benang', 23, true),
    ('Packing', 24, true),
    ('Aksesoris', 25, true);
