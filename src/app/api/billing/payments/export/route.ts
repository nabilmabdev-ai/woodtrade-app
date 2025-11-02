// src/app/api/billing/payments/export/route.ts

import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { authorize } from '@/lib/authorize';
import { backendPermissionsMap } from '@/lib/permissions-map';

const GET_ALLOWED_ROLES = backendPermissionsMap['/billing/payments']['GET']; // Reuse permissions from the list view

// Helper function to correctly escape fields for CSV format.
const escapeCsvField = (field: string | number | null | undefined): string => {
    if (field === null || field === undefined) {
        return '';
    }
    const stringField = String(field);
    // If the field contains a comma, quote, or newline, it must be enclosed in double quotes.
    if (/[",\n\r]/.test(stringField)) {
        // Any double quote inside the field must be escaped by another double quote.
        return `"${stringField.replace(/"/g, '""')}"`;
    }
    return stringField;
};

/**
 * Gère la requête GET pour exporter les paiements clients en format CSV.
 */
export async function GET() {
  try {
    await authorize(GET_ALLOWED_ROLES, 'GET /api/billing/payments/export');

    const payments = await prisma.payment.findMany({
      include: {
        company: { select: { name: true } },
        allocations: true,
      },
      orderBy: {
        paymentDate: 'desc',
      },
    });

    // Define CSV headers
    const headers = [
      'ID Paiement',
      'Client',
      'Date Paiement',
      'Méthode',
      'Statut',
      'Montant Total',
      'Montant Alloué',
      'Montant Disponible',
    ];
    const csvRows = [headers.join(',')];

    // Process each payment into a CSV row
    for (const payment of payments) {
      const allocatedAmount = payment.allocations.reduce((sum, alloc) => sum + alloc.amountAllocated, 0);
      const remainingAmount = payment.amount - allocatedAmount;

      const row = [
        payment.id,
        payment.company.name,
        new Date(payment.paymentDate).toLocaleDateString('fr-FR'),
        payment.method,
        payment.status,
        payment.amount.toFixed(2),
        allocatedAmount.toFixed(2),
        remainingAmount.toFixed(2),
      ].map(escapeCsvField);

      csvRows.push(row.join(','));
    }

    const csvContent = csvRows.join('\n');

    // Return the CSV content as a downloadable file
    return new NextResponse(csvContent, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="export_paiements_clients_${new Date().toISOString().split('T')[0]}.csv"`,
      },
    });

  } catch (error) {
    if (error instanceof Error && (error.message === 'UNAUTHORIZED' || error.message === 'FORBIDDEN')) {
      return new NextResponse(error.message, { status: error.message === 'UNAUTHORIZED' ? 401 : 403 });
    }
    console.error('Erreur lors de l\'export CSV des paiements clients:', error);
    return new NextResponse(JSON.stringify({ error: 'Impossible de générer le fichier CSV' }), { status: 500 });
  }
}