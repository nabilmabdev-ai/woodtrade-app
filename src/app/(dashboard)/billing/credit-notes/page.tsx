// src/app/(dashboard)/billing/credit-notes/page.tsx
"use client";

import { useState, useEffect, FormEvent, Fragment } from 'react';
import toast from 'react-hot-toast';
import { CreditNoteStatus, Role } from '@prisma/client';
import { CURRENCY_LABEL } from '@/lib/constants';
import { useAuth } from '@/hooks/use-auth';
import * as permissions from '@/lib/permissions';
import SearchableDropdown, { DropdownItem } from '@/components/SearchableDropdown';
import { Transition } from '@headlessui/react';
import { X } from 'lucide-react';

// --- INTERFACES ---
interface CreditNote {
  id: string;
  company: { name: string };
  initialAmount: number;
  remainingAmount: number;
  createdAt: string;
  status: CreditNoteStatus;
  reason: string;
  // ✅ NEW: Added to track link to an invoice
  originalInvoiceId: string | null;
}

// Interface for fetching customers and their invoices for the modal
interface CustomerWithInvoices extends DropdownItem {
  invoices: Array<{ id: string; total: number; issueDate: string }>;
}

// --- SUB-COMPONENTS ---
const StatusBadge = ({ status }: { status: CreditNoteStatus }) => {
  const styles = {
    AVAILABLE: 'bg-green-100 text-green-800',
    PARTIALLY_USED: 'bg-yellow-100 text-yellow-800',
    FULLY_USED: 'bg-gray-100 text-gray-800',
    EXPIRED: 'bg-red-100 text-red-800',
  };
  return (
    <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${styles[status]}`}>
      {status.replace('_', ' ')}
    </span>
  );
};

// ✅ NEW: Modal component for creating a credit note
const CreateCreditNoteModal = ({ isOpen, onClose, onSuccess }: { isOpen: boolean; onClose: () => void; onSuccess: () => void; }) => {
    const [customers, setCustomers] = useState<CustomerWithInvoices[]>([]);
    const [selectedCustomer, setSelectedCustomer] = useState<CustomerWithInvoices | null>(null);
    const [selectedInvoiceId, setSelectedInvoiceId] = useState<string>('');
    const [amount, setAmount] = useState('');
    const [reason, setReason] = useState('');
    const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        if (isOpen) {
            const fetchCustomers = async () => {
                try {
                    const res = await fetch('/api/customers?include=invoices');
                    if (!res.ok) throw new Error("Impossible de charger les clients.");
                    const data = await res.json();
                    setCustomers(data);
                } catch (error) {
                    toast.error((error as Error).message);
                }
            };
            fetchCustomers();
        } else {
            // Reset form on close
            setSelectedCustomer(null);
            setSelectedInvoiceId('');
            setAmount('');
            setReason('');
            setDate(new Date().toISOString().split('T')[0]);
        }
    }, [isOpen]);

    const handleSubmit = async (event: FormEvent) => {
        event.preventDefault();
        if (!selectedCustomer || !amount || parseFloat(amount) <= 0 || !reason) {
            toast.error("Veuillez sélectionner un client et entrer un montant et une raison valides.");
            return;
        }

        setIsSubmitting(true);
        const promise = fetch('/api/billing/credit-notes', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                companyId: selectedCustomer.id,
                amount: parseFloat(amount),
                reason,
                date,
                originalInvoiceId: selectedInvoiceId || undefined,
            }),
        }).then(res => res.ok ? res.json() : res.json().then(err => Promise.reject(err.error)));

        toast.promise(promise, {
            loading: `Création de l'avoir...`,
            success: () => {
                onSuccess();
                onClose();
                return 'Avoir créé avec succès !';
            },
            error: (err) => `Erreur: ${err}`,
        }).finally(() => setIsSubmitting(false));
    };

    return (
        <Transition show={isOpen} as={Fragment}>
            <div className="fixed inset-0 z-50 flex items-center justify-center">
                <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="ease-in duration-200" leaveFrom="opacity-100" leaveTo="opacity-0">
                    <div className="absolute inset-0 bg-black/50" onClick={onClose} />
                </Transition.Child>
                <Transition.Child as={Fragment} enter="ease-out duration-300" enterFrom="opacity-0 scale-95" enterTo="opacity-100 scale-100" leave="ease-in duration-200" leaveFrom="opacity-100 scale-100" leaveTo="opacity-0 scale-95">
                    <div className="relative bg-white p-8 rounded-lg shadow-2xl w-full max-w-lg">
                        <header className="flex items-center justify-between pb-4 border-b">
                            <h2 className="text-2xl font-bold">Créer un Nouvel Avoir</h2>
                            <button onClick={onClose} className="p-1 rounded-full hover:bg-gray-100"><X className="h-6 w-6 text-gray-600" /></button>
                        </header>
                        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-gray-700">Client *</label>
                                <SearchableDropdown items={customers} selected={selectedCustomer} onChange={(item) => setSelectedCustomer(item as CustomerWithInvoices)} placeholder="Rechercher un client..." />
                            </div>
                            {selectedCustomer && (
                                <div>
                                    <label htmlFor="invoice" className="block text-sm font-medium text-gray-700">Facture d&apos;origine (Optionnel)</label>
                                    <select id="invoice" value={selectedInvoiceId} onChange={(e) => setSelectedInvoiceId(e.target.value)} className="mt-1 block w-full p-2 border border-gray-300 rounded-md bg-white">
                                        <option value="">Avoir indépendant (sans facture)</option>
                                        {selectedCustomer.invoices.map(inv => (
                                            <option key={inv.id} value={inv.id}>
                                                Facture #{inv.id.substring(0,8)} - {inv.total.toFixed(2)}{CURRENCY_LABEL} ({new Date(inv.issueDate).toLocaleDateString('fr-FR')})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="amount" className="block text-sm font-medium text-gray-700">Montant ({CURRENCY_LABEL}) *</label>
                                    <input id="amount" type="number" step="0.01" min="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md"/>
                                </div>
                                <div>
                                    <label htmlFor="date" className="block text-sm font-medium text-gray-700">Date d&apos;émission *</label>
                                    <input id="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required className="mt-1 block w-full p-2 border border-gray-300 rounded-md"/>
                                </div>
                            </div>
                            <div>
                                <label htmlFor="reason" className="block text-sm font-medium text-gray-700">Raison *</label>
                                <input id="reason" type="text" value={reason} onChange={(e) => setReason(e.target.value)} required placeholder="Ex: Geste commercial, Avoir sur retour..." className="mt-1 block w-full p-2 border border-gray-300 rounded-md"/>
                            </div>
                            <div className="flex justify-end space-x-4 pt-6">
                                <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-gray-700 bg-gray-100 rounded-md hover:bg-gray-200">Annuler</button>
                                <button type="submit" disabled={isSubmitting} className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400">
                                    {isSubmitting ? `Création...` : `Créer l'Avoir`}
                                </button>
                            </div>
                        </form>
                    </div>
                </Transition.Child>
            </div>
        </Transition>
    );
};


export default function CreditNotesPage() {
  const { user } = useAuth();
  const userRole = user?.role as Role;

  const [creditNotes, setCreditNotes] = useState<CreditNote[]>([]);
  const [loading, setLoading] = useState(true);
  // ✅ NEW: State to control modal visibility
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchCreditNotes = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/billing/credit-notes');
      if (!response.ok) throw new Error("Impossible de charger les avoirs.");
      const data = await response.json();
      setCreditNotes(data);
    } catch (error) {
      const err = error as Error;
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCreditNotes();
  }, []);

  if (loading) return <p className="p-8 text-center">Chargement des avoirs...</p>;

  return (
    <>
      <main className="p-8">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-3xl font-bold">Avoirs Clients</h1>
          {userRole && permissions.canManageCreditNotes(userRole) && (
            <button
              // ✅ MODIFIED: Button now opens the modal
              onClick={() => setIsModalOpen(true)}
              className="px-4 py-2 font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:bg-gray-400"
            >
              + Créer un Avoir
            </button>
          )}
        </div>

        {userRole === 'ACCOUNTANT' && (
          <div className="mb-4 p-3 bg-yellow-100 text-yellow-800 border border-yellow-200 rounded-md">
            Vue en lecture seule pour les comptables.
          </div>
        )}

        <div className="border rounded-lg overflow-hidden shadow-sm">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Client</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Raison</th>
                {/* ✅ NEW: Column to show invoice link */}
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Facture d&apos;Origine</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant Initial</th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase">Montant Restant</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {creditNotes.length > 0 ? (
                creditNotes.map((cn) => (
                  <tr key={cn.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{cn.company.name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{new Date(cn.createdAt).toLocaleDateString('fr-FR')}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500 truncate max-w-xs">{cn.reason}</td>
                    {/* ✅ NEW: Display invoice link or 'Sans facture' */}
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                      {cn.originalInvoiceId ? (
                        <a href={`/billing/invoices/${cn.originalInvoiceId}`} className="text-blue-600 hover:underline">
                          #{cn.originalInvoiceId.substring(0, 8)}
                        </a>
                      ) : (
                        <span className="italic text-gray-400">Sans facture</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-semibold text-gray-800">{cn.initialAmount.toFixed(2)} {CURRENCY_LABEL}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-right font-bold text-blue-600">{cn.remainingAmount.toFixed(2)} {CURRENCY_LABEL}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500"><StatusBadge status={cn.status} /></td>
                  </tr>
                ))
              ) : (
                <tr>
                  {/* ✅ MODIFIED: ColSpan updated */}
                  <td colSpan={7} className="px-6 py-10 text-center text-sm text-gray-500">Aucun avoir trouvé.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </main>

      {/* ✅ NEW: Render the modal */}
      <CreateCreditNoteModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={fetchCreditNotes}
      />
    </>
  );
}