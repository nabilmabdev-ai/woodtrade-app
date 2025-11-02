// src/app/api/pos/reports/top-products/route.ts

import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '5', 10);

  try {
    // --- ✅ CORRECTED LOGIC ---
    // The model for items in an order is 'orderLine', not 'saleItem'.
    const topVariants = await prisma.orderLine.groupBy({
      by: ['productVariantId'],
      _sum: {
        quantity: true,
      },
      // It's good practice to filter out any potential nulls
      where: {
        productVariantId: {
          not: null,
        }
      },
      orderBy: {
        _sum: {
          quantity: 'desc',
        },
      },
      take: limit,
    });

    // Ensure we only have valid string IDs before the next query
    const productVariantIds = topVariants.map((p) => p.productVariantId).filter((id): id is string => id !== null);

    const variants = await prisma.productVariant.findMany({
      where: {
        id: {
          in: productVariantIds,
        },
      },
      include: {
        product: true // Include the parent product to get its name
      }
    });

    // Create a map for easy lookup of product details
    const variantMap = variants.reduce((acc, variant) => {
      acc[variant.id] = variant;
      return acc;
    }, {} as Record<string, (typeof variants)[0]>);

    // Combine the aggregated data (the sum) with the product details (the name)
    const result = topVariants.map((p) => {
      const variant = p.productVariantId ? variantMap[p.productVariantId] : null;
      return {
        product: variant ? variant.product : { name: 'Unknown Product' }, // Safely access product name
        _sum: p._sum, // Contains { quantity: number | null }
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'An error occurred while fetching top products.' }, { status: 500 });
  }
}