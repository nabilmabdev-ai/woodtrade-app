// src/app/api/pos/reports/customer-balance-aging/route.ts

import { NextResponse } from 'next/server';
// --- ✅ CORRECTION 1: Import Company and InvoiceStatus, remove Customer ---
import { PrismaClient, Company, Invoice, InvoiceStatus } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET() {
  try {
    const invoices = await prisma.invoice.findMany({
      where: {
        dueDate: {
          lt: new Date(),
        },
        status: InvoiceStatus.UNPAID, // Use the correct Enum for type safety
      },
      include: {
        // --- ✅ CORRECTION 2: Use the correct relational path ---
        order: {
          include: {
            company: true, // This is the 'customer' object
          },
        },
      },
      orderBy: {
        dueDate: 'asc',
      },
    });

    // --- ✅ CORRECTION 3: Update the reduce logic to use the correct types and paths ---
    const customerBalances = invoices.reduce((acc, invoice) => {
      // Ensure the necessary relations were loaded
      if (!invoice.order || !invoice.order.company) {
        return acc;
      }
      
      const companyId = invoice.order.companyId;

      if (!acc[companyId]) {
        acc[companyId] = {
          customer: invoice.order.company, // Use the correct object
          balance: 0,
          invoices: [],
        };
      }
      acc[companyId].balance += invoice.total;
      acc[companyId].invoices.push(invoice);
      return acc;
    }, {} as Record<string, { customer: Company; balance: number; invoices: Invoice[] }>); // Use the correct 'Company' type here

    return NextResponse.json(Object.values(customerBalances));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'An error occurred while fetching customer balance aging.' }, { status: 500 });
  }
}