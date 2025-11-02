// src/components/Sidebar.tsx
"use client";

import { useState, Fragment } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Transition } from '@headlessui/react';
import {
  LayoutDashboard, Store, ShoppingCart, Truck, Warehouse, Wallet,
  Settings, Users, FileText, Undo2, ClipboardCheck, ArrowRightLeft,
  Building, Box, Layers, ClipboardList, Wrench, LineChart,
  ChevronsLeft, ChevronsRight, ChevronDown, ChevronUp, X, BarChart, GanttChartSquare, UserCog
} from 'lucide-react';
import { useAuth } from '@/hooks/use-auth';
import * as permissions from '@/lib/permissions';
import { Role } from '@prisma/client';

interface NavLink {
  href: string;
  label: string;
  icon: React.ElementType;
}

interface NavSection {
  title?: string;
  icon: React.ElementType;
  href?: string;
  label: string;
  subLinks?: NavLink[];
  isVisible: (role: Role) => boolean;
}

// --- ✅ NEW, RESTRUCTURED NAVIGATION ---
const navSections: NavSection[] = [
  { href: '/', label: 'Tableau de bord', icon: LayoutDashboard, isVisible: () => true },
  { href: '/pos', label: 'Point de Vente', icon: Store, isVisible: (role) => permissions.canManageCashRegisterSession(role) },
  {
    label: 'Ventes', icon: ShoppingCart, isVisible: (role) => permissions.canViewBilling(role),
    subLinks: [
      { href: '/sales/orders', label: 'Commandes', icon: ShoppingCart },
      { href: '/customers', label: 'Clients', icon: Users },
      { href: '/billing/invoices', label: 'Factures de Vente', icon: FileText },
      { href: '/billing/payments', label: 'Paiements Reçus', icon: Wallet },
      { href: '/returns', label: 'Retours & Avoirs', icon: Undo2 },
      { href: '/billing/reconciliation', label: 'Rapprochement Client', icon: ClipboardCheck },
      { href: '/reports/sales', label: 'Rapport des Ventes', icon: BarChart },
    ],
  },
  {
    label: 'Achats', icon: Truck, isVisible: (role) => permissions.canViewWarehouse(role),
    subLinks: [
      { href: '/purchasing/invoices', label: 'Factures Fournisseur', icon: FileText },
      { href: '/suppliers', label: 'Fournisseurs', icon: Building },
      { href: '/purchasing/payments', label: 'Paiements Émis', icon: ArrowRightLeft },
      { href: '/purchasing/reconciliation', label: 'Rapprochement Fournisseur', icon: ClipboardCheck },
      { href: '/reports/purchasing-forecast', label: 'Prévisionnel d\'Achats', icon: GanttChartSquare },
    ],
  },
  {
    label: 'Inventaire', icon: Warehouse, isVisible: (role) => permissions.canViewWarehouse(role),
    subLinks: [
        { href: '/products', label: 'Produits (Catalogue)', icon: Box },
        { href: '/products/groups', label: 'Groupes de Produits', icon: Layers },
        { href: '/inventory', label: 'Niveaux de Stock', icon: Warehouse },
        { href: '/inventory/batches', label: 'Lots de Stock', icon: ClipboardList },
        { href: '/inventory/adjust', label: 'Ajustements', icon: Wrench },
        { href: '/inventory/audit', label: 'Audit de Stock', icon: GanttChartSquare },
    ]
  },
  {
    label: 'Gestion de Caisse', icon: Wallet, isVisible: (role) => permissions.canViewCashRegisters(role),
    subLinks: [
      { href: '/cash-registers', label: 'Caisses', icon: Wallet },
      { href: '/cash-registers/history', label: 'Historique des Sessions', icon: LineChart },
      { href: '/pos-reports/cash-statement', label: 'Relevé de Session (Z)', icon: FileText },
      { href: '/pos-reports/expense-statement', label: 'Relevé de Dépenses', icon: ClipboardList },
    ],
  },
  {
    label: 'Paramètres', icon: Settings, isVisible: (role) => permissions.canViewUsers(role),
    subLinks: [
      { href: '/users', label: 'Utilisateurs & Rôles', icon: UserCog },
    ],
  },
];

interface SidebarProps {
  isMobileOpen: boolean;
  setMobileOpen: (isOpen: boolean) => void;
}

