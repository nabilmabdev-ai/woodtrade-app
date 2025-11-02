// app/(dashboard)/products/[id]/edit/page.tsx
"use client";

import { useState, useEffect, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';

export default function EditProductPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [family, setFamily] = useState('');
  const [collection, setCollection] = useState('');
  const [seasonTag, setSeasonTag] = useState(''); // <-- [PHASE 3] ADDED
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    const fetchProduct = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/products/${id}`);
        if (!response.ok) throw new Error('Impossible de charger les données du produit.');
        
        const data = await response.json();
        
        setName(data.name);
        setSku(data.sku);
        setDescription(data.description || '');
        setFamily(data.family || '');
        setCollection(data.collection || '');
        setSeasonTag(data.seasonTag || ''); // <-- [PHASE 3] ADDED

      } catch (error) {
        toast.error((error as Error).message);
        router.push('/products');
      } finally {
        setLoading(false);
      }
    };
    fetchProduct();
  }, [id, router]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);

    const promise = fetch(`/api/products/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, name, description, family, collection, seasonTag }), // <-- [PHASE 3] MODIFIED
    }).then(response => {
      if (!response.ok) {
        return response.json().then(err => Promise.reject(err.error));
      }
      return response.json();
    });

    toast.promise(promise, {
      loading: 'Mise à jour du produit...',
      success: () => {
        router.push(`/products/${id}`); // <-- Redirect to the detail page
        router.refresh();
        return 'Produit mis à jour avec succès !';
      },
      error: (err) => `Erreur : ${err}`,
    }).finally(() => {
      setIsSubmitting(false);
    });
  };

  if (loading) return <p className="p-8 text-center">Chargement du formulaire...</p>;

  return (
    <main className="p-8">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold">Modifier le Produit</h1>
        <Link href={`/products/${id}`} className="text-sm text-blue-600 hover:underline">
          &larr; Annuler et retourner aux détails
        </Link>
      </div>

      <div className="max-w-4xl mx-auto p-8 border rounded-lg bg-white shadow-md">
        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label htmlFor="sku" className="block text-sm font-medium text-gray-700">SKU (Référence Famille)</label>
              <input id="sku" type="text" value={sku} onChange={(e) => setSku(e.target.value)} required className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
            </div>
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-gray-700">Nom du produit</label>
              <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} required className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
            </div>
          </div>
           <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <label htmlFor="family" className="block text-sm font-medium text-gray-700">Famille</label>
              <input id="family" type="text" value={family} onChange={(e) => setFamily(e.target.value)} className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
            </div>
            <div>
              <label htmlFor="collection" className="block text-sm font-medium text-gray-700">Collection</label>
              <input id="collection" type="text" value={collection} onChange={(e) => setCollection(e.target.value)} className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
            </div>
            {/* --- [PHASE 3] NEW FIELD --- */}
            <div>
              <label htmlFor="seasonTag" className="block text-sm font-medium text-gray-700">Saison / Tag</label>
              <input id="seasonTag" type="text" value={seasonTag} onChange={(e) => setSeasonTag(e.target.value)} className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
            </div>
          </div>
          <div>
            <label htmlFor="description" className="block text-sm font-medium text-gray-700">Description</label>
            <textarea id="description" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"/>
          </div>
          <div className="pt-4 flex justify-end">
            <button type="submit" disabled={isSubmitting} className="px-6 py-2 font-bold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400">
              {isSubmitting ? 'Enregistrement...' : 'Enregistrer les Modifications'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}