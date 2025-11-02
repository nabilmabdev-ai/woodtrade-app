// src/app/(dashboard)/suppliers/[id]/edit/page.tsx
"use client";

import { useState, useEffect, FormEvent } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';

// Interface for the data we expect to fetch
interface SupplierEditData {
  name: string;
  vat: string | null;
  category: string | null;
}

export default function EditSupplierPage() {
  const router = useRouter();
  const params = useParams();
  const id = params.id as string;

  // State for form fields
  const [name, setName] = useState('');
  const [vat, setVat] = useState('');
  const [category, setCategory] = useState('');
  
  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Effect to fetch the current supplier's data when the page loads
  useEffect(() => {
    if (!id) return;
    const fetchSupplier = async () => {
      setLoading(true);
      try {
        const response = await fetch(`/api/suppliers/${id}`);
        if (!response.ok) throw new Error('Impossible de charger les données du fournisseur.');
        
        const data: SupplierEditData = await response.json();
        
        // Populate the form with the fetched data
        setName(data.name);
        setVat(data.vat || '');
        setCategory(data.category || '');

      } catch (error) {
        const err = error as Error;
        toast.error(err.message);
        router.push('/suppliers'); // Redirect if supplier not found
      } finally {
        setLoading(false);
      }
    };
    fetchSupplier();
  }, [id, router]);

  // Handler for form submission
  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSubmitting(true);

    const promise = fetch(`/api/suppliers/${id}`, {
      method: 'PUT', // Use PUT for updating
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, vat, category }),
    }).then(response => {
      if (!response.ok) {
        return response.json().then(err => Promise.reject(err.error));
      }
      return response.json();
    });

    toast.promise(promise, {
      loading: 'Mise à jour du fournisseur...',
      success: () => {
        // Redirect back to the detail page on success
        router.push(`/suppliers/${id}`);
        router.refresh();
        return 'Fournisseur mis à jour avec succès !';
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
        <h1 className="text-3xl font-bold">Modifier le Fournisseur</h1>
        <Link href={`/suppliers/${id}`} className="text-sm text-blue-600 hover:underline">
          &larr; Annuler et retourner aux détails
        </Link>
      </div>

      <div className="max-w-4xl mx-auto p-8 border rounded-lg bg-white shadow-md">
        <form onSubmit={handleSubmit} className="space-y-6">
          <fieldset className="space-y-4">
            <legend className="text-lg font-semibold text-gray-700 border-b pb-2 mb-4">Informations sur le fournisseur</legend>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label htmlFor="name" className="block text-sm font-medium text-gray-700">Nom du fournisseur *</label>
                <input id="name" type="text" value={name} onChange={(e) => setName(e.target.value)} required className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"/>
              </div>
              <div>
                <label htmlFor="vat" className="block text-sm font-medium text-gray-700">N° de TVA</label>
                <input id="vat" type="text" value={vat} onChange={(e) => setVat(e.target.value)} className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"/>
              </div>
              <div>
                <label htmlFor="category" className="block text-sm font-medium text-gray-700">Catégorie</label>
                <input id="category" type="text" value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Ex: Bois, Quincaillerie" className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:ring-blue-500 focus:border-blue-500"/>
              </div>
            </div>
          </fieldset>
          
          <div className="pt-4 flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-3 font-bold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed text-lg"
            >
              {isSubmitting ? 'Enregistrement...' : 'Enregistrer les Modifications'}
            </button>
          </div>
        </form>
      </div>
    </main>
  );
}