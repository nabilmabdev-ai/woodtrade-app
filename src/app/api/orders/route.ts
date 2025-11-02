// src/app/api/orders/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { CustomerAccountTransactionType } from '@prisma/client';

interface OrderLineData {
  productVariantId: string;
  quantity: number;
  unitPrice: number;
}

/**
 * Gère la requête GET pour récupérer toutes les commandes.
 * (This function remains unchanged).
 */
export async function GET() {
  try {
    const orders = await prisma.customerOrder.findMany({
      include: {
        company: { select: { name: true } },
        lines: true,
      },
      orderBy: { createdAt: 'desc' },
    });
    return NextResponse.json(orders);
  } catch (error) {
    console.error('Erreur lors de la récupération des commandes:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de récupérer les commandes', details: errorMessage }),
      { status: 500 }
    );
  }
}

/**
 * Gère la requête POST pour créer une nouvelle commande.
 *
 * ✅ CORRECTION DE LOGIQUE FINANCIÈRE :
 * Calcule et sauvegarde correctement les champs `subtotal`, `grandTotal` pour la commande,
 * et le `totalPrice` pour chaque ligne de commande.
 * Also corrects the customer account transaction creation.
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { companyId, contactId, userId, lines } = body;

    if (!companyId || !contactId || !userId || !lines || lines.length === 0) {
      return new NextResponse(
        JSON.stringify({ error: 'Données de commande incomplètes' }),
        { status: 400 }
      );
    }

    // --- ✅ CORRECTED LOGIC: Use a transaction for the entire operation ---
    const newOrder = await prisma.$transaction(async (tx) => {
        // 1. Calculate totals from the line items.
        const subtotal = lines.reduce((acc: number, line: OrderLineData) => {
            return acc + line.quantity * line.unitPrice;
        }, 0);
        const grandTotal = subtotal;

        // 2. Create the CustomerOrder record.
        const createdOrder = await tx.customerOrder.create({
            data: {
            companyId,
            contactId,
            userId,
            subtotal,
            grandTotal,
            status: 'PENDING',
            lines: {
                create: lines.map((line: OrderLineData) => ({
                productVariantId: line.productVariantId,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                totalPrice: line.quantity * line.unitPrice, 
                })),
            },
            },
            include: {
            lines: true,
            },
        });

        // 3. Fetch the customer account to get the current balance.
        const account = await tx.customerAccount.findUniqueOrThrow({
            where: { companyId: createdOrder.companyId }
        });

        // 4. Calculate the new balance.
        const newBalance = account.balance + createdOrder.grandTotal;

        // 5. Update the account balance and create the transaction log.
        await tx.customerAccount.update({
            where: { id: account.id },
            data: {
                balance: newBalance, // Set the calculated value
                transactions: {
                    create: {
                        type: CustomerAccountTransactionType.SALE,
                        amount: createdOrder.grandTotal, // A sale increases the balance (what the customer owes)
                        closingBalance: newBalance, // Use the calculated value
                        referenceId: createdOrder.id,
                        notes: `Order #${createdOrder.id.substring(0, 8)}`,
                    }
                }
            }
        });

        return createdOrder;
    });

    return NextResponse.json(newOrder, { status: 201 });
  } catch (error) {
    console.error('Erreur lors de la création de la commande:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de créer la commande', details: errorMessage }),
      { status: 500 }
    );
  }
}