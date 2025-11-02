// src/app/api/product-groups/[groupId]/archive/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role } from '@prisma/client';

const ARCHIVE_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

/**
 * Handles POST requests to archive (soft-delete) a product group.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await authorize(ARCHIVE_ALLOWED_ROLES, 'POST /api/product-groups/[groupId]/archive');
    const { groupId } = await context.params;

    const archivedGroup = await prisma.$transaction(async (tx) => {
      const groupToArchive = await tx.productGroup.findUniqueOrThrow({ where: { id: groupId } });

      const updatedGroup = await tx.productGroup.update({
        where: { id: groupId },
        data: { archivedAt: new Date() },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'ARCHIVE_PRODUCT_GROUP',
          resourceType: 'ProductGroup',
          resourceId: groupId,
          before: groupToArchive,
          after: updatedGroup,
        },
      });
      return updatedGroup;
    });

    return NextResponse.json(archivedGroup);
  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Error archiving product group:', error);
    return new NextResponse(JSON.stringify({ error: 'Failed to archive product group' }), { status: 500 });
  }
}