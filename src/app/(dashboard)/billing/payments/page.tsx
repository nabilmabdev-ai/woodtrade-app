// src/app/(dashboard)/billing/payments/page.tsx
"use client";

import { useState, useEffect, useCallback, FormEvent } from 'react';
import toast from 'react-hot-toast';
import { PaymentStatus, Role } from '@prisma/client';
import SearchableDropdown, { DropdownItem } from '@/components/SearchableDropdown';
import { Trash2, Search, Download } from 'lucide-react';
import { CURRENCY_LABEL } from '@/lib/constants';
import { useAuth } from '@/hooks/use-auth';
import * as permissions from '@/lib/permissions';
import { useDebounce } from 'use-debounce';

// --- INTERFACES ---
interface Payment {
  id: string;
  company: { name: string };
  amount: number;
  remainingAmount: number;
  paymentDate: string;
  method: string;
  status: PaymentStatus;
}

// --- SUB-COMPONENTS ---
const StatusBadge = ({ status }: { status: PaymentStatus }) => {
  const styles: { [key: string]: string } = {
    AVAILABLE: 'bg-green-100 text-green-800',
    PARTIALLY_ALLOCATED: 'bg-yellow-100 text-yellow-800',
    FULLY_ALLOCATED: 'bg-gray-100 text-gray-800',
    VOID: 'bg-red-100 text-red-800 font-medium line-through',
  };
  return (
    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
};

const PaginationControls = ({ currentPage, totalPages, onPageChange }: { currentPage: number, totalPages: number, onPageChange: (page: number) => void }) => {
    if (totalPages <= 1) return null;
    return (
        <nav className="flex items-center justify-between border-t border-gray-200 bg-white px-4 py-3 sm:px-6">
            <div className="flex flex-1 justify-between sm:justify-end">
                <button onClick={() => onPageChange(currentPage - 1)} disabled={currentPage === 1} className="relative inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50">Précédent</button>
                <button onClick={() => onPageChange(currentPage + 1)} disabled={currentPage === totalPages} className="relative ml-3 inline-flex items-center rounded-md bg-white px-3 py-2 text-sm font-semibold text-gray-900 ring-1 ring-inset ring-gray-300 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-50">Suivant</button>
            </div>
        </nav>
    );
};


export default function PaymentsPage() {
  const { user } = useAuth();
  const userRole = user?.role as Role;

  const [payments, setPayments] = useState<Payment[]>([]);
  const [customers, setCustomers] = useState<DropdownItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  // --- State for filters and pagination ---
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [filterStatus, setFilterStatus] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState('');
  const [debouncedSearchTerm] = useDebounce(searchTerm, 500);

  // --- FORM STATE ---
  const [selectedCustomer, setSelectedCustomer] = useState<DropdownItem | null>(null);
  const [amount, setAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().split('T')[0]);
  const [method, setMethod] = useState('TRANSFER');

  const fetchPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '20',
        status: filterStatus,
        q: debouncedSearchTerm,
      });

      const response = await fetch(`/api/billing/payments?${params.toString()}`);
      if (!response.ok) throw new Error("Impossible de charger les paiements.");
      
      const { data, meta } = await response.json();
      setPayments(data);
      setTotalPages(meta.totalPages);

    } catch (error) {
      const err = error as Error;
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  }, [page, filterStatus, debouncedSearchTerm]);

  const fetchCustomers = useCallback(async () => {
    try {
        const customersRes = await fetch('/api/customers');
        if (!customersRes.ok) throw new Error("Impossible de charger les clients.");
        const customersData = await customersRes.json();
        setCustomers(customersData);
    } catch(e) {
        toast.error((e as Error).message);
    }
  }, []);

  useEffect(() => {
    fetchPayments();
  }, [fetchPayments]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  useEffect(() => {
    setPage(1);
  }, [filterStatus, debouncedSearchTerm]);

  const handleExport = async () => {
    setIsExporting(true);
    toast.loading('Génération du fichier CSV...');
    try {
        const response = await fetch('/api/billing/payments/export');
        if (!response.ok) throw new Error('Échec de l\'exportation.');
        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const contentDisposition = response.headers.get('content-disposition');
        let filename = `export_paiements_${new Date().toISOString().split('T')[0]}.csv`;
        if (contentDisposition) {
            const filenameMatch = contentDisposition.match(/filename="?(.+)"?/);
            if (filenameMatch && filenameMatch.length > 1) filename = filenameMatch[1];
        }
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        toast.dismiss();
        toast.success('Exportation réussie !');
    } catch (error) {
        toast.dismiss();
        toast.error((error as Error).message || 'Une erreur est survenue lors de l\'exportation.');
    } finally {
        setIsExporting(false);
    }
  };

  const resetForm = () => {
    setSelectedCustomer(null);
    setAmount('');
    setPaymentDate(new Date().toISOString().split('T')[0]);
    setMethod('TRANSFER');
  };

  const handleOpenModal = () => setIsModalOpen(true);
  const handleCloseModal = () => {
    setIsModalOpen(false);
    resetForm();
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!selectedCustomer || !amount || parseFloat(amount) <= 0) {
      toast.error("Veuillez sélectionner un client et entrer un montant valide.");
      return;
    }

    const paymentData = {
      companyId: selectedCustomer.id,
      amount: parseFloat(amount),
      paymentDate,
      method,
    };

    const promise = fetch('/api/billing/payments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(paymentData),
    }).then(async (response) => {
      if (!response.ok) {
        const errData = await response.json();
        return Promise.reject(errData.error);
      }
      return response.json();
    });

    toast.promise(promise, {
      loading: 'Enregistrement du paiement...',
      success: () => {
        fetchPayments();
        handleCloseModal();
        return 'Paiement enregistré avec succès !';
      },
      error: (err) => `Erreur : ${err}`,
    });
  };

  const handleVoidPayment = async (paymentId: string) => {
    if (!window.confirm("Êtes-vous sûr de vouloir annuler ce paiement ? Cette action est irréversible.")) return;

    setIsProcessing(true);
    const promise = fetch(`/api/billing/payments/${paymentId}/void`, {
      method: 'POST',
    }).then(async (response) => {
      if (!response.ok) {
        const errData = await response.json();
        return Promise.reject(errData.error || "L'annulation a échoué.");
      }
      return response.json();
    });

    toast.promise(promise, {
      loading: 'Annulation du paiement...',
      success: () => { fetchPayments(); return 'Paiement annulé avec succès !'; },
      error: (err) => `Erreur : ${err}`,
    }).finally(() => setIsProcessing(false));
  };
  
  const FilterButton = ({ status, label }: { status: string, label: string }) => {
    const isActive = filterStatus === status;
    return (
      <button
        onClick={() => setFilterStatus(status)}
        className={`px-3 py-1 text-sm font-medium rounded-md transition-colors ${
          isActive 
            ? 'bg-blue-600 text-white' 
            : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-300'
        }`}
      >
        {label}
      </button>
    );
  };

  return (
    <>
      <main className="p-8">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Paiements Clients</h1>
          <div className="flex items-center space-x-4">
              <button
                onClick={handleExport}
                disabled={isExporting}
                className="flex items-center space-x-2 px-4 py-2 font-semibold text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50 disabled:bg-gray-200"
              >
                  <Download className="h-5 w-5" />
                  <span>{isExporting ? 'Exportation...' : 'Exporter en CSV'}</span>
              </button>
              {userRole && permissions.canManagePayments(userRole) && (
                <button
                  onClick={handleOpenModal}
                  className="px-4 py-2 font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
                >
                  + Enregistrer un Paiement
                </button>
              )}
          </div>
        </div>

        <div className="mb-4 p-4 bg-gray-50 border rounded-lg flex flex-wrap items-center gap-4">
            <div className="flex items-center space-x-2">
                <FilterButton status="" label="Tous" />
                <FilterButton status={PaymentStatus.AVAILABLE} label="Disponibles" />
                <FilterButton status={PaymentStatus.PARTIALLY_ALLOCATED} label="Partiellement Utilisés" />
                <FilterButton status={PaymentStatus.FULLY_ALLOCATED} label="Entièrement Utilisés" />
                <FilterButton status={'VOID'} label="Annulés" />
            </div>
            <div className="relative flex-grow">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                    <Search className="h-5 w-5 text-gray-400" />
                </div>
                <input
                    type="text"
                    placeholder="Rechercher par nom de client..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
            </div>
        </div>

        <div className="border rounded-lg overflow-hidden shadow-sm bg-white">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Méthode</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant Total</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant Disponible</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {loading ? (
                <tr><td colSpan={7} className="text-center py-10">Chargement...</td></tr>
              ) : payments.length > 0 ? (
                payments.map((p) => {
                  const isVoidable = p.status === 'AVAILABLE';
                  return (
                    <tr key={p.id} className={(p.status as string) === 'VOID' ? 'bg-gray-50 text-gray-500' : 'hover:bg-gray-50'}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">{p.company.name}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">{new Date(p.paymentDate).toLocaleDateString('fr-FR')}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">{p.method}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold">{p.amount.toFixed(2)} {CURRENCY_LABEL}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-bold text-blue-600">{p.remainingAmount.toFixed(2)} {CURRENCY_LABEL}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm"><StatusBadge status={p.status} /></td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-right">
                        {isVoidable && (
                          <button onClick={() => handleVoidPayment(p.id)} disabled={isProcessing} title="Annuler le paiement" className="text-red-500 hover:text-red-700 disabled:text-gray-400">
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-gray-500">Aucun paiement ne correspond aux filtres actuels.</td>
                </tr>
              )}
            </tbody>
          </table>
          <PaginationControls currentPage={page} totalPages={totalPages} onPageChange={setPage} />
        </div>
      </main>

      {/* Modal for adding a new payment */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white p-8 rounded-lg shadow-2xl w-full max-w-lg">
            <h2 className="text-2xl font-bold mb-6">Enregistrer un nouveau paiement</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Client *</label>
                <SearchableDropdown
                    items={customers}
                    selected={selectedCustomer}
                    onChange={setSelectedCustomer}
                    placeholder="Rechercher un client..."
                />
              </div>
               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                 <div>
                    <label htmlFor="amount" className="block text-sm font-medium text-gray-700">Montant ({CURRENCY_LABEL}) *</label>
                    <input id="amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md"/>
                 </div>
                 <div>
                    <label htmlFor="paymentDate" className="block text-sm font-medium text-gray-700">Date du paiement *</label>
                    <input id="paymentDate" type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md"/>
                 </div>
               </div>
               <div>
                  <label className="block text-sm font-medium text-gray-700">Méthode de paiement *</label>
                  <select id="method" value={method} onChange={(e) => setMethod(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md">
                    <option value="TRANSFER">Virement Bancaire</option>
                    <option value="CARD">Carte de crédit</option>
                    <option value="CASH">Espèces</option>
                    <option value="CHECK">Chèque</option>
                    <option value="OTHER">Autre</option>
                  </select>
               </div>
              <div className="flex justify-end space-x-4 pt-6">
                <button type="button" onClick={handleCloseModal} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">Annuler</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700">Enregistrer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}