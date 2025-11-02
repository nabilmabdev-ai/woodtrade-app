"use client";

import { useState } from 'react';
import toast from 'react-hot-toast';

interface AddPriceBracketFormProps {
  groupId: string;
  onBracketAdded: () => void;
}

export default function AddPriceBracketForm({ groupId, onBracketAdded }: AddPriceBracketFormProps) {
  const [label, setLabel] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [suggestedPrice, setSuggestedPrice] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!label || !minPrice || !maxPrice || !suggestedPrice) {
      toast.error('Tous les champs sont requis.');
      return;
    }

    try {
      const response = await fetch(`/api/product-groups/${groupId}/brackets`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          minPrice: parseFloat(minPrice),
          maxPrice: parseFloat(maxPrice),
          suggestedPrice: parseFloat(suggestedPrice),
        }),
      });

      if (!response.ok) {
        throw new Error('Impossible d\'ajouter la tranche de prix');
      }

      toast.success('Tranche de prix ajoutée avec succès!');
      // Clear form
      setLabel('');
      setMinPrice('');
      setMaxPrice('');
      setSuggestedPrice('');
      onBracketAdded(); // Callback to refresh the list
    } catch (error) {
      const err = error as Error;
      toast.error(err.message);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mt-4 p-4 border rounded-lg bg-gray-50">
      <h5 className="font-semibold mb-2">Ajouter une nouvelle tranche de prix</h5>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <input
          type="text"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Label (ex: Budget)"
          className="border p-2 rounded-md"
        />
        <input
          type="number"
          value={minPrice}
          onChange={(e) => setMinPrice(e.target.value)}
          placeholder="Prix Min"
          className="border p-2 rounded-md"
        />
        <input
          type="number"
          value={maxPrice}
          onChange={(e) => setMaxPrice(e.target.value)}
          placeholder="Prix Max"
          className="border p-2 rounded-md"
        />
        <input
          type="number"
          value={suggestedPrice}
          onChange={(e) => setSuggestedPrice(e.target.value)}
          placeholder="Prix Suggéré"
          className="border p-2 rounded-md"
        />
      </div>
      <button type="submit" className="mt-4 bg-green-500 text-white px-4 py-2 rounded-md hover:bg-green-600">
        Ajouter la Tranche
      </button>
    </form>
  );
}
