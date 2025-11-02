// src/app/api/products/search/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Handles searching for products, now including both standard SKU'd products
 * and the new ProductGroups for batch-managed items.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = searchParams.get('query');

  if (!query || query.length < 2) {
    return NextResponse.json([]);
  }

  try {
    // Perform two searches in parallel for efficiency
    const [products, productGroups] = await Promise.all([
      // 1. Search for standard, SKU'd products (existing logic)
      prisma.product.findMany({
        where: {
          OR: [
            { name: { contains: query, mode: 'insensitive' } },
            { sku: { contains: query, mode: 'insensitive' } },
          ],
        },
        include: {
          variants: true, // This will include all scalar fields like 'stock' and 'price'
        },
        take: 10,
      }),

      // 2. Search for the new ProductGroups
      prisma.productGroup.findMany({
        where: {
          name: {
            contains: query,
            mode: 'insensitive',
          },
          archivedAt: null,
        },
        include: {
          // Include price brackets, as they are essential for the POS UI
          brackets: {
            orderBy: {
              minPrice: 'asc',
            },
          },
        },
        take: 10,
      }),
    ]);

    // 3. Format and combine the results into a unified structure
    const formattedProducts = products.map(p => ({
      type: 'PRODUCT' as const, // Identify the result type
      id: p.id,
      name: p.name,
      sku: p.sku,
      // The variants object will now contain price and stock directly
      variants: p.variants.map(v => ({
        id: v.id,
        unit: v.unit,
        price: v.price,
        stock: v.stock,
      })),
    }));

    const formattedProductGroups = productGroups.map(pg => ({
      type: 'PRODUCT_GROUP' as const, // Identify the result type
      id: pg.id,
      name: pg.name,
      category: pg.category,
      brackets: pg.brackets, // Pass the price brackets to the frontend
    }));

    // Combine both result types into a single array
    const combinedResults = [...formattedProducts, ...formattedProductGroups];

    return NextResponse.json(combinedResults);

  } catch (error) {
    console.error('Erreur lors de la recherche de produits/groupes:', error);
    return new NextResponse(
      JSON.stringify({ error: 'Erreur serveur lors de la recherche' }),
      { status: 500 }
    );
  }
}