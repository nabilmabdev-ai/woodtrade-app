// src/app/api/stock/batches/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
// --- ✅ FIX 1: Make sure 'Prisma' is imported ---
import { Prisma, Role } from '@prisma/client';
import { authorize } from '@/lib/authorize';

const CREATE_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER, Role.WAREHOUSE];

// The GET function remains unchanged.
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const productGroupId = searchParams.get('productGroupId');
  const brand = searchParams.get('brand');
  const inStock = searchParams.get('inStock');

  try {
    const whereClause: Prisma.StockBatchWhereInput = {};
    if (productGroupId) { whereClause.productGroupId = productGroupId; }
    if (brand) { whereClause.brand = brand; }
    if (inStock === 'true') { whereClause.quantity = { gt: 0 }; }

    const batches = await prisma.stockBatch.findMany({
      where: whereClause,
      include: { productGroup: true },
      orderBy: { purchaseDate: 'asc' },
    });

    return NextResponse.json(batches);
  } catch (error) {
    console.error('Erreur lors de la récupération des lots de stock:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: 'Impossible de récupérer les lots de stock', details: errorMessage }), { status: 500 });
  }
}

/**
 * Handles POST requests to create a new stock batch.
 * Now includes RBAC and creates an audit log entry.
 */
export async function POST(request: Request) {
  try {
    const user = await authorize(CREATE_ALLOWED_ROLES, 'POST /api/stock/batches');

    const body = await request.json();
    const { productGroupId, brand, quantity, costPerUnit, purchaseDate, location, supplierInvoiceId } = body;

    if (!productGroupId || quantity === undefined || costPerUnit === undefined) {
      return new NextResponse(JSON.stringify({ error: 'productGroupId, quantity, and costPerUnit are required.' }), { status: 400 });
    }
    if (quantity <= 0) {
      return new NextResponse(JSON.stringify({ error: 'Quantity must be a positive number.' }), { status: 400 });
    }

    const newBatch = await prisma.$transaction(async (tx) => {
        const createdBatch = await tx.stockBatch.create({
            data: { productGroupId, brand, quantity, costPerUnit, purchaseDate: purchaseDate ? new Date(purchaseDate) : new Date(), location, supplierInvoiceId },
        });

        await tx.auditLog.create({
            data: {
                userId: user.id,
                action: 'CREATE_STOCK_BATCH',
                resourceType: 'StockBatch',
                resourceId: createdBatch.id,
                // --- ✅ FIX 2: Use Prisma.JsonNull instead of null ---
                before: Prisma.JsonNull,
                after: createdBatch,
            }
        });

        return createdBatch;
    });

    return NextResponse.json(newBatch, { status: 201 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Erreur lors de la création du lot de stock:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: 'Impossible de créer le lot de stock.', details: errorMessage }), { status: 500 });
  }
}