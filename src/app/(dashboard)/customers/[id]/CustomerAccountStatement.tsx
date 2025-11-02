// src/app/(dashboard)/customers/[id]/CustomerAccountStatement.tsx
"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CURRENCY_LABEL } from '@/lib/constants';
import { DollarSign, Download } from 'lucide-react';

// --- INTERFACES ---
interface AccountTransaction {
  id: string;
  type: 'SALE' | 'PAYMENT' | 'ADJUSTMENT';
  amount: number;
  closingBalance: number;
  createdAt: string;
  referenceId: string | null;
  notes: string | null;
}

interface AccountDetails {
  balance: number;
  transactions: AccountTransaction[];
}

interface CustomerAccountStatementProps {
  companyId: string;
}

// --- SUB-COMPONENTS ---
const TransactionRow = ({ tx }: { tx: AccountTransaction }) => {
  const isCredit = tx.amount < 0; // Payments are negative
  const amountColor = isCredit ? 'text-green-600' : 'text-red-600';
  const amountPrefix = isCredit ? '' : '+';

  return (
    <tr className="hover:bg-gray-50">
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
        {new Date(tx.createdAt).toLocaleString('fr-FR')}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-800">
        {tx.type}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
        {tx.referenceId ? `#${tx.referenceId.substring(0, 8)}` : 'N/A'}
      </td>
       <td className="px-6 py-4 text-sm text-gray-600 max-w-xs truncate">
        {tx.notes || 'N/A'}
      </td>
      <td className={`px-6 py-4 whitespace-nowrap text-sm text-right font-semibold ${amountColor}`}>
        {amountPrefix}{tx.amount.toFixed(2)} {CURRENCY_LABEL}
      </td>
      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-mono text-gray-700">
        {tx.closingBalance.toFixed(2)} {CURRENCY_LABEL}
      </td>
    </tr>
  );
};

export default function CustomerAccountStatement({ companyId }: CustomerAccountStatementProps) {
  const [account, setAccount] = useState<AccountDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAccountDetails = async () => {
      if (!companyId) return;
      setLoading(true);
      try {
        const response = await fetch(`/api/customers/${companyId}/account`);
        if (!response.ok) {
          throw new Error("Impossible de charger les données du compte client.");
        }
        const data = await response.json();
        setAccount(data);
      } catch (error) {
        toast.error((error as Error).message);
      } finally {
        setLoading(false);
      }
    };

    fetchAccountDetails();
  }, [companyId]);
  
  if (loading) {
    return <p className="text-center p-8">Chargement du relevé de compte...</p>;
  }
  
  if (!account) {
    return (
        <div className="text-center p-10 bg-gray-50 rounded-lg">
            <h3 className="text-lg font-semibold text-gray-800">Aucun Compte de Crédit Actif</h3>
            <p className="mt-2 text-sm text-gray-500">
                Ce client n&apos;a pas de compte de crédit. Les ventes doivent être payées au comptant.
            </p>
        </div>
    );
  }

  const balanceColor = account.balance > 0 ? 'text-red-600' : 'text-green-600';
  const balanceLabel = account.balance > 0 ? "Le client doit" : "Crédit du client";

  return (
    <div className="space-y-6">
      <div className="bg-white p-6 rounded-lg shadow-md">
        <div className="flex justify-between items-center">
            <div>
                <h3 className="text-sm font-medium text-gray-500">{balanceLabel}</h3>
                <p className={`mt-1 text-4xl font-bold ${balanceColor}`}>
                    {Math.abs(account.balance).toFixed(2)} {CURRENCY_LABEL}
                </p>
            </div>
            <div className="flex space-x-4">
                <button className="inline-flex items-center space-x-2 px-4 py-2 font-semibold text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50">
                    <Download className="h-5 w-5" />
                    <span>Exporter</span>
                </button>
                <button className="inline-flex items-center space-x-2 px-4 py-2 font-semibold text-white bg-green-600 rounded-md hover:bg-green-700">
                    <DollarSign className="h-5 w-5" />
                    <span>Enregistrer un Paiement</span>
                </button>
            </div>
        </div>
      </div>

      <div className="border rounded-lg overflow-hidden shadow-sm bg-white">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Type</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Référence</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Notes</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Solde</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {account.transactions.length > 0 ? (
              account.transactions.map(tx => <TransactionRow key={tx.id} tx={tx} />)
            ) : (
              <tr>
                <td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-500">
                  Aucune transaction pour ce compte.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}