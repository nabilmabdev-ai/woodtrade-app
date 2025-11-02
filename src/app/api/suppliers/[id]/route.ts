// src/app/api/suppliers/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const supplier = await prisma.supplier.findUnique({
      where: {
        id: id,
      },
      include: {
        contacts: {
          orderBy: {
            lastName: 'asc',
          },
        },
      },
    });

    if (!supplier) {
      return new NextResponse(
        JSON.stringify({ error: 'Fournisseur non trouvé' }),
        { status: 404 }
      );
    }

    return NextResponse.json(supplier);
  } catch (error) {
    const idFromContext = context.params ? (await context.params).id : 'inconnu';
    console.error(`Erreur lors de la récupération du fournisseur ${idFromContext}:`, error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de récupérer le fournisseur', details: errorMessage }),
      { status: 500 }
    );
  }
}

/**
 * Handles PUT requests to update a specific supplier.
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { name, vat, category } = body;

    // Validate that the required 'name' field is present
    if (!name) {
      return new NextResponse(
        JSON.stringify({ error: 'Le nom du fournisseur est requis.' }),
        { status: 400 }
      );
    }

    // Update the supplier in the database
    const updatedSupplier = await prisma.supplier.update({
      where: { id: id },
      data: {
        name,
        vat,
        category,
      },
    });

    return NextResponse.json(updatedSupplier);

  } catch (error) {
    // Handle specific Prisma error for when the record to update is not found
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
      return new NextResponse(
        JSON.stringify({ error: 'Fournisseur non trouvé.' }),
        { status: 404 }
      );
    }
    
    const idFromContext = context.params ? (await context.params).id : 'inconnu';
    console.error(`Erreur lors de la mise à jour du fournisseur ${idFromContext}:`, error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de mettre à jour le fournisseur.', details: errorMessage }),
      { status: 500 }
    );
  }
}