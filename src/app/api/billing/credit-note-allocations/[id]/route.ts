// src/app/api/billing/credit-note-allocations/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { InvoiceStatus, CreditNoteStatus, Role } from '@prisma/client';
import { authorize } from '@/lib/authorize';

// Les rôles autorisés à détacher des paiements/avoirs
const ALLOWED_ROLES: Role[] = ['SUPER_ADMIN', 'ADMIN', 'MANAGER', 'ACCOUNTANT'];

/**
 * Gère la requête DELETE pour supprimer (détacher) une allocation d'avoir.
 * Cela a pour effet de "rembourser" l'avoir et d'augmenter le solde dû de la facture.
 */
export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    // Autoriser l'utilisateur
    await authorize(ALLOWED_ROLES, 'DELETE /billing/credit-note-allocations');

    const { id: allocationId } = await context.params;

    const result = await prisma.$transaction(async (tx) => {
      // 1. Trouver l'allocation pour obtenir les IDs de la facture et de l'avoir.
      const allocation = await tx.creditNoteAllocation.findUniqueOrThrow({
        where: { id: allocationId },
      });
      const { invoiceId, creditNoteId, amountAllocated } = allocation;

      // 2. Supprimer l'enregistrement d'allocation.
      await tx.creditNoteAllocation.delete({
        where: { id: allocationId },
      });

      // 3. Mettre à jour l'avoir : augmenter le montant restant et ajuster le statut.
      const creditNote = await tx.creditNote.findUniqueOrThrow({
          where: { id: creditNoteId },
      });
      const newRemainingAmount = creditNote.remainingAmount + amountAllocated;
      
      let newCreditNoteStatus: CreditNoteStatus = CreditNoteStatus.PARTIALLY_USED;
      if (Math.abs(creditNote.initialAmount - newRemainingAmount) < 0.01) {
          newCreditNoteStatus = CreditNoteStatus.AVAILABLE;
      }
      
      await tx.creditNote.update({
        where: { id: creditNoteId },
        data: {
          remainingAmount: newRemainingAmount,
          status: newCreditNoteStatus,
        },
      });

      // 4. Récupérer la facture et recalculer son statut.
      const invoice = await tx.invoice.findUniqueOrThrow({
        where: { id: invoiceId },
        include: { paymentAllocations: true, creditNoteAllocations: true },
      });

      // Recalculer le total alloué (sans l'allocation supprimée)
      const totalAllocatedToInvoice =
        invoice.paymentAllocations.reduce((s, a) => s + a.amountAllocated, 0) +
        invoice.creditNoteAllocations
            .filter(a => a.id !== allocationId) // Exclure l'allocation que nous venons de supprimer
            .reduce((s, a) => s + a.amountAllocated, 0);

      let newInvoiceStatus: InvoiceStatus = InvoiceStatus.UNPAID;
      if (Math.abs(invoice.total - totalAllocatedToInvoice) < 0.01) {
        newInvoiceStatus = InvoiceStatus.PAID;
      } else if (totalAllocatedToInvoice > 0) {
        newInvoiceStatus = InvoiceStatus.PARTIALLY_PAID;
      }
      
      await tx.invoice.update({ where: { id: invoiceId }, data: { status: newInvoiceStatus } });

      return { success: true, message: 'Allocation détachée avec succès.' };
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error("Erreur lors de la suppression de l'allocation d'avoir:", error);
    const errorMessage = error instanceof Error ? error.message : "Impossible de traiter la requête.";
    return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
  }
}