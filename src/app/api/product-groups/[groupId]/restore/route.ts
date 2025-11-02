// src/app/api/product-groups/[groupId]/restore/route.ts
import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { Role } from '@prisma/client';

const RESTORE_ALLOWED_ROLES: Role[] = [Role.SUPER_ADMIN, Role.ADMIN, Role.MANAGER];

/**
 * Handles POST requests to restore an archived product group.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string }> }
) {
  try {
    const user = await authorize(RESTORE_ALLOWED_ROLES, 'POST /api/product-groups/[groupId]/restore');
    const { groupId } = await context.params;

    const restoredGroup = await prisma.$transaction(async (tx) => {
        const groupToRestore = await tx.productGroup.findUniqueOrThrow({ where: { id: groupId } });

        const updatedGroup = await tx.productGroup.update({
            where: { id: groupId },
            data: { archivedAt: null }, // Set to null to un-archive
        });

        await tx.auditLog.create({
            data: {
                userId: user.id,
                action: 'RESTORE_PRODUCT_GROUP',
                resourceType: 'ProductGroup',
                resourceId: groupId,
                before: groupToRestore,
                after: updatedGroup,
            },
        });
        return updatedGroup;
    });
    
    return NextResponse.json(restoredGroup);
  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Error restoring product group:', error);
    return new NextResponse(JSON.stringify({ error: 'Failed to restore product group' }), { status: 500 });
  }
}