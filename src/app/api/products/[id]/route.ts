// app/api/products/[id]/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { Prisma } from '@prisma/client';

/**
 * Handles GET requests to fetch a single product by its ID.
 */
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    // ✅ CORRECTION: The prisma.product.findUnique call is restored here.
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        variants: { // Variants now contain the price directly.
          orderBy: [
            { size: 'asc' },
            { color: 'asc' }
          ]
        }
      }
    });

    if (!product) {
      return new NextResponse(JSON.stringify({ error: 'Produit non trouvé' }), { status: 404 });
    }

    return NextResponse.json(product);
  } catch (error) {
    console.error(`Erreur lors de la récupération du produit:`, error);
    return new NextResponse(JSON.stringify({ error: 'Impossible de récupérer le produit' }), { status: 500 });
  }
}

/**
 * Handles PUT requests to update a specific product's family-level details.
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { sku, name, description, family, collection, seasonTag } = body;

    if (!sku || !name) {
      return new NextResponse(JSON.stringify({ error: 'Le SKU et le nom sont requis.' }), { status: 400 });
    }

    const updatedProduct = await prisma.product.update({
      where: { id },
      data: { sku, name, description, family, collection, seasonTag },
    });

    return NextResponse.json(updatedProduct);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return new NextResponse(JSON.stringify({ error: 'Un autre produit avec ce SKU existe déjà.' }), { status: 409 });
    }
    const idFromContext = (await context.params)?.id || 'inconnu';
    console.error(`Erreur lors de la mise à jour du produit ${idFromContext}:`, error);
    return new NextResponse(JSON.stringify({ error: 'Impossible de mettre à jour le produit.' }), { status: 500 });
  }
}