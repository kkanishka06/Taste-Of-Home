/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { setAuthToken } from './api/client';
import { AdminDashboardView } from './components/AdminDashboardView';
import { AuthModal } from './components/AuthModal';
import { ChefPortalView } from './components/ChefPortalView';
import { CravingsView } from './components/CravingsView';
import { MarketplaceView } from './components/MarketplaceView';
import { SubscriptionsView } from './components/SubscriptionsView';
import type { AuthUser } from './types/app';

type NavTab = 'marketplace' | 'subscriptions' | 'cravings' | 'chef' | 'admin';

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('marketplace');
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialMode, setAuthInitialMode] = useState<
    'login' | 'register' | 'admin'
  >('login');

  function selectTab(tab: NavTab) {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  }

  function openAuthModal(mode: 'login' | 'register' | 'admin' = 'login') {
    setAuthInitialMode(mode);
    setAuthModalOpen(true);
  }

  function handleAuthenticated(user: AuthUser) {
    setCurrentUser(user);
    if (user.role === 'chef') {
      selectTab('chef');
    } else if (user.role === 'admin') {
      selectTab('admin');
    }
  }

  function handleSignOut() {
    setAuthToken(null);
    setCurrentUser(null);
    if (activeTab === 'admin' || activeTab === 'chef') {
      selectTab('marketplace');
    }
  }

  const navItems: Array<{ id: NavTab; label: string }> = [
    { id: 'marketplace', label: 'Marketplace' },
    { id: 'subscriptions', label: 'Subscriptions' },
    { id: 'cravings', label: 'Cravings' },
    { id: 'chef', label: 'Chef Portal' },
    { id: 'admin', label: 'Admin & ML' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF7F2] text-[#1C1814]">
      <header className="sticky top-0 z-40 border-b border-[#E7E0D6] bg-[#FAF7F2]/95 backdrop-blur-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          {/* Left Zone: Brand Wordmark */}
          <button
            type="button"
            onClick={() => selectTab('marketplace')}
            className="flex items-baseline gap-2.5 text-left shrink-0 cursor-pointer"
          >
            <span className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1C1814]">
              Taste of Home
            </span>
            <span className="hidden sm:inline font-mono text-[11px] uppercase tracking-widest text-[#C45D30]">
              Indore
            </span>
          </button>

          {/* Center Zone: Single-line Navigation */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-6"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`whitespace-nowrap text-sm font-medium py-1 border-b-2 transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[#C45D30] text-[#1C1814]'
                      : 'border-transparent text-[#6B6257] hover:text-[#1C1814]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Right Zone: Single Primary Action */}
          <div className="flex items-center gap-3 shrink-0">
            {currentUser ? (
              <div className="flex items-center gap-3">
                <span className="hidden sm:inline text-xs text-[#6B6257] whitespace-nowrap">
                  {currentUser.full_name} ·{' '}
                  <span className="uppercase font-mono text-[11px] text-[#C45D30]">
                    {currentUser.role}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="whitespace-nowrap px-4 py-2 text-xs font-medium rounded-md border border-[#E7E0D6] bg-white text-[#1C1814] hover:border-[#C45D30] transition-colors cursor-pointer"
                >
                  Sign Out
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="whitespace-nowrap px-4 py-2 text-xs font-semibold rounded-md bg-[#C45D30] text-white hover:bg-[#AE4E24] transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Strip */}
        <div className="md:hidden border-t border-[#E7E0D6] bg-white overflow-x-auto">
          <div className="flex items-center justify-between gap-2.5 px-3 py-2">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className={`whitespace-nowrap text-xs font-medium py-1 border-b-2 ${
                    isActive
                      ? 'border-[#C45D30] text-[#1C1814]'
                      : 'border-transparent text-[#6B6257]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {activeTab === 'marketplace' && (
          <MarketplaceView
            currentUser={currentUser}
            onRequireSignIn={() => openAuthModal('login')}
            onNavigateTab={(tab) => selectTab(tab)}
          />
        )}

        {activeTab === 'subscriptions' && (
          <SubscriptionsView
            currentUser={currentUser}
            onRequireSignIn={() => openAuthModal('login')}
          />
        )}

        {activeTab === 'cravings' && (
          <CravingsView
            currentUser={currentUser}
            onRequireSignIn={() => openAuthModal('login')}
          />
        )}

        {activeTab === 'chef' && (
          <ChefPortalView
            currentUser={currentUser}
            onRequireSignIn={() => openAuthModal('login')}
          />
        )}

        {activeTab === 'admin' && (
          <AdminDashboardView
            currentUser={currentUser}
            onRequireAdminSignIn={() => openAuthModal('admin')}
          />
        )}
      </main>

      <footer className="border-t border-[#E7E0D6] bg-[#F4EFE6] mt-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B6257]">
          <div className="space-y-1">
            <p className="font-serif text-sm font-semibold text-[#1C1814]">
              Taste of Home 2.0 — Ghar Se Door, Ghar Jaisa Swaad
            </p>
            <p>
              Women-led regional home-cooked food marketplace & 15-stage MLOps engine ·
              Indore, Madhya Pradesh
            </p>
          </div>
          <div className="font-mono text-[11px] text-[#6B6257]">
            Synthetic demand seed + demo kitchens clearly labeled · Zero fabricated ratings
          </div>
        </div>
      </footer>

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authInitialMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}
