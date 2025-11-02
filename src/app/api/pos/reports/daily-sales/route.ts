// src/app/api/pos/reports/daily-sales/route.ts

import { NextResponse } from 'next/server';
import { PrismaClient, InvoiceStatus } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0];

  try {
    // --- ✅ CORRECTED LOGIC ---
    // Instead of fetching all records, we perform an aggregation directly in the database.
    const salesAggregation = await prisma.invoice.aggregate({
      // 1. Filter by the issue date to get all invoices for the specified day.
      where: {
        issueDate: {
          gte: new Date(`${date}T00:00:00.000Z`),
          lt: new Date(`${date}T23:59:59.999Z`),
        },
        // 2. Exclude voided or draft invoices from sales totals.
        status: {
          notIn: [InvoiceStatus.VOID, InvoiceStatus.DRAFT]
        }
      },
      // 3. Sum the 'total' field of all matching invoices.
      _sum: {
        total: true,
      },
    });

    // 4. The result is the sum, or 0 if no sales were found.
    const totalSales = salesAggregation._sum.total || 0;

    return NextResponse.json({ totalSales });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'An error occurred while fetching daily sales.' }, { status: 500 });
  }
}