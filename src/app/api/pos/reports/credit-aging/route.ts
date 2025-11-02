// src/app/api/pos/reports/credit-aging/route.ts

import { NextResponse } from 'next/server';
import { PrismaClient, InvoiceStatus } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET() {
  try {
    const invoices = await prisma.invoice.findMany({
      where: {
        dueDate: {
          lt: new Date(),
        },
        // --- ✅ CORRECTION 1: Use the correct Enum value for status ---
        status: InvoiceStatus.UNPAID,
      },
      include: {
        // --- ✅ CORRECTION 2: Use the correct relational path ---
        order: {
          include: {
            company: true, // This is the 'customer'
          }
        }
      },
    });

    const aging = {
      '0-30': 0,
      '31-60': 0,
      '61-90': 0,
      '90+': 0,
    };

    invoices.forEach((invoice) => {
      const dueDate = new Date(invoice.dueDate);
      const today = new Date();
      const diff = Math.ceil((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));

      if (diff <= 30) {
        aging['0-30'] += invoice.total;
      } else if (diff <= 60) {
        aging['31-60'] += invoice.total;
      } else if (diff <= 90) {
        aging['61-90'] += invoice.total;
      } else {
        aging['90+'] += invoice.total;
      }
    });

    return NextResponse.json(aging);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'An error occurred while fetching credit aging.' }, { status: 500 });
  }
}