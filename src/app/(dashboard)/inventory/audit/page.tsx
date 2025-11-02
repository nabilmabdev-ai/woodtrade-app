// src/app/(dashboard)/inventory/audit/page.tsx
"use client";

import { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import SearchableDropdown, { DropdownItem } from '@/components/SearchableDropdown';
import { useAuth } from '@/hooks/use-auth';
import * as permissions from '@/lib/permissions';
import { Role } from '@prisma/client';

// --- INTERFACES ---
interface ProductWithVariants {
    id: string;
    name: string;
    variants: Array<{ id: string; unit: string; }>;
}
interface Movement {
    id: string;
    quantity: number;
    type: string;
    reason: string;
    createdAt: string;
    user: { name: string | null; email: string };
}
interface AuditResult {
    currentQuantity: number;
    calculatedQuantity: number;
    difference: number;
    movements: Movement[];
}

export default function StockAuditPage() {
    const { user } = useAuth();
    const userRole = user?.role as Role;

    const [variants, setVariants] = useState<DropdownItem[]>([]);
    const [selectedVariant, setSelectedVariant] = useState<DropdownItem | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [auditResult, setAuditResult] = useState<AuditResult | null>(null);

    // Fetch product variants for the dropdown
    useEffect(() => {
        const fetchVariants = async () => {
          try {
            const res = await fetch('/api/products');
            if (!res.ok) throw new Error("Impossible de charger les produits");
            const productsData: ProductWithVariants[] = await res.json();
            const allVariants = productsData.flatMap(p => 
                p.variants.map(v => ({ id: v.id, name: `${p.name} (${v.unit})` }))
            );
            setVariants(allVariants);
          } catch (error) {
            toast.error((error as Error).message);
          }
        };
        fetchVariants();
      }, []);

    const handleRunAudit = async () => {
        if (!selectedVariant) {
            toast.error("Veuillez sélectionner un produit.");
            return;
        }
        setIsLoading(true);
        setAuditResult(null);
        try {
            const response = await fetch(`/api/stock/audit?productVariantId=${selectedVariant.id}`);
            if (!response.ok) {
                const err = await response.json();
                throw new Error(err.error || "L'audit a échoué.");
            }
            const data: AuditResult = await response.json();
            setAuditResult(data);
            if (data.difference === 0) {
                toast.success("Le stock est correct ! Aucune divergence trouvée.");
            } else {
                toast.error(`Divergence de stock trouvée : ${data.difference}`);
            }
        } catch (error) {
            toast.error((error as Error).message);
        } finally {
            setIsLoading(false);
        }
    };
    
    const handleReconcile = async () => {
        if (!auditResult || auditResult.difference === 0 || !selectedVariant) return;

        // The quantity to adjust is the *inverse* of the difference.
        // If current is 10 and calculated is 8, difference is 2. We need to subtract 2.
        const quantityToAdjust = -auditResult.difference;

        setIsLoading(true);
        const promise = fetch('/api/inventory/adjust', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              productVariantId: selectedVariant.id,
              quantity: quantityToAdjust,
              reason: `Réconciliation d&apos;audit (Différence de ${auditResult.difference})`,
            }),
          }).then(response => {
            if (!response.ok) return response.json().then(err => Promise.reject(err.error));
            return response.json();
          });
      
          toast.promise(promise, {
            loading: 'Réconciliation en cours...',
            success: () => {
              // Re-run the audit to confirm it's fixed
              handleRunAudit(); 
              return 'Stock réconcilié avec succès !';
            },
            error: (err) => `Erreur: ${err}`,
          }).finally(() => setIsLoading(false));
    };


    if (!userRole || !permissions.canManageWarehouse(userRole)) {
        return <main className="p-8 text-center"><h1 className="text-2xl font-bold text-red-600">Accès non autorisé</h1></main>;
    }

    return (
        <main className="p-8">
            <h1 className="text-3xl font-bold mb-6">Audit de Stock</h1>
            <div className="max-w-xl p-6 border rounded-lg bg-white shadow-sm mb-8">
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">Sélectionner un produit à auditer</label>
                        <SearchableDropdown
                            items={variants}
                            selected={selectedVariant}
                            onChange={setSelectedVariant}
                            placeholder="Rechercher un produit..."
                        />
                    </div>
                    <button
                        onClick={handleRunAudit}
                        disabled={isLoading || !selectedVariant}
                        className="w-full px-6 py-3 font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400"
                    >
                        {isLoading ? 'Audit en cours...' : 'Lancer l&apos;Audit'}
                    </button>
                </div>
            </div>

            {auditResult && (
                <div className="space-y-6">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="p-4 bg-white rounded-lg shadow"><p className="text-sm text-gray-500">Stock Actuel Enregistré</p><p className="text-3xl font-bold">{auditResult.currentQuantity}</p></div>
                        <div className="p-4 bg-white rounded-lg shadow"><p className="text-sm text-gray-500">Stock Calculé (Mouvements)</p><p className="text-3xl font-bold">{auditResult.calculatedQuantity}</p></div>
                        <div className={`p-4 rounded-lg shadow ${auditResult.difference === 0 ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}><p className="text-sm">Différence</p><p className="text-3xl font-bold">{auditResult.difference}</p></div>
                    </div>

                    {auditResult.difference !== 0 && (
                        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg text-center">
                            <h3 className="font-semibold text-yellow-800">Une divergence a été détectée.</h3>
                            <p className="text-sm text-yellow-700 mb-4">Voulez-vous ajuster le stock actuel pour qu&apos;il corresponde au total calculé ?</p>
                            <button
                                onClick={handleReconcile}
                                disabled={isLoading}
                                className="px-6 py-2 font-semibold text-white bg-orange-500 rounded-md hover:bg-orange-600 disabled:bg-gray-400"
                            >
                                {isLoading ? '...' : 'Réconcilier le Stock'}
                            </button>
                        </div>
                    )}

                    <div className="bg-white p-6 rounded-lg shadow">
                        <h3 className="text-xl font-semibold mb-4">Historique des Mouvements Utilisés pour le Calcul</h3>
                        <div className="border rounded-lg overflow-hidden max-h-96 overflow-y-auto">
                            <table className="min-w-full divide-y divide-gray-200 text-sm">
                                <thead className="bg-gray-50 sticky top-0"><tr><th className="px-4 py-2 text-left">Date</th><th className="px-4 py-2 text-left">Utilisateur</th><th className="px-4 py-2 text-left">Raison / Type</th><th className="px-4 py-2 text-right">Quantité</th></tr></thead>
                                <tbody className="divide-y divide-gray-200">
                                    {auditResult.movements.map(m => (
                                        <tr key={m.id}>
                                            <td className="px-4 py-2 whitespace-nowrap">{new Date(m.createdAt).toLocaleString('fr-FR')}</td>
                                            <td className="px-4 py-2">{m.user?.name || m.user?.email}</td>
                                            <td className="px-4 py-2">{m.reason} ({m.type})</td>
                                            <td className={`px-4 py-2 text-right font-bold ${m.quantity >= 0 ? 'text-green-600' : 'text-red-600'}`}>{m.quantity >= 0 ? '+' : ''}{m.quantity}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
}