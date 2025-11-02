// src/app/(dashboard)/inventory/batches/page.tsx

"use client";

import { useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';

// --- ✅ CORRECTION APPLIQUÉE ICI ---
// The interface now correctly uses 'quantity' to match the API response.
interface StockBatch {
  id: string;
  productGroupId: string;
  brand: string | null;
  quantity: number; // Changed from quantityRemaining
  costPerUnit: number;
  purchaseDate: string;
  location: string | null;
  productGroup: {
    name: string;
  };
}

export default function StockBatchesPage() {
  const [batches, setBatches] = useState<StockBatch[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [productGroups, setProductGroups] = useState<{ id: string; name: string }[]>([]);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [inStockOnly, setInStockOnly] = useState(true);

  const fetchBatches = useCallback(async () => {
    setIsLoading(true);
    const params = new URLSearchParams();
    if (selectedGroup) {
      params.append('productGroupId', selectedGroup);
    }
    if (inStockOnly) {
      params.append('inStock', 'true');
    }

    try {
      const response = await fetch(`/api/stock/batches?${params.toString()}`);
      if (!response.ok) throw new Error('Erreur réseau');
      const data: StockBatch[] = await response.json();
      setBatches(data);
    } catch (error) {
      const err = error as Error;
      toast.error(`Impossible de charger les lots de stock: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  }, [selectedGroup, inStockOnly]);

  const fetchProductGroups = async () => {
    try {
      const response = await fetch('/api/product-groups');
      const data = await response.json();
      setProductGroups(data);
    } catch {
      toast.error('Impossible de charger les groupes de produits.');
    }
  };

  useEffect(() => {
    fetchProductGroups();
    fetchBatches();
  }, [fetchBatches]);

  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold mb-6">Lots de Stock</h1>

      <div className="bg-white p-4 rounded-lg shadow-md mb-6 flex items-center space-x-4">
        <div>
          <label htmlFor="group-filter" className="block text-sm font-medium text-gray-700">Filtrer par groupe</label>
          <select
            id="group-filter"
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-gray-300 focus:outline-none focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm rounded-md"
          >
            <option value="">Tous les groupes</option>
            {productGroups.map(group => (
              <option key={group.id} value={group.id}>{group.name}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center pt-6">
            <input
                id="in-stock-filter"
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="h-4 w-4 text-indigo-600 border-gray-300 rounded focus:ring-indigo-500"
            />
            <label htmlFor="in-stock-filter" className="ml-2 text-sm text-gray-900">Afficher uniquement les lots en stock</label>
        </div>
      </div>

      {isLoading ? (
        <p>Chargement des lots...</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="min-w-full bg-white border">
            <thead className="bg-gray-100">
              <tr>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Groupe de Produits</th>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Marque</th>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Quantité Restante</th>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Coût Unitaire</th>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Date d&apos;achat</th>
                <th className="py-3 px-6 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Emplacement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {batches.map((batch) => (
                <tr key={batch.id}>
                  <td className="py-4 px-6 whitespace-nowrap">{batch.productGroup.name}</td>
                  <td className="py-4 px-6 whitespace-nowrap">{batch.brand}</td>
                  {/* --- ✅ CORRECTION APPLIQUÉE ICI --- */}
                  {/* The component now correctly displays 'batch.quantity'. */}
                  <td className="py-4 px-6 whitespace-nowrap">{batch.quantity}</td>
                  <td className="py-4 px-6 whitespace-nowrap">{batch.costPerUnit}</td>
                  <td className="py-4 px-6 whitespace-nowrap">{new Date(batch.purchaseDate).toLocaleDateString()}</td>
                  <td className="py-4 px-6 whitespace-nowrap">{batch.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}