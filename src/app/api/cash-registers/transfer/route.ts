// src/app/api/cash-registers/transfer/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { CashMovementType, CashRegisterSessionStatus, Role } from '@prisma/client';
import { authorize } from '@/lib/authorize';

// Définir les rôles autorisés à effectuer des transferts inter-caisses.
const ALLOWED_ROLES: Role[] = [Role.MANAGER, Role.ADMIN, Role.SUPER_ADMIN];

interface TransferPayload {
  amount: number;
  reason: string;
  sourceSessionId: string;
  destinationRegisterId: string;
}

/**
 * Gère la requête POST pour transférer des fonds d'une session de caisse active
 * vers une autre caisse (qui doit également avoir une session active).
 */
export async function POST(request: Request) {
  try {
    // 1. Autoriser l'utilisateur qui effectue la requête.
    const user = await authorize(ALLOWED_ROLES, 'POST /api/cash-registers/transfer');

    // 2. Analyser et valider le corps de la requête.
    const body = (await request.json()) as TransferPayload;
    const { amount, reason, sourceSessionId, destinationRegisterId } = body;

    if (!amount || amount <= 0 || !reason || !sourceSessionId || !destinationRegisterId) {
      return new NextResponse(JSON.stringify({ error: 'Données de transfert invalides ou incomplètes.' }), { status: 400 });
    }

    // 3. Effectuer le transfert dans une transaction de base de données pour garantir l'atomicité.
    const result = await prisma.$transaction(async (tx) => {
      // Trouver la session source pour s'assurer qu'elle est active.
      const sourceSession = await tx.cashRegisterSession.findUnique({
        where: { id: sourceSessionId },
        include: { cashRegister: { select: { name: true } } } // Inclure le nom pour le log/la raison
      });
      if (!sourceSession || sourceSession.status !== CashRegisterSessionStatus.OPEN) {
        throw new Error('La session de caisse source est invalide ou déjà fermée.');
      }

      // Trouver une session active pour la caisse de destination.
      const destinationSession = await tx.cashRegisterSession.findFirst({
        where: {
          cashRegisterId: destinationRegisterId,
          status: CashRegisterSessionStatus.OPEN,
        },
        include: { cashRegister: { select: { name: true } } } // Inclure le nom pour le log/la raison
      });
      if (!destinationSession) {
        throw new Error("La caisse de destination n'a pas de session active. Impossible de recevoir les fonds.");
      }

      if (sourceSession.cashRegisterId === destinationSession.cashRegisterId) {
        throw new Error('Impossible de transférer des fonds vers la même caisse.');
      }
      
      // Créer le mouvement sortant (retrait) de la session source.
      const withdrawalMovement = await tx.cashMovement.create({
        data: {
          sessionId: sourceSessionId,
          userId: user.id, // Utiliser l'ID de l'utilisateur autorisé
          amount: -amount, // Montant négatif pour un mouvement sortant
          type: CashMovementType.TRANSFER_OUT,
          reason: `${reason} (vers ${destinationSession.cashRegister.name})`,
        },
      });

      // Créer le mouvement entrant (dépôt) dans la session de destination.
      const depositMovement = await tx.cashMovement.create({
        data: {
          sessionId: destinationSession.id,
          userId: user.id,
          amount: amount, // Montant positif pour un mouvement entrant
          type: CashMovementType.TRANSFER_IN,
          reason: `${reason} (de ${sourceSession.cashRegister.name})`,
        },
      });

      return { withdrawalMovement, depositMovement };
    });

    return NextResponse.json({ success: true, ...result }, { status: 200 });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    
    console.error("Erreur lors du transfert de fonds entre caisses:", error);
    const errorMessage = error instanceof Error ? error.message : "Impossible de traiter la requête.";
    
    // Renvoyer un statut 409 (Conflit) pour les échecs de logique métier spécifiques.
    if (errorMessage.includes("session") || errorMessage.includes("caisse")) {
        return new NextResponse(JSON.stringify({ error: errorMessage }), { status: 409 });
    }

    return new NextResponse(
      JSON.stringify({ error: "Une erreur interne est survenue lors du transfert." }),
      { status: 500 }
    );
  }
}