export default function Sidebar({ isMobileOpen, setMobileOpen }: SidebarProps) {
  const pathname = usePathname();
  const { user } = useAuth();
  const userRole = user?.role as Role;

  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>(() => {
    // Automatically open the section that contains the active link on initial load.
    const activeSection = navSections.find(section => section.subLinks?.some(link => pathname.startsWith(link.href)));
    return activeSection ? { [activeSection.label]: true } : { 'Ventes': true };
  });

  const toggleSection = (label: string) => {
    setOpenSections(prev => ({ ...prev, [label]: !prev[label] }));
  };

  if (!userRole) {
    return null;
  }
  
  const filteredNavSections = navSections.filter(section => section.isVisible(userRole));

  const SidebarContent = () => (
    <div className={`bg-gray-800 text-white flex flex-col h-full transition-all duration-300 ${isCollapsed ? 'w-20' : 'w-64'}`}>
      <div className={`h-16 flex items-center border-b border-gray-700 ${isCollapsed ? 'justify-center' : 'justify-between px-4'}`}>
        <div className="flex items-center justify-center">
          <Truck className={`w-8 h-8 text-blue-400 transition-transform duration-300 ${isCollapsed ? 'transform scale-110' : 'mr-2'}`} />
          {!isCollapsed && ( <span className="text-2xl font-bold">WoodTrade</span> )}
        </div>
        <button onClick={() => setMobileOpen(false)} className="lg:hidden p-2 -mr-2">
            <X className="h-6 w-6"/>
        </button>
      </div>
      
      <nav className="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        {filteredNavSections.map((section) => (
          <div key={section.label}>
            {section.subLinks ? (
              <>
                <button 
                  onClick={() => toggleSection(section.label)} 
                  className={`group w-full flex items-center justify-between px-3 py-2.5 rounded-lg transition-colors ${isCollapsed ? 'justify-center' : ''} ${section.subLinks.some(link => pathname.startsWith(link.href)) ? 'bg-gray-700 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'}`}
                >
                  <div className="flex items-center space-x-3">
                    <section.icon className="h-5 w-5" />
                    {!isCollapsed && <span>{section.label}</span>}
                  </div>
                  {!isCollapsed && ( openSections[section.label] ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" /> )}
                  {isCollapsed && ( <span className="absolute left-full ml-4 w-auto p-2 min-w-max rounded-md shadow-md text-white bg-gray-900 text-xs font-bold transition-all duration-100 scale-0 group-hover:scale-100 origin-left">{section.label}</span> )}
                </button>
                {(!isCollapsed && openSections[section.label]) && (
                  <div className="pl-6 pt-1 pb-1 space-y-1">
                    {section.subLinks.map((link) => {
                      const isActive = pathname === link.href;
                      return (
                        <Link key={link.href} href={link.href} className={`group flex items-center space-x-3 px-3 py-2 rounded-lg transition-colors text-sm ${isActive ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-gray-700 hover:text-white'}`}>
                          <link.icon className="h-4 w-4" />
                          <span>{link.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <Link 
                href={section.href!}
                className={`group relative flex items-center space-x-3 px-3 py-2.5 rounded-lg transition-colors ${pathname === section.href ? 'bg-blue-600 text-white' : 'text-gray-300 hover:bg-gray-700 hover:text-white'} ${isCollapsed ? 'justify-center' : ''}`}
              >
                <section.icon className="h-5 w-5" />
                {!isCollapsed && <span>{section.label}</span>}
                {isCollapsed && ( <span className="absolute left-full ml-4 w-auto p-2 min-w-max rounded-md shadow-md text-white bg-gray-900 text-xs font-bold transition-all duration-100 scale-0 group-hover:scale-100 origin-left">{section.label}</span> )}
              </Link>
            )}
          </div>
        ))}
      </nav>
      
      <div className="p-2 border-t border-gray-700">
        <button onClick={() => setIsCollapsed(!isCollapsed)} className={`w-full flex items-center p-3 rounded-lg text-gray-300 hover:bg-gray-700 hover:text-white ${isCollapsed ? 'justify-center' : 'justify-start'}`}>
          {isCollapsed ? <ChevronsRight className="h-6 w-6" /> : <ChevronsLeft className="h-6 w-6 mr-2" />}
          {!isCollapsed && <span>Collapse</span>}
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex flex-shrink-0">
        <SidebarContent />
      </aside>
      <Transition show={isMobileOpen} as={Fragment}>
        <div className="fixed inset-0 flex z-40 lg:hidden" role="dialog" aria-modal="true">
          <Transition.Child as={Fragment} enter="transition-opacity ease-linear duration-300" enterFrom="opacity-0" enterTo="opacity-100" leave="transition-opacity ease-linear duration-300" leaveFrom="opacity-100" leaveTo="opacity-0">
            <div className="fixed inset-0 bg-black bg-opacity-60" onClick={() => setMobileOpen(false)} />
          </Transition.Child>
          <Transition.Child as={Fragment} enter="transition ease-in-out duration-300 transform" enterFrom="-translate-x-full" enterTo="translate-x-0" leave="transition ease-in-out duration-300 transform" leaveFrom="translate-x-0" leaveTo="-translate-x-full">
            <div className="relative flex-1 flex flex-col max-w-xs w-full">
              <SidebarContent />
            </div>
          </Transition.Child>
        </div>
      </Transition>
    </>
  );
}