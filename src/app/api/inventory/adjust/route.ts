// src/app/api/inventory/adjust/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { backendPermissionsMap } from '@/lib/permissions-map';
import { authorize } from '@/lib/authorize';
import { InventoryMovementType } from '@prisma/client';

const ALLOWED_ROLES = backendPermissionsMap['/inventory/adjust']['POST'];

export async function POST(request: Request) {
  try {
    const user = await authorize(ALLOWED_ROLES, 'POST /inventory/adjust');

    const body = await request.json();
    const { productVariantId, quantity, reason } = body;

    if (!productVariantId || quantity === undefined || !reason) {
      return new NextResponse(JSON.stringify({ error: 'Données manquantes : productVariantId, quantity, et reason sont requis.' }), { status: 400 });
    }

    const quantityFloat = parseFloat(quantity);
    if (isNaN(quantityFloat)) {
      return new NextResponse(JSON.stringify({ error: 'La quantité doit être un nombre.' }), { status: 400 });
    }

    // --- ✅ CORRECTED LOGIC ---
    // All operations are within a transaction to ensure atomicity.
    const result = await prisma.$transaction(async (tx) => {
      // 1. Directly update the 'stock' on the ProductVariant.
      // This will throw an error if the variant doesn't exist, which is correct.
      const updatedVariant = await tx.productVariant.update({
        where: { id: productVariantId },
        data: { stock: { increment: quantityFloat } },
      });

      // Optional: Check if the new stock level is negative.
      // Depending on business logic, you might want to throw an error here.
      if (updatedVariant.stock < 0) {
        console.warn(`Stock for variant ${productVariantId} is now negative: ${updatedVariant.stock}`);
      }

      // 2. Create the inventory movement record for traceability.
      // This now links directly to the productVariantId.
      const movement = await tx.inventoryMovement.create({
        data: {
          productVariantId: productVariantId,
          quantity: quantityFloat,
          type: quantityFloat > 0 ? InventoryMovementType.ADJUSTMENT : InventoryMovementType.ADJUSTMENT,
          reason: reason,
          userId: user.id,
        },
      });

      return { updatedVariant, movement };
    });

    return NextResponse.json(result, { status: 200 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error("Erreur lors de l'ajustement de l'inventaire:", error);
    const errorMessage = error instanceof Error ? error.message : "Impossible de traiter l'ajustement";
    // Handle case where the product variant doesn't exist
    if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2025') {
        return new NextResponse(JSON.stringify({ error: "Product variant not found." }), { status: 404 });
    }
    return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
  }
}