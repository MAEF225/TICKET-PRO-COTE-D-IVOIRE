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
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 px-4 pt-2 pb-[calc(0.6rem+env(safe-area-inset-bottom,0px))] shadow-lg select-none touch-manipulation">
        <div className="grid grid-cols-3 max-w-sm mx-auto">
          {/* 1. Scanner */}
          <button
            id="mobile-nav-scanner"
            type="button"
            onClick={() => setActiveTab('scanner')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
              activeTab === 'scanner'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <ScanLine className="w-5 h-5" />
            <span className="text-[10px] tracking-tight">Scanner</span>
          </button>

          {/* 2. Historique */}
          <button
            id="mobile-nav-history"
            type="button"
            onClick={() => setActiveTab('history')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
              activeTab === 'history'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <History className="w-5 h-5" />
            <span className="text-[10px] tracking-tight">Historique</span>
          </button>

          {/* 3. Profil */}
          <button
            id="mobile-nav-agent-profile"
            type="button"
            onClick={() => setActiveTab('profile')}
            className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
              activeTab === 'profile'
                ? 'text-orange-600 font-extrabold'
                : 'text-slate-500 hover:text-slate-900 font-medium'
            }`}
          >
            <User className="w-5 h-5" />
            <span className="text-[10px] tracking-tight">Profil</span>
          </button>
        </div>
      </nav>
    );
  }

  // ORGANIZER MOBILE NAV
  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-xl border-t border-slate-200 px-3 pt-2 pb-[calc(0.6rem+env(safe-area-inset-bottom,0px))] shadow-lg select-none touch-manipulation">
      <div className="grid grid-cols-4 max-w-md mx-auto">
        {/* 1. Accueil */}
        <button
          id="mobile-nav-home"
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
            activeTab === 'dashboard'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] tracking-tight">Accueil</span>
        </button>

        {/* 2. Événements */}
        <button
          id="mobile-nav-events"
          type="button"
          onClick={() => setActiveTab('my-events')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
            activeTab === 'my-events'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <Ticket className="w-5 h-5" />
          <span className="text-[10px] tracking-tight">Événements</span>
        </button>

        {/* 3. Créer */}
        <button
          id="mobile-nav-create"
          type="button"
          onClick={() => setActiveTab('create-event')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
            activeTab === 'create-event'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <Plus className="w-5 h-5 stroke-[2.5]" />
          <span className="text-[10px] tracking-tight">Créer</span>
        </button>

        {/* 4. Profil */}
        <button
          id="mobile-nav-profile"
          type="button"
          onClick={() => setActiveTab('profile')}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-1 p-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
            activeTab === 'profile'
              ? 'text-orange-600 font-extrabold'
              : 'text-slate-500 hover:text-slate-900 font-medium'
          }`}
        >
          <User className="w-5 h-5" />
          <span className="text-[10px] tracking-tight">Profil</span>
        </button>
      </div>
    </nav>
  );
};
