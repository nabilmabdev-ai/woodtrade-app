// src/app/api/stock/audit/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { backendPermissionsMap } from '@/lib/permissions-map';

// Only roles that can manage the warehouse can perform an audit.
const ALLOWED_ROLES = backendPermissionsMap['/inventory/adjust']['POST'];

/**
 * Handles GET requests to perform a stock audit for a single product variant.
 * It compares the current recorded quantity with the sum of all historical movements.
 */
export async function GET(request: NextRequest) {
  try {
    await authorize(ALLOWED_ROLES, 'GET /api/stock/audit');
    
    const { searchParams } = new URL(request.url);
    const productVariantId = searchParams.get('productVariantId');

    if (!productVariantId) {
      return new NextResponse(JSON.stringify({ error: 'productVariantId is required.' }), { status: 400 });
    }

    // --- ✅ CORRECTED LOGIC ---

    // 1. Fetch the current quantity from the 'stock' field on the ProductVariant table.
    const variantRecord = await prisma.productVariant.findUnique({
      where: { id: productVariantId },
    });
    // If the variant doesn't exist for some reason, its stock is considered 0.
    const currentQuantity = variantRecord?.stock ?? 0;

    // 2. Fetch all movements and calculate the theoretical stock level.
    // The movements are now linked directly to the product variant.
    const movements = await prisma.inventoryMovement.findMany({
      where: { productVariantId: productVariantId },
      orderBy: { createdAt: 'desc' },
      include: { user: { select: { name: true, email: true } } },
    });
    const calculatedQuantity = movements.reduce((sum, movement) => sum + movement.quantity, 0);

    // 3. Calculate the difference.
    const difference = currentQuantity - calculatedQuantity;

    // 4. Return the results.
    return NextResponse.json({
      currentQuantity,
      calculatedQuantity,
      difference,
      movements,
    });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Error during stock audit:', error);
    return new NextResponse(
      JSON.stringify({ error: 'Failed to perform stock audit.' }),
      { status: 500 }
    );
  }
}