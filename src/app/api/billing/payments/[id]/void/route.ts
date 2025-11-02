// src/app/api/billing/payments/[id]/void/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PaymentStatus, Role } from '@prisma/client';
import { authorize } from '@/lib/authorize';

const ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

/**
 * Handles the POST request to void a customer payment.
 * A payment can only be voided if it has not been allocated to any invoice.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await authorize(ALLOWED_ROLES, 'POST /billing/payments/[id]/void');
    
    const { id: paymentId } = await context.params;

    const payment = await prisma.payment.findUnique({
      where: { id: paymentId },
      include: { allocations: true },
    });

    if (!payment) {
      return new NextResponse(JSON.stringify({ error: 'Paiement non trouvé.' }), { status: 404 });
    }

    if (payment.status === PaymentStatus.VOID) {
      return new NextResponse(JSON.stringify({ error: 'Ce paiement est déjà annulé.' }), { status: 409 });
    }
    
    // Business rule: A payment cannot be voided if it's already been used.
    if (payment.allocations && payment.allocations.length > 0) {
      return new NextResponse(
        JSON.stringify({ error: 'Impossible d\'annuler un paiement qui a déjà été affecté à une ou plusieurs factures.' }),
        { status: 409 } // 409 Conflict
      );
    }
    
    const voidedPayment = await prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: PaymentStatus.VOID,
      },
    });

    return NextResponse.json(voidedPayment, { status: 200 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error("Erreur lors de l'annulation du paiement:", error);
    const errorMessage = error instanceof Error ? error.message : "Impossible de traiter la requête.";
    return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 500 });
  }
}