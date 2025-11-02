// src/app/api/product-groups/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
// --- ✅ FIX 1: Import Prisma ---
import { Role, Prisma } from '@prisma/client';

const CREATE_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

/**
 * Handles GET requests to fetch product groups.
 * IMPROVEMENT: Now supports pagination, search, and conditional inclusion of related data.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);

  const limit = parseInt(searchParams.get('perPage') || '10', 10);
  const page = parseInt(searchParams.get('page') || '1', 10);
  const offset = (page - 1) * limit;
  const query = searchParams.get('q');
  const includeBatches = searchParams.get('includeBatches') === 'true';

  try {
    const whereClause: Prisma.ProductGroupWhereInput = {};

    if (query) {
      whereClause.OR = [
        { name: { contains: query, mode: 'insensitive' } },
        { category: { contains: query, mode: 'insensitive' } },
      ];
    }

    const [productGroups, total] = await prisma.$transaction([
      prisma.productGroup.findMany({
        where: whereClause,
        include: {
          brackets: { orderBy: { minPrice: 'asc' } },
          ...(includeBatches && {
            batches: {
              where: { quantity: { gt: 0 } },
              select: { brand: true },
            },
          }),
        },
        orderBy: { name: 'asc' },
        take: limit,
        skip: offset,
      }),
      prisma.productGroup.count({ where: whereClause }),
    ]);

    return NextResponse.json({
      data: productGroups,
      meta: {
        page,
        perPage: limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });

  } catch (error) {
    console.error('Erreur lors de la récupération des groupes de produits:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(
      JSON.stringify({ error: 'Impossible de récupérer les groupes de produits', details: errorMessage }),
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await authorize(CREATE_ALLOWED_ROLES, 'POST /api/product-groups');
    const body = await request.json();
    const { name, category } = body as { name: string; category?: string; };

    if (!name) {
      return new NextResponse(JSON.stringify({ error: 'Le nom du groupe de produits est requis' }), { status: 400 });
    }

    const newProductGroup = await prisma.$transaction(async (tx) => {
        const createdGroup = await tx.productGroup.create({ data: { name, category } });
        await tx.auditLog.create({
            data: {
                userId: user.id,
                action: 'CREATE_PRODUCT_GROUP',
                resourceType: 'ProductGroup',
                resourceId: createdGroup.id,
                // --- ✅ FIX 2: Use Prisma.JsonNull ---
                before: Prisma.JsonNull,
                after: createdGroup,
            }
        });
        return createdGroup;
    });

    return NextResponse.json(newProductGroup, { status: 201 });
  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        return new NextResponse(JSON.stringify({ error: 'Un groupe de produits avec ce nom existe déjà' }), { status: 409 });
    }
    console.error('Erreur lors de la création du groupe de produits:', error);
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: 'Impossible de créer le groupe de produits', details: errorMessage }), { status: 500 });
  }
}