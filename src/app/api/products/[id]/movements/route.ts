// src/app/api/products/[id]/movements/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { backendPermissionsMap } from '@/lib/permissions-map';

// Reuse warehouse viewing permissions
const ALLOWED_ROLES = backendPermissionsMap['/inventory']['GET'];

/**
 * Handles GET requests to fetch the inventory movement history for all variants of a specific product.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await authorize(ALLOWED_ROLES, 'GET /api/products/[id]/movements');
    const { id: productId } = await context.params;

    if (!productId) {
      return new NextResponse(JSON.stringify({ error: "L'ID du produit est manquant." }), { status: 400 });
    }

    // 1. Find all variants associated with the given product ID.
    const variants = await prisma.productVariant.findMany({
      where: { productId: productId },
      select: { id: true },
    });

    const variantIds = variants.map(v => v.id);

    // 2. Find all inventory movements for those variants.
    const movements = await prisma.inventoryMovement.findMany({
      where: {
        productVariantId: {
          in: variantIds,
        },
      },
      include: {
        user: {
          select: { name: true, email: true },
        },
        productVariant: { // Include variant details to know which variant was affected
          select: { sku: true, size: true, color: true, unit: true },
        }
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: 200, // Limit results for performance
    });

    return NextResponse.json(movements);

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error(`Erreur lors de la récupération des mouvements de stock pour le produit:`, error);
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de récupérer les mouvements de stock.' }),
      { status: 500 }
    );
  }
}