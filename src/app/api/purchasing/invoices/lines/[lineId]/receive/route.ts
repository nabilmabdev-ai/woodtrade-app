// src/app/api/purchasing/invoices/lines/[lineId]/receive/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { InventoryMovementType } from '@prisma/client'; // Import the enum
import { authorize } from '@/lib/authorize'; // Import authorize
import { backendPermissionsMap } from '@/lib/permissions-map'; // Import permissions map

const ALLOWED_ROLES = backendPermissionsMap['/inventory/adjust']['POST']; // Reuse warehouse management permissions

/**
 * Handles the POST request to record the reception of goods for a specific supplier invoice line.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ lineId: string }> }
) {
  const { lineId } = await context.params;
  try {
    // Authorize the user performing the action
    const user = await authorize(ALLOWED_ROLES, `POST /api/purchasing/invoices/lines/${lineId}/receive`);

    const body = await request.json();
    const { quantityToReceive, location } = body as { quantityToReceive: number; location?: string; };

    if (!quantityToReceive || quantityToReceive <= 0) {
      return new NextResponse(JSON.stringify({ error: "La quantité à réceptionner doit être un nombre positif." }), { status: 400 });
    }

    const updatedLine = await prisma.$transaction(async (tx) => {
      // 1. Retrieve the invoice line and validate the quantity
      const line = await tx.supplierInvoiceLine.findUniqueOrThrow({
        where: { id: lineId },
        include: { 
          invoice: true,
          productVariant: {
            include: {
              product: true,
            }
          }
        },
      });

      const remainingToReceive = line.quantity - line.receivedQuantity;
      if (quantityToReceive > remainingToReceive + 0.001) {
        throw new Error(`La quantité à réceptionner (${quantityToReceive}) dépasse la quantité restante (${remainingToReceive}).`);
      }

      // 2. Update the received quantity on the invoice line
      const updatedInvoiceLine = await tx.supplierInvoiceLine.update({
        where: { id: lineId },
        data: { receivedQuantity: { increment: quantityToReceive } },
      });

      // --- ✅ CORRECTED LOGIC: Update ProductVariant stock directly ---
      // 3. Update the stock on the ProductVariant model.
      await tx.productVariant.update({
        where: { id: line.productVariantId },
        data: { stock: { increment: quantityToReceive } },
      });

      // --- BATCH CREATION LOGIC (This part was already correct) ---
      let newBatchId: string | null = null;
      const parentProduct = line.productVariant.product;
      if (parentProduct.productGroupId) {
        const newBatch = await tx.stockBatch.create({
          data: {
            productGroupId: parentProduct.productGroupId,
            quantity: quantityToReceive,
            costPerUnit: line.unitPrice,
            purchaseDate: line.invoice.invoiceDate,
            location: location,
            supplierInvoiceId: line.invoiceId,
          }
        });
        newBatchId = newBatch.id;
      }

      // --- ✅ CORRECTED LOGIC: Create InventoryMovement ---
      // 4. Create an inventory movement for traceability, now linked to the product variant.
      await tx.inventoryMovement.create({
        data: {
          productVariantId: line.productVariantId, // Link directly to the variant
          userId: user.id, // Use the authorized user's ID
          quantity: quantityToReceive,
          type: InventoryMovementType.PURCHASE,
          reason: `Réception facture fournisseur #${line.invoice.invoiceNumber || line.invoiceId.substring(0, 8)}`,
          stockBatchId: newBatchId,
        },
      });

      return updatedInvoiceLine;
    });

    return NextResponse.json(updatedLine, { status: 200 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error(`Erreur lors de la réception des marchandises pour la ligne ${lineId}:`, error);
    const errorMessage = error instanceof Error ? error.message : "Impossible de traiter la requête.";
    return new NextResponse(
      JSON.stringify({ error: errorMessage }),
      { status: 500 }
    );
  }
}