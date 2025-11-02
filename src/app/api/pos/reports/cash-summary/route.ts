// src/app/api/pos/reports/cash-summary/route.ts

import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get('date') || new Date().toISOString().split('T')[0];

  try {
    const payments = await prisma.payment.findMany({
      where: {
        // --- ✅ CORRECTION APPLIED HERE ---
        // The filter now correctly uses the 'paymentDate' field, which exists on the model.
        paymentDate: {
          gte: new Date(`${date}T00:00:00.000Z`),
          lt: new Date(`${date}T23:59:59.999Z`),
        },
      },
    });

    const cashTotal = payments
      .filter((p) => p.method === 'CASH')
      .reduce((acc, p) => acc + p.amount, 0);

    const cardTotal = payments
      .filter((p) => p.method === 'CARD')
      .reduce((acc, p) => acc + p.amount, 0);

    return NextResponse.json({ cashTotal, cardTotal });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'An error occurred while fetching cash summary.' }, { status: 500 });
  }
}