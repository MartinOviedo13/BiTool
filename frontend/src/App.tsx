import { useState, useEffect, Suspense, lazy } from 'react';
import { Bot, X } from 'lucide-react';
import { Navbar, TabId } from './components/layout/Navbar';
import { ChatWidget } from './components/ai/ChatWidget';
import { LoginView } from './components/auth/LoginView';
import { useAuth } from './contexts/AuthContext';
import { useRealtime } from './hooks/useRealtime';

const BIWorkspaceView = lazy(() =>
  import('./components/bi/BIWorkspaceView').then((m) => ({ default: m.BIWorkspaceView }))
);
const MatrixEntryView = lazy(() =>
  import('./components/matrix/MatrixEntryView').then((m) => ({ default: m.MatrixEntryView }))
);
const ImportView = lazy(() =>
  import('./components/matrix/ImportView').then((m) => ({ default: m.ImportView }))
);
const CatalogView = lazy(() =>
  import('./components/catalog/CatalogView').then((m) => ({ default: m.CatalogView }))
);
const AIInsightsView = lazy(() =>
  import('./components/ai/AIInsightsView').then((m) => ({ default: m.AIInsightsView }))
);
const PortalHotelView = lazy(() =>
  import('./components/portal/PortalHotelView').then((m) => ({ default: m.PortalHotelView }))
);
const AuditoriaView = lazy(() =>
  import('./components/portal/AuditoriaView').then((m) => ({ default: m.AuditoriaView }))
);
const EntregasView = lazy(() =>
  import('./components/portal/EntregasView').then((m) => ({ default: m.EntregasView }))
);

const VALID_TABS_BY_ROLE: Record<string, TabId[]> = {
  admin: ['dashboard', 'matrix', 'auditoria', 'entregas', 'import', 'catalog', 'ai'],
  operario: ['matrix', 'auditoria'],
  cliente: ['portal'],
  repartidor: ['entregas', 'auditoria'],
};

function getTabFromHash(rol?: string): TabId | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim() as TabId;
  if (!raw || !rol) return null;
  const allowed = VALID_TABS_BY_ROLE[rol] || [];
  return allowed.includes(raw) ? raw : null;
}

export function App() {
  const { user, loading } = useAuth();
  const [activeTab, setActiveTab] = useState<TabId>('dashboard');
  const [chatOpen, setChatOpen] = useState(false);

  const handleTabChange = (tab: TabId) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      window.location.hash = tab;
    }
  };

  // Escucha activa global de eventos en tiempo real para todos los roles
  useRealtime();

  // Sincronizar con window.location.hash o redireccionar al tab por defecto según el rol
  useEffect(() => {
    if (!user?.rol) return;
    const hashTab = getTabFromHash(user.rol);
    if (hashTab) {
      setActiveTab(hashTab);
      return;
    }

    let defaultTab: TabId = 'dashboard';
    if (user.rol === 'cliente') {
      defaultTab = 'portal';
    } else if (user.rol === 'operario') {
      defaultTab = 'matrix';
    } else if (user.rol === 'repartidor') {
      defaultTab = 'entregas';
    } else if (user.rol === 'admin') {
      defaultTab = 'dashboard';
    }
    setActiveTab(defaultTab);
    if (typeof window !== 'undefined') {
      window.location.hash = defaultTab;
    }
  }, [user?.rol]);

  useEffect(() => {
    if (!user?.rol) return;
    const onHashChange = () => {
      const hashTab = getTabFromHash(user.rol);
      if (hashTab) {
        setActiveTab(hashTab);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [user?.rol]);

  if (loading) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-triton-navy">
        <div className="text-triton-aqua text-sm animate-pulse font-semibold">
          Verificando sesión...
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  const isAdmin = user.rol === 'admin';
  const isOperario = user.rol === 'operario';
  const isCliente = user.rol === 'cliente';
  const isRepartidor = user.rol === 'repartidor';

  return (
    <div className="app">
      <Navbar activeTab={activeTab} onTabChange={handleTabChange}>
        <main className="content animate-fade-in">
          <Suspense
            fallback={
              <div className="card p-12 text-center text-sm text-[var(--muted)] animate-pulse">
                Cargando módulo...
              </div>
            }
          >
            {/* Vistas exclusivas de clientes */}
            {isCliente && activeTab === 'portal' && <PortalHotelView />}

            {/* Vistas operativas, auditoría y logística de entregas */}
            {(isAdmin || isOperario) && activeTab === 'matrix' && <MatrixEntryView />}
            {(isAdmin || isOperario || isRepartidor) && activeTab === 'auditoria' && <AuditoriaView />}
            {(isAdmin || isRepartidor) && activeTab === 'entregas' && <EntregasView />}

            {/* Vistas administrativas & Suite BI */}
            {isAdmin && activeTab === 'dashboard' && <BIWorkspaceView />}
            {isAdmin && activeTab === 'import' && <ImportView />}
            {isAdmin && activeTab === 'catalog' && <CatalogView />}
            {isAdmin && activeTab === 'ai' && <AIInsightsView />}
          </Suspense>
        </main>

        <footer className="border-t border-[var(--border)] bg-[var(--surface)] py-4 px-6 text-xs text-[var(--muted)] mt-auto">
          <div className="max-w-[1700px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4">
            <p className="flex items-center gap-2">
              <img
                src="/logo-triton.jpg"
                alt="Tritón"
                className="w-5 h-5 rounded object-contain border border-[var(--border)]"
              />
              <span className="font-bold text-[var(--text)]">TRITÓN</span> &copy;{' '}
              {new Date().getFullYear()} &mdash; Lavadero Industrial SRL
            </p>
            <p className="text-[var(--muted)] text-[11px] sm:text-xs">
              Sistema de Gestión y Business Intelligence &bull; TRITÓN
            </p>
          </div>
        </footer>
      </Navbar>

      {isAdmin && (
        <>
          <button
            onClick={() => setChatOpen((v) => !v)}
            className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 p-3.5 rounded-full bg-gradient-to-r from-triton-teal to-triton-aqua hover:from-triton-teal-light hover:to-triton-aqua-hover text-triton-navy font-bold shadow-xl shadow-triton-aqua/25 transition-all hover:scale-105"
            aria-label="Abrir asistente de IA"
          >
            {chatOpen ? <X className="h-5 w-5" /> : <Bot className="h-5 w-5" />}
          </button>

          {chatOpen && (
            <>
              <div
                className="fixed inset-0 bg-black/60 z-40"
                onClick={() => setChatOpen(false)}
              />
              <aside className="fixed inset-0 sm:inset-y-0 sm:left-auto sm:right-0 w-full sm:max-w-md z-50 shadow-2xl animate-slide-in">
                <ChatWidget onClose={() => setChatOpen(false)} />
              </aside>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default App;
