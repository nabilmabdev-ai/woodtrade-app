// src/app/(dashboard)/products/groups/page.tsx

"use client";

import { useState, useEffect, useCallback, ChangeEvent } from 'react';
import AddPriceBracketForm from './AddPriceBracketForm';
import toast from 'react-hot-toast';
import { useDebounce } from 'use-debounce';

// --- Interfaces ---
interface PriceBracket { id: string; label: string; minPrice: number; maxPrice: number; suggestedPrice: number; }
// --- ✅ CORRECTION APPLIQUÉE ICI ---
// The property name is now 'brackets' to match the data sent by the API.
interface ProductGroup { id: string; name: string; category: string; brackets: PriceBracket[]; }

export default function ProductGroupsPage() {
  const [productGroups, setProductGroups] = useState<ProductGroup[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupCategory, setNewGroupCategory] = useState('');

  // --- STATE FOR PAGINATION & SEARCH ---
  const [page, setPage] = useState(1);
      const [perPage] = useState(10);  const [total, setTotal] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm] = useDebounce(searchTerm, 500);

  const totalPages = Math.ceil(total / perPage);

  const fetchProductGroups = useCallback(async () => {
    setIsLoading(true);
    // Build query parameters for the API call
    const params = new URLSearchParams({
      page: String(page),
      perPage: String(perPage),
      q: debouncedSearchTerm,
    });

    try {
      const response = await fetch(`/api/product-groups?${params.toString()}`);
      if (!response.ok) throw new Error('Erreur réseau');
      
      const { data, meta } = await response.json();
      setProductGroups(data);
      setTotal(meta.total);

    } catch (error) {
      const err = error as Error;
      toast.error(`Impossible de charger les groupes: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  }, [page, perPage, debouncedSearchTerm]);

  useEffect(() => {
    fetchProductGroups();
  }, [fetchProductGroups]);

  // Reset to page 1 whenever the search term changes
  useEffect(() => {
    setPage(1);
  }, [debouncedSearchTerm]);

  const handleAddGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newGroupName || !newGroupCategory) {
      toast.error('Le nom et la catégorie sont requis.');
      return;
    }
    try {
      const response = await fetch('/api/product-groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName, category: newGroupCategory }),
      });
      if (!response.ok) throw new Error("Impossible d'ajouter le groupe");
      toast.success('Groupe ajouté !');
      setNewGroupName('');
      setNewGroupCategory('');
      fetchProductGroups();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <main className="p-8">
      <h1 className="text-3xl font-bold mb-6">Gestion des Groupes de Produits</h1>

      <div className="bg-white p-6 rounded-lg shadow-md mb-8">
        <h2 className="text-2xl font-semibold mb-4">Ajouter un nouveau groupe</h2>
        <form onSubmit={handleAddGroup} className="flex items-center space-x-4">
          <input type="text" value={newGroupName} onChange={(e) => setNewGroupName(e.target.value)} placeholder="Nom du groupe" className="border p-2 rounded-md w-1/3" />
          <input type="text" value={newGroupCategory} onChange={(e) => setNewGroupCategory(e.target.value)} placeholder="Catégorie" className="border p-2 rounded-md w-1/3" />
          <button type="submit" className="bg-blue-500 text-white px-4 py-2 rounded-md hover:bg-blue-600">Ajouter</button>
        </form>
      </div>

      {/* --- NEW SEARCH & PAGINATION UI --- */}
      <div className="mb-4">
        <input
          type="text"
          placeholder="Rechercher par nom ou catégorie..."
          value={searchTerm}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setSearchTerm(e.target.value)}
          className="w-full max-w-sm p-2 border border-gray-300 rounded-md"
        />
      </div>

      {isLoading ? ( <p>Chargement des groupes de produits...</p> ) : (
        <>
          <div className="space-y-6">
            {productGroups.map((group) => (
              <div key={group.id} className="bg-white p-6 rounded-lg shadow-md">
                <h3 className="text-xl font-bold">{group.name} <span className="text-gray-500 text-sm">({group.category})</span></h3>
                <div className="my-4">
                  <h4 className="font-semibold">Tranches de Prix:</h4>
                  {/* --- ✅ CORRECTION APPLIQUÉE ICI --- */}
                  {/* Changed 'group.priceBrackets' to 'group.brackets' */}
                  {group.brackets.length > 0 ? (
                    <ul className="list-disc list-inside">
                      {/* --- ✅ CORRECTION APPLIQUÉE ICI --- */}
                      {/* Changed 'group.priceBrackets' to 'group.brackets' */}
                      {group.brackets.map((bracket) => ( <li key={bracket.id}>{bracket.label}: {bracket.minPrice} - {bracket.maxPrice} (Suggéré: {bracket.suggestedPrice})</li> ))}
                    </ul>
                  ) : ( <p>Aucune tranche de prix définie.</p> )}
                </div>
                <AddPriceBracketForm groupId={group.id} onBracketAdded={fetchProductGroups} />
              </div>
            ))}
             {productGroups.length === 0 && <p className="text-center text-gray-500 py-8">Aucun groupe de produits trouvé.</p>}
          </div>

          <div className="mt-6 flex justify-between items-center">
            <span className="text-sm text-gray-700">Page {page} sur {totalPages} ({total} résultats)</span>
            <div className="flex space-x-2">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1} className="px-3 py-1 border rounded-md disabled:opacity-50">Précédent</button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="px-3 py-1 border rounded-md disabled:opacity-50">Suivant</button>
            </div>
          </div>
        </>
      )}
    </main>
  );
}