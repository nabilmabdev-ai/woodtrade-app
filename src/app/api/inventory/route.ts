// src/app/api/inventory/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

/**
 * Gère la requête GET pour récupérer l'état actuel de tout l'inventaire.
 * --- CORRECTED LOGIC ---
 * This now fetches from ProductVariant and reshapes the data to match the
 * expected frontend structure, effectively acting as an adapter.
 */
export async function GET() {
  try {
    // Query the ProductVariant model, which holds the 'stock' information.
    const productVariants = await prisma.productVariant.findMany({
      include: {
        product: {
          select: {
            name: true,
            sku: true,
          },
        },
      },
      orderBy: {
        product: {
          name: 'asc',
        },
      },
    });

    // Reshape the data to match the 'InventoryItem' interface expected by the frontend page.
    const inventoryState = productVariants.map(variant => ({
      id: variant.id, // Use the variant ID as the unique key for the list
      quantity: variant.stock, // Map the 'stock' field to 'quantity'
      location: null, // These fields no longer exist in this model, so we return null
      lotNumber: null,
      productVariant: { // Reconstruct the nested object
        id: variant.id,
        unit: variant.unit,
        product: {
          name: variant.product.name,
          sku: variant.product.sku,
        },
      },
    }));


    return NextResponse.json(inventoryState);

  } catch (error) {
    console.error("Erreur lors de la récupération de l'inventaire:", error);
    return new NextResponse(
      JSON.stringify({ error: "Impossible de récupérer les données d'inventaire" }),
      { status: 500 }
    );
  }
}