import React from 'react';
import { LayoutDashboard, Ticket, Plus, ScanLine, History, User } from 'lucide-react';
import { ActiveTab, UserRole } from '../types';

interface BottomNavProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  role?: UserRole;
}

export const BottomNav: React.FC<BottomNavProps> = ({ activeTab, setActiveTab, role }) => {
  const isAgent = role === 'scanner_agent';

  // AGENT MOBILE NAV
  if (isAgent) {
    return (
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 px-4 py-2 shadow-lg">
        <div className="grid grid-cols-3 max-w-sm mx-auto">
          {/* 1. Scanner */}
          <button
            id="mobile-nav-scanner"
            onClick={() => setActiveTab('scanner')}
            className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'scanner'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <ScanLine className="w-5 h-5" />
            <span className="text-[10px]">Scanner</span>
          </button>

          {/* 2. Historique */}
          <button
            id="mobile-nav-history"
            onClick={() => setActiveTab('history')}
            className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'history'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <History className="w-5 h-5" />
            <span className="text-[10px]">Historique</span>
          </button>

          {/* 3. Profil */}
          <button
            id="mobile-nav-agent-profile"
            onClick={() => setActiveTab('profile')}
            className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
              activeTab === 'profile'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px]">Profil</span>
          </button>
        </div>
      </nav>
    );
  }

  // ORGANIZER MOBILE NAV
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 px-3 py-2 shadow-lg">
      <div className="grid grid-cols-4 max-w-md mx-auto">
        {/* 1. Accueil */}
        <button
          id="mobile-nav-home"
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
            activeTab === 'dashboard'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px]">Accueil</span>
        </button>

        {/* 2. Événements */}
        <button
          id="mobile-nav-events"
          onClick={() => setActiveTab('my-events')}
          className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
            activeTab === 'my-events'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <Ticket className="w-5 h-5" />
          <span className="text-[10px]">Événements</span>
        </button>

        {/* 3. Créer */}
        <button
          id="mobile-nav-create"
          onClick={() => setActiveTab('create-event')}
          className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
            activeTab === 'create-event'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span className="text-[10px]">Créer</span>
        </button>

        {/* 4. Profil */}
        <button
          id="mobile-nav-profile"
          onClick={() => setActiveTab('profile')}
          className={`flex flex-col items-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer ${
            activeTab === 'profile'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px]">Profil</span>
        </button>
      </div>
    </nav>
  );
};
