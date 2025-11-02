import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { companyId, type, amount, referenceId, notes } = body;

    if (!companyId || !type || amount === undefined) {
      return new NextResponse(
        JSON.stringify({ error: 'Company ID, type, and amount are required' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const customerAccount = await prisma.customerAccount.findUnique({
      where: { companyId },
    });

    if (!customerAccount) {
      return new NextResponse(
        JSON.stringify({ error: 'Customer account not found' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const newBalance = customerAccount.balance + amount;

    const transaction = await prisma.$transaction(async (prisma) => {
      const newTransaction = await prisma.customerAccountTransaction.create({
        data: {
          accountId: customerAccount.id,
          type,
          amount,
          closingBalance: newBalance,
          referenceId,
          notes,
        },
      });

      await prisma.customerAccount.update({
        where: { id: customerAccount.id },
        data: {
          balance: newBalance,
        },
      });

      return newTransaction;
    });

    return NextResponse.json(transaction, { status: 201 });
  } catch (error) {
    console.error('Error creating customer account transaction:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return new NextResponse(
      JSON.stringify({ error: 'Failed to create customer account transaction', details: errorMessage }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get('companyId');

    if (!companyId) {
      return new NextResponse(
        JSON.stringify({ error: 'Company ID is required' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    const customerAccount = await prisma.customerAccount.findUnique({
      where: { companyId },
      include: {
        transactions: {
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!customerAccount) {
      return new NextResponse(
        JSON.stringify({ error: 'Customer account not found' }),
        {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        }
      );
    }

    return NextResponse.json(customerAccount);
  } catch (error) {
    console.error('Error fetching customer account:', error);
    const errorMessage = error instanceof Error ? error.message : 'Internal Server Error';
    return new NextResponse(
      JSON.stringify({ error: 'Failed to fetch customer account', details: errorMessage }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }
}
