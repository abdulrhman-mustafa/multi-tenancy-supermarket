/*
  Warnings:

  - Added the required column `unit_type` to the `OrderItem` table without a default value. This is not possible if the table is not empty.
  - Added the required column `unit_type` to the `Product` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "Unit" AS ENUM ('PIECE', 'GRAM', 'MILLILITER');

-- AlterTable
ALTER TABLE "OrderItem" ADD COLUMN     "unit_type" "Unit" NOT NULL;

-- AlterTable
ALTER TABLE "Product" ADD COLUMN     "unit_type" "Unit" NOT NULL;
