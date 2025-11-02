// app/api/products/[id]/variants/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';

/**
 * Handles POST requests to create a new variant for a specific product.
 * [PHASE 3] Completely updated to handle the new detailed ProductVariant model.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: productId } = await context.params;
    const body = await request.json();
    const { unit, size, color, price, costPrice, sku, stock, barcode } = body;

    // --- [PHASE 3] Expanded Validation ---
    if (!unit || price === undefined || sku === undefined || stock === undefined) {
      return new NextResponse(JSON.stringify({ error: 'Unit, price, SKU, and stock are required fields.' }), { status: 400 });
    }
    
    const priceFloat = parseFloat(price);
    const costPriceFloat = parseFloat(costPrice || '0');
    const stockFloat = parseFloat(stock);

    if (isNaN(priceFloat) || priceFloat < 0) {
        return new NextResponse(JSON.stringify({ error: 'Price must be a valid non-negative number.' }), { status: 400 });
    }
    if (isNaN(costPriceFloat) || costPriceFloat < 0) {
        return new NextResponse(JSON.stringify({ error: 'Cost price must be a valid non-negative number.' }), { status: 400 });
    }
    if (isNaN(stockFloat) || stockFloat < 0) {
        return new NextResponse(JSON.stringify({ error: 'Stock must be a valid non-negative number.' }), { status: 400 });
    }

    // --- [PHASE 3] Updated Creation Logic ---
    const newVariant = await prisma.productVariant.create({
      data: {
        productId,
        unit,
        size: size || null,
        color: color || null,
        price: priceFloat,
        costPrice: costPriceFloat,
        sku: sku,
        stock: stockFloat,
        barcode: barcode || null,
      }
    });

    // Also create an initial inventory movement for the starting stock
    if (stockFloat > 0) {
        await prisma.inventoryMovement.create({
            data: {
                productVariantId: newVariant.id,
                quantity: stockFloat,
                type: 'ADJUSTMENT',
                reason: 'Stock initial lors de la création de la variante',
            }
        });
    }

    return NextResponse.json(newVariant, { status: 201 });

  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2003') { // Foreign key constraint failed (product not found)
            return new NextResponse(JSON.stringify({ error: 'Product not found.' }), { status: 404 });
        }
        if (error.code === 'P2002') { // Unique constraint failed
            const target = (error.meta?.target as string[]) || [];
            if (target.includes('sku')) {
                 return new NextResponse(JSON.stringify({ error: 'Une variante avec ce SKU existe déjà.' }), { status: 409 });
            }
            if (target.includes('barcode')) {
                 return new NextResponse(JSON.stringify({ error: 'Une variante avec ce code-barres existe déjà.' }), { status: 409 });
            }
        }
    }
    console.error(`Error creating variant for product:`, error);
    return new NextResponse(JSON.stringify({ error: 'Failed to create product variant.' }), { status: 500 });
  }
}