// src/app/api/customers/[id]/account/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Handles GET requests to fetch the account details and transaction
 * history for a specific customer.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id: companyId } = await context.params;

    if (!companyId) {
      return new NextResponse(JSON.stringify({ error: "L'ID du client est manquant." }), { status: 400 });
    }

    // Find the customer's account.
    // An account may not exist if they've never had a credit transaction.
    const account = await prisma.customerAccount.findUnique({
      where: {
        companyId: companyId,
      },
      include: {
        // Include all transactions, sorted with the most recent first.
        transactions: {
          orderBy: {
            createdAt: 'desc',
          },
        },
      },
    });

    // If no account is found, it's not an error. It just means the customer
    // has a zero balance and no transaction history. The frontend will handle this.
    if (!account) {
      return new NextResponse(JSON.stringify({ error: 'Aucun compte de crédit trouvé pour ce client.' }), { status: 404 });
    }

    return NextResponse.json(account);

  } catch (error) {
    const companyId = (await context.params).id;
    console.error(`Erreur lors de la récupération du compte pour le client ${companyId}:`, error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de récupérer les données du compte', details: errorMessage }),
      { status: 500 }
    );
  }
}