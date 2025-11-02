// app/(dashboard)/products/ProductList.tsx

import Link from 'next/link';

// --- [PHASE 3] UPDATED Interface ---
interface Product {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  family: string | null;
  collection: string | null;
  seasonTag: string | null; // <-- ADDED
}

interface ProductListProps {
  products: Product[];
}

export default function ProductList({ products }: ProductListProps) {
  return (
    <div>
      <h2 className="text-2xl font-semibold mb-4">Liste des produits existants</h2>
      <div className="border rounded-lg overflow-hidden shadow-sm">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">SKU</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Nom</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Famille</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Collection</th>
              {/* --- [PHASE 3] NEW COLUMN --- */}
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Saison/Tag</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {products.length > 0 ? (
              products.map((product) => (
                <tr key={product.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{product.sku}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.name}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.family || 'N/A'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.collection || 'N/A'}</td>
                  {/* --- [PHASE 3] NEW CELL --- */}
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{product.seasonTag || 'N/A'}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                    <Link href={`/products/${product.id}`} className="text-indigo-600 hover:text-indigo-900">
                      Gérer
                    </Link>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                {/* --- [PHASE 3] ColSpan updated --- */}
                <td colSpan={6} className="px-6 py-4 text-center text-sm text-gray-500">Aucun produit trouvé.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}