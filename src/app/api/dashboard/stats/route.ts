// src/app/api/dashboard/stats/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET() {
  try {
    // --- 1. Sales stats (unchanged) ---
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const salesStats = await prisma.invoice.aggregate({
      where: {
        issueDate: { gte: sevenDaysAgo },
        status: 'PAID',
      },
      _sum: { total: true },
      _count: { id: true },
    });

    // --- 2. Low stock products (CORRECTED) ---
    // The model is 'ProductVariant', and the field is 'stock'.
    const lowStockThreshold = 10;
    const lowStockVariants = await prisma.productVariant.findMany({
      where: { stock: { lt: lowStockThreshold } }, // Query the 'stock' field on the variant
      include: { product: true }, // Include the parent product details
      orderBy: { stock: 'asc' },
      take: 5,
    });

    // Reshape the data to match the structure the frontend page expects.
    const lowStockProducts = lowStockVariants.map(variant => ({
        quantity: variant.stock, // Map the 'stock' field to 'quantity'
        productVariant: {         // Recreate the nested 'productVariant' object
            product: {
                name: variant.product.name
            }
        }
    }));


    // --- 3. Top selling products (unchanged from your file) ---
    const topSellingProducts = await prisma.orderLine.groupBy({
      by: ['productVariantId'],
      _sum: { quantity: true },
      where: {
        productVariantId: {
          not: null,
        },
      },
      orderBy: { _sum: { quantity: 'desc' } },
      take: 5,
    });

    const topProductVariantIds = topSellingProducts.map(p => p.productVariantId as string);

    const topProductsDetails = await prisma.productVariant.findMany({
        where: {
            id: {
                in: topProductVariantIds,
            }
        },
        include: {
            product: true
        }
    });

    const topProductsWithNames = topSellingProducts.map(p => {
        const details = topProductsDetails.find(d => d.id === p.productVariantId);
        return {
            name: details?.product.name || 'Produit inconnu',
            totalSold: p._sum.quantity,
        }
    });

    // --- Combine and respond (unchanged) ---
    const response = {
      salesLast7Days: {
        revenue: salesStats._sum.total || 0,
        count: salesStats._count.id || 0,
      },
      lowStockProducts, // Use the correctly shaped data
      topSellingProducts: topProductsWithNames,
    };

    return NextResponse.json(response);

  } catch (error) {
    console.error('Erreur lors de la récupération des stats du dashboard:', error);
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de charger les statistiques' }),
      { status: 500 }
    );
  }
}