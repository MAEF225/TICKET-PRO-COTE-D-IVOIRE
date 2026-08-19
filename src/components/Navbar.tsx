import React from 'react';
import {
  Ticket,
  User,
  ScanLine,
  Plus,
  History,
  LayoutDashboard,
  Database,
  Activity,
} from 'lucide-react';
import { ActiveTab, Organizer } from '../types';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  organizer: Organizer;
  isLoggedIn: boolean;
  onLogout: () => void;
  onOpenSupabaseModal: () => void;
  onOpenHealthModal?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  organizer,
  isLoggedIn,
  onLogout,
  onOpenSupabaseModal,
  onOpenHealthModal,
}) => {
  const isAgent = organizer.role === 'scanner_agent';

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 py-3 shadow-xs">
      <div className="max-w-4xl mx-auto flex items-center justify-between">
        {/* Brand Logo */}
        <button
          onClick={() => isLoggedIn && setActiveTab(isAgent ? 'scanner' : 'dashboard')}
          className="flex items-center gap-2.5 text-left focus:outline-none group cursor-pointer"
        >
          <div className="w-9 h-9 bg-orange-600 rounded-xl flex items-center justify-center shadow-xs text-white group-hover:bg-orange-700 transition-all">
            <Ticket className="w-5 h-5 stroke-[2.5]" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="font-heading font-black text-lg text-slate-900 tracking-tight">
                TK PRO <span className="text-orange-600">CI</span>
              </span>
            </div>
          </div>
        </button>

        {/* Desktop Navigation Links based on Role */}
        {isLoggedIn && (
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/80 p-1 rounded-xl border border-slate-200">
            {/* ORGANIZER NAVIGATION */}
            {!isAgent ? (
              <>
                <button
                  id="nav-tab-home"
                  onClick={() => setActiveTab('dashboard')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'dashboard'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  <span>Accueil</span>
                </button>

                <button
                  id="nav-tab-events"
                  onClick={() => setActiveTab('my-events')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'my-events'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Ticket className="w-3.5 h-3.5" />
                  <span>Événements</span>
                </button>

                <button
                  id="nav-tab-create"
                  onClick={() => setActiveTab('create-event')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'create-event'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Créer</span>
                </button>

                <button
                  id="nav-tab-revenue"
                  onClick={() => setActiveTab('revenue')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'revenue'
                      ? 'bg-white text-emerald-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <span>💰 Revenus</span>
                </button>

                <button
                  id="nav-tab-profile"
                  onClick={() => setActiveTab('profile')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'profile'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Profil</span>
                </button>
              </>
            ) : (
              /* AGENT NAVIGATION */
              <>
                <button
                  id="nav-tab-scanner"
                  onClick={() => setActiveTab('scanner')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'scanner'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  <span>Scanner</span>
                </button>

                <button
                  id="nav-tab-history"
                  onClick={() => setActiveTab('history')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'history'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Historique</span>
                </button>

                <button
                  id="nav-tab-agent-profile"
                  onClick={() => setActiveTab('profile')}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    activeTab === 'profile'
                      ? 'bg-white text-orange-600 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Profil</span>
                </button>
              </>
            )}
          </nav>
        )}

        {/* Right side controls */}
        <div className="flex items-center gap-2">
          {/* Health & Reliability Button */}
          {onOpenHealthModal && (
            <button
              id="nav-btn-health"
              onClick={onOpenHealthModal}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="Système de Fiabilité & Monitoring"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Santé Système</span>
            </button>
          )}

          {isLoggedIn ? (
            <>
              {/* Quick Profile / Avatar */}
              <button
                id="nav-profile-btn"
                onClick={() => setActiveTab('profile')}
                className="flex items-center gap-2 p-1 rounded-xl bg-white border border-slate-200 hover:border-orange-300 transition-colors cursor-pointer shadow-xs"
                title="Mon profil"
              >
                <img
                  src={
                    organizer.avatarUrl ||
                    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100'
                  }
                  alt={organizer.name}
                  className="w-7 h-7 rounded-lg object-cover"
                />
              </button>

              {/* One-click Logout button */}
              <button
                id="nav-btn-logout"
                onClick={onLogout}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-rose-50 text-slate-600 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                title="Se déconnecter"
              >
                <span>Déconnexion</span>
              </button>
            </>
          ) : (
            <button
              id="nav-btn-login"
              onClick={() => setActiveTab('login')}
              className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span>Connexion</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
