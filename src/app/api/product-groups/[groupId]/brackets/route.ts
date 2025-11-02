// src/app/api/product-groups/[groupId]/brackets/route.ts

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
// --- ✅ FIX 1: Import Prisma ---
import { Role, Prisma } from '@prisma/client';

const CREATE_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

/**
 * Handles POST requests to create a new price bracket for a specific product group.
 * IMPROVEMENT: Now includes server-side validation to prevent overlapping price ranges.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ groupId: string }> }
) {
  const { groupId } = await context.params;
  try {
    const user = await authorize(CREATE_ALLOWED_ROLES, `POST /api/product-groups/${groupId}/brackets`);

    const body = await request.json();
    const { label, minPrice, maxPrice, suggestedPrice } = body as {
      label?: string; minPrice?: number; maxPrice?: number | null; suggestedPrice: number;
    };

    // --- Basic Validation (unchanged) ---
    if (suggestedPrice === undefined) {
      return new NextResponse(JSON.stringify({ error: 'Le prix suggéré est requis.' }), { status: 400 });
    }
    if (minPrice !== undefined && maxPrice !== undefined && maxPrice !== null && minPrice > maxPrice) {
      return new NextResponse(JSON.stringify({ error: 'Le prix minimum ne peut pas être supérieur au prix maximum.' }), { status: 400 });
    }

    // --- NEW: OVERLAP VALIDATION LOGIC ---
    const existingBrackets = await prisma.priceBracket.findMany({
      where: { productGroupId: groupId },
    });

    for (const existing of existingBrackets) {
      const newMin = minPrice ?? -Infinity;
      const newMax = maxPrice ?? Infinity;
      const existingMin = existing.minPrice ?? -Infinity;
      const existingMax = existing.maxPrice ?? Infinity;

      // The core overlap condition: (StartA <= EndB) and (EndA >= StartB)
      if (newMin <= existingMax && newMax >= existingMin) {
        return new NextResponse(
          JSON.stringify({
            error: `La nouvelle tranche de prix (${newMin}-${newMax}) chevauche une tranche existante (${existingMin}-${existingMax}).`,
          }),
          { status: 409 } // 409 Conflict is the appropriate HTTP status code.
        );
      }
    }
    // --- END OF NEW LOGIC ---

    const newBracket = await prisma.$transaction(async (tx) => {
        const createdBracket = await tx.priceBracket.create({
            data: { productGroupId: groupId, label, minPrice, maxPrice, suggestedPrice },
        });
        await tx.auditLog.create({
            data: {
                userId: user.id,
                action: 'CREATE_PRICE_BRACKET',
                resourceType: 'PriceBracket',
                resourceId: createdBracket.id,
                // --- ✅ FIX 2: Use Prisma.JsonNull ---
                before: Prisma.JsonNull,
                after: createdBracket,
            }
        });
        return createdBracket;
    });

    return NextResponse.json(newBracket, { status: 201 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error(`Erreur lors de la création de la tranche de prix pour le groupe ${groupId}:`, error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: 'Impossible de créer la tranche de prix.', details: errorMessage }), { status: 500 });
  }
}