// app/api/products/import/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role, InventoryMovementType } from '@prisma/client';
import csv from 'csv-parser';
import { Readable } from 'stream';

// Define the roles authorized to perform bulk imports.
const IMPORT_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

// Define the expected structure of a row in the CSV.
interface CsvRow {
  product_sku: string;
  product_name: string;
  family?: string;
  collection?: string;
  season_tag?: string;
  variant_sku: string;
  size?: string;
  color?: string;
  price: string;
  cost_price?: string;
  stock?: string;
  barcode?: string;
  unit?: string;
}

/**
 * Handles POST requests to bulk-import products and variants from a CSV file.
 */
export async function POST(request: NextRequest) {
  try {
    const user = await authorize(IMPORT_ALLOWED_ROLES, 'POST /api/products/import');
    
    const formData = await request.formData();
    const file = formData.get('file') as File | null;

    if (!file) {
      return new NextResponse(JSON.stringify({ error: 'No CSV file provided.' }), { status: 400 });
    }

    const fileBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(fileBuffer);

    const results: CsvRow[] = await new Promise((resolve, reject) => {
      const data: CsvRow[] = [];
      Readable.from(buffer)
        .pipe(csv())
        .on('data', (row) => data.push(row))
        .on('end', () => resolve(data))
        .on('error', (err) => reject(err));
    });

    let createdProducts = 0;
    let updatedProducts = 0;
    let createdVariants = 0;
    let updatedVariants = 0;
    
    await prisma.$transaction(async (tx) => {
      for (const [index, row] of results.entries()) {
        const rowNum = index + 2;

        if (!row.product_sku || !row.product_name || !row.variant_sku || !row.price) {
          throw new Error(`Row ${rowNum}: Missing required fields (product_sku, product_name, variant_sku, price).`);
        }
        const price = parseFloat(row.price);
        const cost_price = parseFloat(row.cost_price || '0');
        const stock = parseFloat(row.stock || '0');
        if (isNaN(price) || isNaN(cost_price) || isNaN(stock)) {
          throw new Error(`Row ${rowNum}: Invalid number format for price, cost_price, or stock.`);
        }

        // --- ✅ CORRECTED LOGIC TO COUNT CREATES VS UPDATES ---
        // 1. Check if the product (family) already exists.
        const existingProduct = await tx.product.findUnique({ where: { sku: row.product_sku } });

        // 2. Perform the upsert operation.
        const product = await tx.product.upsert({
          where: { sku: row.product_sku },
          update: { 
            name: row.product_name,
            family: row.family,
            collection: row.collection,
            seasonTag: row.season_tag,
          },
          create: {
            sku: row.product_sku,
            name: row.product_name,
            family: row.family,
            collection: row.collection,
            seasonTag: row.season_tag,
          },
        });
        
        // 3. Increment the correct counter based on whether the product existed before.
        if (existingProduct) {
            updatedProducts++;
        } else {
            createdProducts++;
        }
        // --- End of corrected block ---
        
        const existingVariant = await tx.productVariant.findUnique({ where: { sku: row.variant_sku } });

        const variant = await tx.productVariant.upsert({
          where: { sku: row.variant_sku },
          update: {
            productId: product.id,
            size: row.size,
            color: row.color,
            price: price,
            costPrice: cost_price,
            stock: { increment: stock },
            barcode: row.barcode,
            unit: row.unit || 'pièce',
          },
          create: {
            productId: product.id,
            sku: row.variant_sku,
            size: row.size,
            color: row.color,
            price: price,
            costPrice: cost_price,
            stock: stock,
            barcode: row.barcode,
            unit: row.unit || 'pièce',
          },
        });

        if (stock > 0) {
            await tx.inventoryMovement.create({
                data: {
                    productVariantId: variant.id,
                    userId: user.id,
                    quantity: stock,
                    type: InventoryMovementType.ADJUSTMENT,
                    reason: `Import CSV - Row ${rowNum}`,
                }
            });
        }
        
        if (!existingVariant) createdVariants++; else updatedVariants++;
      }
    }, {
        maxWait: 20000, // Increase timeouts for potentially long import transactions
        timeout: 60000,
    });

    return NextResponse.json({ 
        success: true,
        message: 'Import successful.',
        summary: {
            createdProducts,
            updatedProducts,
            createdVariants,
            updatedVariants,
            totalRows: results.length,
        }
    }, { status: 200 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Error during CSV import:', error);
    const errorMessage = error instanceof Error ? error.message : "Internal server error during import.";
    return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
  }
}