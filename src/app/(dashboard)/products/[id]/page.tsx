// app/(dashboard)/products/[id]/page.tsx

"use client";

import { useState, useEffect, FormEvent, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { CURRENCY_LABEL } from '@/lib/constants';
import { PlusCircle, Edit, Printer } from 'lucide-react';

// --- [PHASE 3] UPDATED Interfaces ---
interface ProductVariant {
    id: string;
    sku: string | null;
    size: string | null;
    color: string | null;
    price: number;
    costPrice: number;
    stock: number;
    barcode: string | null;
}

interface ProductDetails {
    id: string;
    sku: string;
    name: string;
    description: string | null;
    family: string | null;
    collection: string | null;
    seasonTag: string | null;
    variants: ProductVariant[];
}

// NEW Interface for a movement
interface Movement {
    id: string;
    quantity: number;
    type: string;
    reason: string;
    createdAt: string;
    user: { name: string | null; email: string };
    productVariant: {
        sku: string | null;
        size: string | null;
        color: string | null;
        unit: string;
    };
}


// --- NEW Sub-component for Movement History ---
const MovementHistoryList = ({ movements }: { movements: Movement[] }) => {
    return (
        <div className="border rounded-lg overflow-hidden">
            <table className="min-w-full divide-y divide-gray-200 text-sm">
                <thead className="bg-gray-50">
                    <tr>
                        <th className="px-4 py-2 text-left">Date</th>
                        <th className="px-4 py-2 text-left">Variante (SKU)</th>
                        <th className="px-4 py-2 text-left">Utilisateur</th>
                        <th className="px-4 py-2 text-left">Raison / Type</th>
                        <th className="px-4 py-2 text-right">Quantité</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                    {movements.length > 0 ? (
                        movements.map(m => {
                            const isPositive = m.quantity >= 0;
                            return (
                                <tr key={m.id}>
                                    <td className="px-4 py-3 whitespace-nowrap">{new Date(m.createdAt).toLocaleString('fr-FR')}</td>
                                    <td className="px-4 py-3 font-mono">{m.productVariant.sku || 'N/A'} ({m.productVariant.size || ''}{m.productVariant.color ? `, ${m.productVariant.color}` : ''})</td>
                                    <td className="px-4 py-3">{m.user?.name || m.user?.email}</td>
                                    <td className="px-4 py-3">
                                        <div>{m.reason}</div>
                                        <div className="text-xs text-gray-500">{m.type}</div>
                                    </td>
                                    <td className={`px-4 py-3 text-right font-bold ${isPositive ? 'text-green-600' : 'text-red-600'}`}>
                                        {isPositive ? '+' : ''}{m.quantity} {m.productVariant.unit}
                                    </td>
                                </tr>
                            )
                        })
                    ) : (
                        <tr><td colSpan={5} className="text-center py-8 text-gray-500">Aucun mouvement de stock pour ce produit.</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );
};


export default function ProductDetailPage() {
    const router = useRouter();
    const params = useParams();
    const id = params.id as string;

    const [product, setProduct] = useState<ProductDetails | null>(null);
    const [loading, setLoading] = useState(true);

    // --- [PHASE 3] NEW State for the 'Add Variant' form ---
    const [isAdding, setIsAdding] = useState(false);
    const [newVariant, setNewVariant] = useState({
        unit: 'pièce',
        size: '',
        color: '',
        price: '',
        costPrice: '',
        sku: '',
        stock: '0',
        barcode: '',
    });
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [movements, setMovements] = useState<Movement[]>([]);
    const [isLoadingMovements, setIsLoadingMovements] = useState(false);
    const [activeTab, setActiveTab] = useState<'variants' | 'movements'>('variants');

    const fetchProductDetails = useCallback(async () => {
        if (!id) return;
        setLoading(true);
        try {
            const response = await fetch(`/api/products/${id}`);
            if (!response.ok) throw new Error('Produit non trouvé.');
            const data = await response.json();
            setProduct(data);
        } catch (error) {
            toast.error((error as Error).message);
            router.push('/products');
        } finally {
            setLoading(false);
        }
    }, [id, router]);

    useEffect(() => {
        fetchProductDetails();
    }, [fetchProductDetails]);
    
    useEffect(() => {
        if (activeTab === 'movements' && id && movements.length === 0) {
            const fetchMovements = async () => {
                setIsLoadingMovements(true);
                try {
                    const response = await fetch(`/api/products/${id}/movements`);
                    if (!response.ok) throw new Error('Impossible de charger les mouvements de stock.');
                    const data = await response.json();
                    setMovements(data);
                } catch (error) {
                    toast.error((error as Error).message);
                } finally {
                    setIsLoadingMovements(false);
                }
            };
            fetchMovements();
        }
    }, [activeTab, id, movements.length]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { name, value } = e.target;
        setNewVariant(prev => ({ ...prev, [name]: value }));
    };

    const handleAddVariant = async (e: FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        const promise = fetch(`/api/products/${id}/variants`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(newVariant), // Send the complete new variant object
        }).then(response => {
            if (!response.ok) return response.json().then(err => Promise.reject(err.error));
            return response.json();
        });

        toast.promise(promise, {
            loading: 'Ajout de la variante...',
            success: () => {
                // Reset form and hide it
                setIsAdding(false);
                setNewVariant({ unit: 'pièce', size: '', color: '', price: '', costPrice: '', sku: '', stock: '0', barcode: '' });
                fetchProductDetails(); // Re-fetch to show the new variant
                return 'Variante ajoutée avec succès !';
            },
            error: (err) => `Erreur : ${err}`,
        }).finally(() => setIsSubmitting(false));
    };

    if (loading) return <p className="p-8 text-center">Chargement du produit...</p>;
    if (!product) return <p className="p-8 text-center">Produit introuvable.</p>;

    return (
        <main className="p-8">
            <div className="mb-6">
                <Link href="/products" className="text-sm text-blue-600 hover:underline">
                    &larr; Retour à la liste des produits
                </Link>
            </div>

            {/* Product Details Header */}
            <div className="bg-white p-6 rounded-lg shadow-md mb-8">
                <div className="flex justify-between items-start">
                    <div>
                        <h1 className="text-3xl font-bold">{product.name}</h1>
                        <p className="text-gray-500 font-mono">{product.sku}</p>
                    </div>
                    <Link href={`/products/${product.id}/edit`} className="inline-flex items-center space-x-2 px-4 py-2 font-semibold text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50">
                        <Edit className="h-4 w-4" />
                        <span>Modifier</span>
                    </Link>
                </div>
                <div className="mt-4 pt-4 border-t text-sm">
                    <p><span className="font-semibold text-gray-600">Famille:</span> {product.family || 'N/A'}</p>
                    <p><span className="font-semibold text-gray-600">Collection:</span> {product.collection || 'N/A'}</p>
                    <p><span className="font-semibold text-gray-600">Saison:</span> {product.seasonTag || 'N/A'}</p>
                    <p className="mt-2 text-gray-700">{product.description || 'Aucune description.'}</p>
                </div>
            </div>

            {/* Variants Section */}
            <div className="bg-white p-6 rounded-lg shadow-md">
                <div className="border-b border-gray-200 mb-4">
                    <nav className="-mb-px flex space-x-8" aria-label="Tabs">
                        <button
                            onClick={() => setActiveTab('variants')}
                            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'variants' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                        >
                            Variantes
                        </button>
                        <button
                            onClick={() => setActiveTab('movements')}
                            className={`whitespace-nowrap pb-4 px-1 border-b-2 font-medium text-sm ${activeTab === 'movements' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'}`}
                        >
                            Mouvements de Stock
                        </button>
                    </nav>
                </div>

                {activeTab === 'variants' && (
                  <div>
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-2xl font-semibold">Variantes</h2>
                        {!isAdding && (
                            <button onClick={() => setIsAdding(true)} className="inline-flex items-center space-x-2 px-4 py-2 font-semibold text-white bg-green-600 rounded-md hover:bg-green-700">
                                <PlusCircle className="h-5 w-5" />
                                <span>Ajouter une Variante</span>
                            </button>
                        )}
                    </div>
    
                    {/* Form for adding a new variant */}
                    {isAdding && (
                        <form onSubmit={handleAddVariant} className="p-4 border bg-gray-50 rounded-lg mb-6 space-y-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                 <div>
                                    <label className="block text-xs font-medium">SKU Variante *</label>
                                    <input name="sku" value={newVariant.sku} onChange={handleInputChange} required className="w-full p-2 border rounded-md"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium">Taille</label>
                                    <input name="size" value={newVariant.size} onChange={handleInputChange} placeholder="ex: S, M, L" className="w-full p-2 border rounded-md"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium">Couleur</label>
                                    <input name="color" value={newVariant.color} onChange={handleInputChange} placeholder="ex: Bleu Nuit" className="w-full p-2 border rounded-md"/>
                                </div>
                            </div>
                             <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div>
                                    <label className="block text-xs font-medium">Prix de Vente *</label>
                                    <input name="price" type="number" step="0.01" value={newVariant.price} onChange={handleInputChange} required placeholder="0.00" className="w-full p-2 border rounded-md"/>
                                </div>
                                 <div>
                                    <label className="block text-xs font-medium">Prix d&apos;Achat</label>
                                    <input name="costPrice" type="number" step="0.01" value={newVariant.costPrice} onChange={handleInputChange} placeholder="0.00" className="w-full p-2 border rounded-md"/>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium">Stock Initial *</label>
                                    <input name="stock" type="number" step="1" value={newVariant.stock} onChange={handleInputChange} required className="w-full p-2 border rounded-md"/>
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-medium">Code-barres (EAN)</label>
                                <input name="barcode" value={newVariant.barcode} onChange={handleInputChange} className="w-full p-2 border rounded-md"/>
                            </div>
                            <div className="flex justify-end space-x-4">
                                <button type="button" onClick={() => setIsAdding(false)} className="px-4 py-2 text-sm text-gray-700 bg-gray-200 rounded-md">Annuler</button>
                                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm text-white bg-blue-600 rounded-md disabled:bg-gray-400">
                                    {isSubmitting ? 'Enregistrement...' : 'Enregistrer la Variante'}
                                </button>
                            </div>
                        </form>
                    )}
    
                    {/* Table of existing variants */}
                    <div className="border rounded-lg overflow-hidden">
                        <table className="min-w-full divide-y divide-gray-200 text-sm">
                            <thead className="bg-gray-50">
                                <tr>
                                    <th className="px-4 py-2 text-left">SKU Variante</th>
                                    <th className="px-4 py-2 text-left">Taille</th>
                                    <th className="px-4 py-2 text-left">Couleur</th>
                                    <th className="px-4 py-2 text-right">Prix de Vente</th>
                                    <th className="px-4 py-2 text-right">Stock</th>
                                    <th className="px-4 py-2 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {product.variants.length > 0 ? (
                                    product.variants.map(variant => (
                                        <tr key={variant.id}>
                                            <td className="px-4 py-3 font-mono">{variant.sku}</td>
                                            <td className="px-4 py-3">{variant.size || 'N/A'}</td>
                                            <td className="px-4 py-3">{variant.color || 'N/A'}</td>
                                            <td className="px-4 py-3 text-right font-semibold">{variant.price.toFixed(2)} {CURRENCY_LABEL}</td>
                                            <td className="px-4 py-3 text-right font-bold">{variant.stock}</td>
                                            <td className="px-4 py-3 text-center">
                                                {/* --- ✅ CORRECTION APPLIQUÉE ICI --- */}
                                                <button onClick={() => toast('Fonctionnalité d&apos;impression à venir !')} title="Imprimer le code-barres" className="text-gray-500 hover:text-blue-600">
                                                    <Printer className="h-5 w-5" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr><td colSpan={6} className="text-center py-8 text-gray-500">Aucune variante définie.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                  </div>
                )}
                
                {activeTab === 'movements' && (
                    <div>
                        <h2 className="text-2xl font-semibold mb-4">Historique des Mouvements</h2>
                        {isLoadingMovements 
                            ? <p>Chargement de l&apos;historique...</p>
                            : <MovementHistoryList movements={movements} />
                        }
                    </div>
                )}

            </div>
        </main>
    );
}