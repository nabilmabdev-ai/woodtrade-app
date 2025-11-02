// src/app/api/pos/sale/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role, OrderStatus, InvoiceStatus, PaymentStatus, InventoryMovementType, CustomerAccountTransactionType } from '@prisma/client';

// Define the roles authorized to perform a sale at the POS.
const ALLOWED_ROLES: Role[] = [Role.CASHIER, Role.ADMIN, Role.SUPER_ADMIN, Role.MANAGER];

// --- Type Definitions for the incoming sale payload ---

interface CartItemPayload {
  variantId?: string;       // For standard SKU-based products
  productGroupId?: string;  // For batch-managed products
  brand?: string;
  priceBracketId?: string;
  overrideReason?: string;
  productName: string;      // Used for error messages
  quantity: number;
  unitPrice: number;
  discount: number;
}

interface PaymentPayload {
  method: 'CASH' | 'CARD' | 'TRANSFER';
  amount: number;
}

interface SalePayload {
  cart: CartItemPayload[];
  companyId: string;
  contactId: string;
  payments: PaymentPayload[]; // Will be empty for credit sales
  isCreditSale: boolean;      // Flag to determine sale type
  cashRegisterSessionId: string;
}

/**
 * Handles the POST request to create a new Point of Sale transaction.
 */
export async function POST(request: Request) {
  try {
    const user = await authorize(ALLOWED_ROLES, 'POST /api/pos/sale');
    const body: SalePayload = await request.json();

    const { cart, companyId, contactId, payments, cashRegisterSessionId, isCreditSale } = body;

    if (!companyId || !contactId || !cart || cart.length === 0 || !payments || !cashRegisterSessionId) {
      return new NextResponse(JSON.stringify({ error: 'Données de vente incomplètes.' }), { status: 400 });
    }

    const newOrder = await prisma.$transaction(async (tx) => {
      const subtotal = cart.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0);
      const totalDiscount = cart.reduce((acc, item) => acc + item.discount, 0);
      const grandTotal = subtotal - totalDiscount;

      if (isCreditSale) {
        if (payments.length > 0) {
          throw new Error('Une vente à crédit ne peut pas avoir de paiements immédiats.');
        }
      } else {
        const totalPaid = payments.reduce((acc, p) => acc + p.amount, 0);
        if (Math.abs(grandTotal - totalPaid) > 0.01) {
          throw new Error('Le total payé ne correspond pas au total de la commande.');
        }
      }

      const order = await tx.customerOrder.create({
        data: {
          companyId,
          contactId,
          userId: user.id,
          subtotal,
          discount: totalDiscount,
          grandTotal,
          status: OrderStatus.DELIVERED,
        },
      });

      const invoice = await tx.invoice.create({
        data: {
          orderId: order.id,
          status: isCreditSale ? InvoiceStatus.UNPAID : InvoiceStatus.PAID,
          subtotal,
          total: grandTotal,
          dueDate: new Date(),
        },
      });
      
      if (isCreditSale) {
        const account = await tx.customerAccount.upsert({
          where: { companyId },
          update: { balance: { increment: grandTotal } },
          create: { companyId, balance: grandTotal },
        });

        await tx.customerAccountTransaction.create({
          data: {
            accountId: account.id,
            type: CustomerAccountTransactionType.SALE,
            amount: grandTotal,
            closingBalance: account.balance + grandTotal,
            referenceId: invoice.id,
            notes: `Vente POS - Commande #${order.id.substring(0, 8)}`,
          },
        });
      } else {
        for (const paymentData of payments) {
          const payment = await tx.payment.create({
            data: {
              companyId,
              invoiceId: invoice.id,
              amount: paymentData.amount,
              method: paymentData.method,
              status: PaymentStatus.FULLY_ALLOCATED,
              paymentDate: new Date(),
              cashRegisterSessionId: paymentData.method === 'CASH' ? cashRegisterSessionId : null,
            },
          });
          await tx.paymentAllocation.create({
              data: { paymentId: payment.id, invoiceId: invoice.id, amountAllocated: paymentData.amount }
          });
        }
      }

      for (const line of cart) {
        const orderLine = await tx.orderLine.create({
          data: {
            orderId: order.id,
            productVariantId: line.variantId,
            productGroupId: line.productGroupId,
            quantity: line.quantity,
            unitPrice: line.unitPrice,
            discount: line.discount,
            totalPrice: line.quantity * line.unitPrice - line.discount,
            brand: line.brand,
            priceBracketId: line.priceBracketId,
          },
        });

        if (line.productGroupId) {
          let quantityToFulfill = line.quantity;
          const candidateBatches = await tx.stockBatch.findMany({
            where: {
              productGroupId: line.productGroupId,
              brand: line.brand,
              quantity: { gt: 0 },
            },
            orderBy: { purchaseDate: 'asc' },
          });

          for (const batch of candidateBatches) {
            if (quantityToFulfill <= 0) break;

            const quantityToConsume = Math.min(batch.quantity, quantityToFulfill);
            const updateResult = await tx.stockBatch.updateMany({
              where: { id: batch.id, quantity: batch.quantity },
              data: { quantity: { decrement: quantityToConsume } },
            });

            if (updateResult.count === 0) {
              throw new Error(`Conflit de concurrence sur le lot ${batch.id}. La vente a été annulée. Veuillez réessayer.`);
            }

            await tx.saleLineBatch.create({
              data: {
                orderLineId: orderLine.id,
                stockBatchId: batch.id,
                quantityConsumed: quantityToConsume,
              },
            });
            quantityToFulfill -= quantityToConsume;
          }

          if (quantityToFulfill > 0) {
            throw new Error(`Stock insuffisant pour le produit de groupe : ${line.productName}. Manquant : ${quantityToFulfill}.`);
          }
        } else if (line.variantId) {
          // --- ✅ CORRECTED LOGIC FOR STANDARD SKU-BASED PRODUCT ---
          // 1. Find the variant to check its current stock.
          const variant = await tx.productVariant.findUniqueOrThrow({
            where: { id: line.variantId },
          });

          // 2. Check for sufficient stock.
          if (variant.stock < line.quantity) {
            throw new Error(`Stock insuffisant pour le produit : ${line.productName}. Stock: ${variant.stock}, Demandé: ${line.quantity}.`);
          }

          // 3. Update the stock on the variant itself.
          await tx.productVariant.update({
            where: { id: line.variantId },
            data: { stock: { decrement: line.quantity } },
          });

          // 4. Create the movement record for traceability.
          await tx.inventoryMovement.create({
            data: {
              productVariantId: line.variantId, // Link directly to the variant
              quantity: -line.quantity,
              type: InventoryMovementType.SALE,
              reason: `Vente POS - Commande #${order.id.substring(0, 8)}`,
              userId: user.id,
            },
          });
        }
      }
      return order;
    }, {
        maxWait: 10000,
        timeout: 20000,
    });

    return NextResponse.json({ success: true, order: newOrder }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error("Erreur lors de la finalisation de la vente POS:", error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    
    if (errorMessage.includes('Stock insuffisant') || errorMessage.includes('Conflit de concurrence')) {
        return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 409 });
    }

    return new NextResponse(JSON.stringify({ error: 'Impossible de finaliser la vente', details: errorMessage }), { status: 500 });
  }
}