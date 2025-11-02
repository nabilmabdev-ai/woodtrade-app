// src/app/api/returns/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role, CashRegisterSessionStatus, InventoryMovementType, OrderStatus, InvoiceStatus, CreditNoteStatus } from '@prisma/client';

interface ReturnItem {
  productVariantId: string;
  quantity: number;
  unitPrice: number;
}

type ReturnOutcome = 
  | { type: 'REFUND'; method: 'CASH' | 'CARD' | 'TRANSFER'; cashRegisterSessionId?: string }
  | { type: 'CREDIT_NOTE' };

// Define the roles authorized to process returns.
const ALLOWED_ROLES: Role[] = [Role.CASHIER, Role.ADMIN, Role.SUPER_ADMIN, Role.MANAGER];

/**
 * Gère la requête POST pour traiter un retour de produit.
 */
export async function POST(request: Request) {
  try {
    const user = await authorize(ALLOWED_ROLES, 'POST /api/returns');

    const body = await request.json();
    const {
      originalOrderId,
      originalInvoiceId,
      items,
      reason,
      outcome, 
    } = body as {
      originalOrderId: string;
      originalInvoiceId: string;
      items: ReturnItem[];
      reason?: string;
      outcome: ReturnOutcome;
    };

    if (!originalOrderId || !originalInvoiceId || !items || items.length === 0 || !outcome) {
      return new NextResponse(JSON.stringify({ error: 'Données de retour incomplètes.' }), { status: 400 });
    }
    if (outcome.type === 'REFUND' && outcome.method === 'CASH' && !outcome.cashRegisterSessionId) {
      return new NextResponse(JSON.stringify({ error: 'La session de caisse est requise pour un remboursement en espèces.' }), { status: 400 });
    }
    const totalAmount = items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
    if (totalAmount <= 0) {
      return new NextResponse(JSON.stringify({ error: 'Le montant du retour doit être positif.' }), { status: 400 });
    }

    const result = await prisma.$transaction(async (tx) => {
      const originalOrder = await tx.customerOrder.findUnique({
        where: { id: originalOrderId },
        include: { invoices: true, lines: true }
      });
      if (!originalOrder) throw new Error("La commande originale n'a pas été trouvée.");
      const invoiceExistsOnOrder = originalOrder.invoices.some(inv => inv.id === originalInvoiceId);
      if (!invoiceExistsOnOrder) throw new Error("La facture fournie ne correspond pas à la commande originale.");
      
      if (outcome.type === 'REFUND' && outcome.method === 'CASH') {
        const cashSession = await tx.cashRegisterSession.findUnique({ where: { id: outcome.cashRegisterSessionId } });
        if (!cashSession || cashSession.status !== CashRegisterSessionStatus.OPEN) {
            throw new Error("Session de caisse invalide ou fermée.");
        }
      }
      
      const returnOrder = await tx.returnOrder.create({
        data: {
          originalOrderId,
          processedByUserId: user.id,
          reason,
          totalRefund: totalAmount,
          lines: { create: items.map(item => ({ productVariantId: item.productVariantId, quantity: item.quantity, unitPrice: item.unitPrice, totalPrice: item.quantity * item.unitPrice })) },
        },
      });

      if (outcome.type === 'REFUND') {
        await tx.refund.create({
          data: {
              returnOrderId: returnOrder.id,
              invoiceId: originalInvoiceId,
              amount: totalAmount,
              method: outcome.method,
              cashRegisterSessionId: outcome.method === 'CASH' ? outcome.cashRegisterSessionId : null,
          }
        });
        await tx.invoice.update({
            where: { id: originalInvoiceId },
            data: { status: InvoiceStatus.REFUNDED }
        });
      } else if (outcome.type === 'CREDIT_NOTE') {
        await tx.creditNote.create({
          data: {
            companyId: originalOrder.companyId,
            initialAmount: totalAmount,
            remainingAmount: totalAmount,
            fromReturnId: returnOrder.id,
            reason: `Avoir sur retour commande #${originalOrder.id.substring(0,8)}`,
            status: CreditNoteStatus.AVAILABLE,
          }
        });
      }

      // --- ✅ CORRECTED LOGIC FOR INVENTORY ---
      for (const item of items) {
        // 1. Directly update the stock on the ProductVariant.
        await tx.productVariant.update({ 
            where: { id: item.productVariantId }, 
            data: { stock: { increment: item.quantity } } 
        });
        
        // 2. Create the movement record, linking it directly to the productVariantId.
        await tx.inventoryMovement.create({
          data: {
            productVariantId: item.productVariantId, // Use productVariantId
            userId: user.id,
            quantity: item.quantity,
            type: InventoryMovementType.RETURN_IN,
            reason: `Retour commande #${originalOrder.id.substring(0, 8)}. Ref Retour: ${returnOrder.id}`,
          }
        });
      }

      const totalOriginalQuantity = originalOrder.lines.reduce((sum, line) => sum + line.quantity, 0);
      const totalReturnedQuantity = items.reduce((sum, item) => sum + item.quantity, 0);
      const newStatus = totalReturnedQuantity >= totalOriginalQuantity ? OrderStatus.RETURNED : OrderStatus.PARTIALLY_RETURNED;
      await tx.customerOrder.update({ where: { id: originalOrderId }, data: { status: newStatus } });
      
      console.log(`AUDIT: User '${user.email}' processed return (ID: ${returnOrder.id}) for order '${originalOrderId}'. Outcome: ${outcome.type}.`);
      return returnOrder;
    });

    return NextResponse.json(result, { status: 201 });

  } catch (err) {
    console.error("Erreur lors du traitement du retour:", err);
    const errorMessage = err instanceof Error ? err.message : "Impossible de traiter le retour.";
    return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
  }
}