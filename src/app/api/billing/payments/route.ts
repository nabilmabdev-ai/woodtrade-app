// src/app/api/billing/payments/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { PaymentStatus, Prisma, CustomerAccountTransactionType } from '@prisma/client';
import { authorize } from '@/lib/authorize';
import { backendPermissionsMap } from '@/lib/permissions-map';

const GET_ALLOWED_ROLES = backendPermissionsMap['/billing/payments']['GET'];
const POST_ALLOWED_ROLES = backendPermissionsMap['/billing/payments']['POST'];

// --- GET function remains the same ---
export async function GET(request: Request) {
  try {
    await authorize(GET_ALLOWED_ROLES, 'GET /billing/payments');
    // ... (rest of the GET function is correct)
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20', 10);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const status = searchParams.get('status');
    const searchTerm = searchParams.get('q');
    const offset = (page - 1) * limit;

    const whereClause: Prisma.PaymentWhereInput = {};
    if (status && Object.values(PaymentStatus).includes(status as PaymentStatus)) {
      whereClause.status = status as PaymentStatus;
    }
    if (searchTerm) {
      whereClause.company = { name: { contains: searchTerm, mode: 'insensitive' } };
    }

    const [payments, total] = await prisma.$transaction([
      prisma.payment.findMany({
        where: whereClause,
        include: {
          company: { select: { name: true } },
          allocations: true,
        },
        orderBy: { paymentDate: 'desc' },
        take: limit,
        skip: offset,
      }),
      prisma.payment.count({ where: whereClause }),
    ]);

    const paymentsWithRemainingAmount = payments.map(p => {
        const allocatedAmount = p.allocations.reduce((sum, alloc) => sum + alloc.amountAllocated, 0);
        return { ...p, remainingAmount: p.amount - allocatedAmount };
    });

    return NextResponse.json({
      data: paymentsWithRemainingAmount,
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) },
    });
  } catch (error) {
    console.error('Erreur lors de la récupération des paiements:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: 'Impossible de récupérer les paiements', details: errorMessage }), { status: 500 });
  }
}

/**
 * Gère la requête POST pour enregistrer manuellement un nouveau paiement.
 */
export async function POST(request: Request) {
  try {
    await authorize(POST_ALLOWED_ROLES, 'POST /billing/payments');

    const body = await request.json();
    const { companyId, amount, paymentDate, method } = body as {
      companyId: string;
      amount: number;
      paymentDate: string;
      method: string;
    };

    if (!companyId || !amount || amount <= 0 || !paymentDate || !method) {
      return new NextResponse(
        JSON.stringify({ error: 'Données de paiement incomplètes ou invalides.' }),
        { status: 400 }
      );
    }

    // --- ✅ CORRECTED CODE: Use a transaction to ensure data integrity ---
    const newPayment = await prisma.$transaction(async (tx) => {
      // 1. Create the payment record.
      const createdPayment = await tx.payment.create({
        data: {
          companyId,
          amount,
          paymentDate: new Date(paymentDate),
          method,
          status: PaymentStatus.AVAILABLE,
        },
      });

      // 2. Fetch the customer's account to get the current balance.
      const account = await tx.customerAccount.findUniqueOrThrow({
        where: { companyId: createdPayment.companyId },
      });

      // 3. Calculate the new balance in a variable.
      const newBalance = account.balance - createdPayment.amount;

      // 4. Update the account balance and create the transaction log in one operation.
      await tx.customerAccount.update({
        where: { id: account.id },
        data: {
          balance: newBalance, // Set the new balance directly
          transactions: {
            create: {
              type: CustomerAccountTransactionType.PAYMENT,
              amount: -createdPayment.amount, // Payments are negative
              closingBalance: newBalance, // Provide the calculated number
              referenceId: createdPayment.id,
              notes: `Payment recorded. Method: ${method}`,
            },
          },
        },
      });

      return createdPayment;
    });
    // --- End of corrected block ---

    return NextResponse.json(newPayment, { status: 201 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Erreur lors de la création du paiement:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de créer le paiement', details: errorMessage }),
      { status: 500 }
    );
  }
}