// seed.ts

import { PrismaClient, Role } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log(`Début du seeding ...`);

  // --- FOURNISSEUR PAR DÉFAUT ---
  const supplier = await prisma.supplier.upsert({
    where: { name: 'Fournisseur Alpha' },
    update: {},
    create: {
      name: 'Fournisseur Alpha',
      category: 'Textiles',
      contacts: {
        create: {
          firstName: 'Jean',
          lastName: 'Dupont',
          email: 'contact@alpha.com',
        },
      },
    },
  });

  // --- CLIENT PAR DÉFAUT ---
  let customer = await prisma.company.findFirst({
    where: { name: 'Client de Détail' },
  });

  if (!customer) {
    customer = await prisma.company.create({
      data: {
        name: 'Client de Détail',
        category: 'Particulier',
        contacts: {
          create: {
            firstName: 'Marie',
            lastName: 'Martin',
            email: 'marie.martin@example.com',
          },
        },
      },
    });
  }


  // --- UTILISATEUR PAR DÉFAUT ---
  const defaultUser = await prisma.user.upsert({
    where: { email: 'nabilmabpro@gmail.com' },
    update: {
      role: Role.SUPER_ADMIN,
    },
    create: {
      // L'ID est fourni par Supabase Auth lors de la première connexion de l'utilisateur réel.
      // Le script de seed peut utiliser un ID aléatoire, mais l'email est la clé unique qui pose problème.
      // Nous allons simplement nous assurer que si un utilisateur avec cet email existe, son rôle est mis à jour.
      // Si l'application crée l'utilisateur en premier, le seed ne fera que le mettre à jour.
      id: '894b18ed-82a2-44cc-805a-b25157c02056', // Gardons cet ID pour la cohérence du seed
      email: 'nabilmabpro@gmail.com',
      name: 'Nabil Mabrouk (Admin)',
      role: Role.SUPER_ADMIN,
    },
  });

  // --- GROUPE DE PRODUITS: T-Shirts ---
  const tshirtsGroup = await prisma.productGroup.upsert({
    where: { name: 'T-Shirts' },
    update: {},
    create: {
      name: 'T-Shirts',
      category: 'Hauts',
    },
  });

  // --- PRODUIT SKU'D (avec multiples variantes de vêtements) ---
  const sizes = ['S', 'M', 'L', 'XL'];
  const colors = [
    { name: 'Blanc', code: 'BLC' },
    { name: 'Noir', code: 'NOI' },
  ];

  const tshirtProduit = await prisma.product.upsert({
    where: { sku: 'TSH-BIO' },
    update: {},
    create: {
      name: 'T-Shirt Coton Bio',
      sku: 'TSH-BIO',
      family: 'T-Shirts',
      collection: 'Basiques',
      seasonTag: 'Collection Permanente',
      productGroupId: tshirtsGroup.id,
      variants: {
        create: sizes.flatMap((size, sizeIndex) =>
          colors.map((color, colorIndex) => {
            const variantIndex = sizeIndex * colors.length + colorIndex;
            return {
              unit: 'pièce',
              size: size,
              color: color.name,
              price: 299.99,
              costPrice: 120.00,
              sku: `TSH-BIO-${color.code}-${size}`,
              stock: Math.floor(Math.random() * 20) + 10, // Stock initial aléatoire
              barcode: (800000000000 + variantIndex).toString(),
            };
          })
        ),
      },
    },
  });

  // --- AUTRES GROUPES DE PRODUITS (pour la vente en vrac) ---
  const jeans = await prisma.productGroup.upsert({
    where: { name: 'Jeans' },
    update: {},
    create: {
      name: 'Jeans',
      category: 'Bas',
      brackets: {
        create: [
          { label: 'Standard', minPrice: 300, maxPrice: 600, suggestedPrice: 450 },
          { label: 'Designer', minPrice: 601, maxPrice: null, suggestedPrice: 900 },
        ],
      },
      batches: {
        create: [
          { brand: 'Levi\'s', quantity: 40, costPerUnit: 280, location: 'B2-05' },
          { brand: 'Diesel', quantity: 25, costPerUnit: 550, location: 'B2-06' },
        ],
      },
    },
  });

  const robes = await prisma.productGroup.upsert({
    where: { name: 'Robes' },
    update: {},
    create: {
      name: 'Robes',
      category: 'Robes',
      brackets: {
        create: [
          { label: 'Été', minPrice: 250, maxPrice: 500, suggestedPrice: 380 },
          { label: 'Soirée', minPrice: 501, maxPrice: 1200, suggestedPrice: 850 },
        ],
      },
    },
  });
  
  const chemises = await prisma.productGroup.upsert({
    where: { name: 'Chemises' },
    update: {},
    create: {
      name: 'Chemises',
      category: 'Hauts',
      brackets: {
        create: [
            { label: 'Classique', minPrice: 200, maxPrice: 400, suggestedPrice: 320 },
            { label: 'Lin', minPrice: 401, maxPrice: 700, suggestedPrice: 550 },
        ],
      },
      batches: {
          create: [
              { brand: 'Ralph Lauren', quantity: 15, costPerUnit: 300, location: 'C1-01' },
          ]
      }
    },
  });

  console.log('--- Données de test créées ---');
  console.log(`Fournisseur: ${supplier.name}`);
  console.log(`Client: ${customer.name}`);
  console.log(`Utilisateur mis à jour: ${defaultUser.email} (Rôle: ${defaultUser.role})`);
  console.log(`Groupe de Produits: ${tshirtsGroup.name}`);
  console.log(`Produit SKU'd créé: ${tshirtProduit.name} avec plusieurs variantes.`);
  console.log(`Groupe de Produits: ${jeans.name}`);
  console.log(`Groupe de Produits: ${robes.name}`);
  console.log(`Groupe de Produits: ${chemises.name}`);
  console.log(`Seeding terminé.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });