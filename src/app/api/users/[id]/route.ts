// src/app/api/users/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { Role } from '@prisma/client';

/**
 * Gère la requête GET pour récupérer un utilisateur par son ID.
 * Si l'utilisateur n'existe pas dans la base de données locale mais qu'une session
 * Supabase valide existe pour cet ID, il synchronise (crée ou met à jour) l'utilisateur.
 */
export async function GET(request: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;

    // Étape 1 : Essayer de trouver l'utilisateur par son ID (le cas normal après la première connexion)
    const userById = await prisma.user.findUnique({ where: { id } });
    if (userById) {
      return NextResponse.json(userById);
    }

    // Si l'utilisateur n'est pas trouvé par ID, cela signifie que c'est probablement sa toute première connexion.
    // Nous devons le créer/synchroniser dans notre base de données.
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          async get(name: string) { return (await cookies()).get(name)?.value },
          async set(name: string, value: string, options: CookieOptions) { try { (await cookies()).set({ name, value, ...options }) } catch {} },
          async remove(name: string, options: CookieOptions) { try { (await cookies()).set({ name, value: '', ...options }) } catch {} },
        },
      }
    );
    
    const { data: { session } } = await supabase.auth.getSession();

    // Vérification de sécurité : l'utilisateur authentifié ne peut synchroniser que son propre profil.
    if (!session?.user || session.user.id !== id) {
      return new NextResponse(JSON.stringify({ error: 'Session non valide ou ne correspondant pas à l\'ID demandé.' }), { status: 403 });
    }

    // Étape 2 : Utiliser upsert. C'est la correction clé.
    // Il va essayer de trouver un utilisateur par email.
    // - S'il le trouve (cas du seed), il mettra à jour son ID pour correspondre à celui de Supabase.
    // - S'il ne le trouve pas, il le créera.
    const userPayload = {
      id: session.user.id,
      email: session.user.email!,
      name: session.user.user_metadata?.full_name ?? session.user.user_metadata?.name ?? null,
      role: Role.SUPER_ADMIN, // Attribuer un rôle élevé par défaut pour le premier utilisateur
    };

    const user = await prisma.user.upsert({
      where: { email: userPayload.email },
      update: { id: userPayload.id, name: userPayload.name }, // Si l'email existe (seed), on met à jour l'ID avec celui de Supabase
      create: userPayload, // Sinon, on crée l'utilisateur complet
    });

    return NextResponse.json(user);

  } catch (err) {
    console.error('[API/users/[id]] GET error:', err);
    const errorMessage = err instanceof Error ? err.message : "Erreur interne.";
    return new NextResponse(JSON.stringify({ error: "Impossible de récupérer ou synchroniser l'utilisateur.", details: errorMessage }), { status: 500 });
  }
}

/**
 * Gère la requête PUT pour mettre à jour le rôle d'un utilisateur.
 */
export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { role } = body as { role: Role };

    if (!role || !Object.values(Role).includes(role)) {
      return NextResponse.json({ error: `Le rôle '${role}' n'est pas valide ou est manquant.` }, { status: 400 });
    }

    const updatedUser = await prisma.user.update({
      where: { id },
      data: { role },
    });

    return NextResponse.json(updatedUser);
  } catch (error: unknown) {
    console.error("❌ Erreur lors de la mise à jour de l'utilisateur :", error);
    if (typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === 'P2025') {
      return NextResponse.json({ error: "Utilisateur non trouvé pour la mise à jour." }, { status: 404 });
    }
    const errorMessage = error instanceof Error ? error.message : "Erreur interne.";
    return NextResponse.json({ error: "Impossible de mettre à jour l'utilisateur.", details: errorMessage }, { status: 500 });
  }
}