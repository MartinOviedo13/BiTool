import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  LayoutDashboard,
  Table2,
  Upload,
  Settings2,
  Sparkles,
  LogOut,
  ClipboardCheck,
  Building2,
  Truck,
  Menu,
  X,
  Bell,
  AlertTriangle,
  CheckCircle2,
  Check,
  Eye,
  Sun,
  Moon,
  Search,
} from 'lucide-react';
import { api } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { NotificacionOperativa } from '../../types';
import { formatNumber } from '../../utils/formatters';

export type TabId =
  | 'dashboard'
  | 'matrix'
  | 'import'
  | 'catalog'
  | 'ai'
  | 'auditoria'
  | 'portal'
  | 'entregas';

interface NavbarProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  children?: React.ReactNode;
}

const ADMIN_TABS = [
  { id: 'dashboard' as TabId, label: 'Dashboard BI', icon: LayoutDashboard },
  { id: 'matrix' as TabId, label: 'Carga Diaria', icon: Table2 },
  { id: 'auditoria' as TabId, label: 'Auditoría', icon: ClipboardCheck },
  { id: 'entregas' as TabId, label: 'Entregas', icon: Truck },
  { id: 'import' as TabId, label: 'Importar', icon: Upload },
  { id: 'catalog' as TabId, label: 'Catálogos', icon: Settings2 },
  { id: 'ai' as TabId, label: 'Asistente IA', icon: Sparkles },
];

const OPERARIO_TABS = [
  { id: 'matrix' as TabId, label: 'Carga Diaria', icon: Table2 },
  { id: 'auditoria' as TabId, label: 'Auditoría', icon: ClipboardCheck },
];

const REPARTIDOR_TABS = [
  { id: 'entregas' as TabId, label: 'Hoja de Entregas', icon: Truck },
  { id: 'auditoria' as TabId, label: 'Auditoría', icon: ClipboardCheck },
];

const CLIENTE_TABS = [
  { id: 'portal' as TabId, label: 'Portal Hotel', icon: Building2 },
];

const TAB_TITLES: Record<TabId, [string, string]> = {
  dashboard: ['Dashboard BI', 'Visión operativa y financiera en tiempo real'],
  matrix: ['Carga Diaria de Planilla', 'Ingreso de producción por hotel y prenda'],
  auditoria: ['Auditoría y Gestión de Remitos', 'Control cruzado de remitos vs. prendas procesadas en lavadero'],
  entregas: ['Hoja de Ruta & Entregas', 'Logística de entregas limpias y retiros de ropa sucia'],
  import: ['Importación desde Excel, CSV o Foto', 'Extracción clásica e IA para planillas operativas'],
  catalog: ['Catálogos & WhatsApp', 'Gestión de hoteles, prendas, personal y notificaciones'],
  ai: ['Asistente IA & Business Intelligence', 'Diagnóstico automatizado y análisis con herramientas MCP'],
  portal: ['Portal Hotel B2B', 'Carga rápida de remitos de ropa sucia y control de estado'],
};

function getInitials(name?: string): string {
  if (!name) return 'TR';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const Navbar: React.FC<NavbarProps> = ({ activeTab, onTabChange, children }) => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [quickJump, setQuickJump] = useState('');

  // Centro de Notificaciones Operativas (Admin / Repartidor / Operario)
  const [notificaciones, setNotificaciones] = useState<NotificacionOperativa[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [expandedNotifId, setExpandedNotifId] = useState<number | null>(null);
  const notifContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [notifOpen]);

  const canReceiveNotifs =
    user?.rol === 'admin' || user?.rol === 'repartidor' || user?.rol === 'operario';

  const fetchNotificaciones = useCallback(async () => {
    if (!canReceiveNotifs) return;
    try {
      const data = await api.getNotificaciones();
      setNotificaciones(Array.isArray(data) ? data : []);
    } catch {
      /* ignore transient notification errors */
    }
  }, [canReceiveNotifs]);

  useEffect(() => {
    const checkStatus = async () => {
      try {
        await api.checkHealth();
        setBackendOnline(true);
      } catch {
        setBackendOnline(false);
      }
    };
    checkStatus();
    const interval = setInterval(checkStatus, 15000);
    return () => clearInterval(interval);
  }, []);

  // Consultar notificaciones al cambiar de vista y cada 30 segundos (o inmediatamente ante evento SSE)
  useEffect(() => {
    if (!canReceiveNotifs) return;
    void fetchNotificaciones();
    const interval = setInterval(() => {
      void fetchNotificaciones();
    }, 30000);

    const onRealtime = () => {
      void fetchNotificaciones();
    };
    window.addEventListener('triton:realtime', onRealtime);

    return () => {
      clearInterval(interval);
      window.removeEventListener('triton:realtime', onRealtime);
    };
  }, [canReceiveNotifs, activeTab, fetchNotificaciones]);

  const handleMarcarLeida = async (id: number) => {
    try {
      await api.marcarNotificacionLeida(id);
      setNotificaciones((prev) =>
        prev.map((n) => (n.id === id ? { ...n, leida: true, leida_en: new Date().toISOString() } : n))
      );
    } catch (err) {
      console.error('Error marcando notificación como leída:', err);
    }
  };

  const unreadCount = notificaciones.filter((n) => !n.leida).length;

  const navItems =
    user?.rol === 'admin'
      ? ADMIN_TABS
      : user?.rol === 'operario'
      ? OPERARIO_TABS
      : user?.rol === 'repartidor'
      ? REPARTIDOR_TABS
      : CLIENTE_TABS;

  const [headerTitle, headerSubtitle] = TAB_TITLES[activeTab] || ['TRITÓN BI', 'Lavadero Industrial'];
  const displayName = user?.hotel_nombre || user?.username || 'Usuario';
  const initials = getInitials(displayName);

  const handleQuickJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const term = quickJump.trim().toLowerCase();
    if (!term) return;
    const match = navItems.find((item) => item.label.toLowerCase().includes(term) || item.id.includes(term));
    if (match) {
      onTabChange(match.id);
      setQuickJump('');
    }
  };

  return (
    <>
      {/* Backdrop móvil para Sidebar */}
      <div
        className={`sidebar-backdrop ${mobileMenuOpen ? 'show' : ''}`}
        onClick={() => setMobileMenuOpen(false)}
        aria-hidden="true"
      />

      {/* Sidebar Fijo (Figma Make Design) */}
      <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <div className="logo">
            <div className="logo-mark">
              <img src="/logo-triton.jpg" alt="Logo Tritón" />
            </div>
            <div>
              <strong>TRITÓN</strong>
              <span>{user?.rol === 'cliente' ? 'Portal B2B' : 'Lavadero Industrial'}</span>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn mobile-only"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Cerrar menú"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="nav-label">Operaciones</div>
        <nav aria-label="Menú principal">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                className={isActive ? 'active' : ''}
                onClick={() => {
                  onTabChange(item.id);
                  setMobileMenuOpen(false);
                }}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" />
                <span className="truncate">{item.label}</span>
                {item.id === 'auditoria' && unreadCount > 0 && <b>{unreadCount > 9 ? '9+' : unreadCount}</b>}
                {item.id === 'ai' && (
                  <span className="ml-auto flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-400" />
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-bottom">
          <div className="plant-card">
            <div>
              <span
                className={`status ${
                  backendOnline === true ? 'green' : backendOnline === false ? 'red' : 'gray'
                }`}
              >
                <i className={backendOnline === true ? 'pulse' : ''} />
                {backendOnline === true
                  ? 'Planta Online'
                  : backendOnline === false
                  ? 'Sin conexión'
                  : 'Conectando...'}
              </span>
              <small>
                {backendOnline === true ? 'Telemetría sincronizada' : 'Verificando servidor'}
              </small>
            </div>
            <div className="signal" aria-hidden="true">
              <i className={backendOnline === false ? 'offline' : ''} />
              <i className={backendOnline === false ? 'offline' : ''} />
              <i className={backendOnline === false ? 'offline' : ''} />
              <i className={backendOnline === false ? 'offline' : ''} />
            </div>
          </div>

          {user && (
            <button
              type="button"
              className="profile"
              onClick={logout}
              title="Cerrar sesión"
            >
              <div className="avatar">{initials}</div>
              <div>
                <strong>{displayName}</strong>
                <span>{user.rol} &bull; Salir</span>
              </div>
              <LogOut className="w-4 h-4 shrink-0 text-slate-400" />
            </button>
          )}
        </div>
      </aside>

      {/* Main Shell */}
      <div className="main-shell">
        <header className="app-header">
          <div className="header-title">
            <button
              type="button"
              className="icon-btn mobile-only"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Abrir menú de navegación"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1>{headerTitle}</h1>
              <p>{headerSubtitle}</p>
            </div>
          </div>

          <div className="header-actions">
            {navItems.length > 1 && (
              <form onSubmit={handleQuickJumpSubmit} className="global-search">
                <Search className="w-4 h-4 shrink-0" />
                <input
                  type="text"
                  value={quickJump}
                  onChange={(e) => setQuickJump(e.target.value)}
                  placeholder="Ir a sección..."
                  aria-label="Ir a sección"
                />
                <kbd>Enter</kbd>
              </form>
            )}

            {/* Toggle Modo Claro / Modo Oscuro */}
            <button
              type="button"
              onClick={toggleTheme}
              title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              aria-label={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
              className="icon-btn"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-amber-400" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            {/* Centro de Notificaciones Operativas */}
            {canReceiveNotifs && (
              <div className="relative" ref={notifContainerRef}>
                <button
                  type="button"
                  onClick={() => {
                    setNotifOpen((v) => !v);
                    void fetchNotificaciones();
                  }}
                  title="Centro de Notificaciones Operativas"
                  aria-label="Notificaciones Operativas"
                  className="icon-btn notification"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && <i className="notif-dot" />}
                </button>

                {notifOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs sm:hidden"
                      onClick={() => setNotifOpen(false)}
                      aria-hidden="true"
                    />

                    <div className="fixed inset-x-3 top-16 mt-1 max-w-lg mx-auto sm:absolute sm:inset-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[420px] sm:max-w-none sm:mx-0 max-h-[80dvh] overflow-y-auto bg-triton-navy border border-triton-slate/60 rounded-2xl shadow-2xl z-50 divide-y divide-triton-slate/50 animate-fade-in">
                      <div className="p-3.5 bg-triton-deep flex items-center justify-between sticky top-0 z-10 border-b border-triton-slate/50">
                        <div>
                          <h4 className="text-xs font-black text-white uppercase tracking-wider">
                            Notificaciones Operativas
                          </h4>
                          <p className="text-[10px] text-slate-300">
                            {unreadCount > 0
                              ? `${unreadCount} sin leer (${user?.rol})`
                              : 'Todas las notificaciones al día'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setNotifOpen(false)}
                          className="p-1.5 text-slate-400 hover:text-white rounded-lg"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {notificaciones.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-400">
                          No hay notificaciones operativas registradas.
                        </div>
                      ) : (
                        <div className="divide-y divide-triton-slate/40">
                          {notificaciones.map((n) => {
                            const isExpanded = expandedNotifId === n.id;
                            const hora = new Date(n.created_at).toLocaleTimeString('es-AR', {
                              hour: '2-digit',
                              minute: '2-digit',
                            });
                            return (
                              <div
                                key={n.id}
                                className={`p-3.5 text-xs transition-colors ${
                                  !n.leida ? 'bg-triton-deep/40' : 'bg-transparent opacity-75'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-start gap-2">
                                    {n.severidad === 'warning' ? (
                                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                                    ) : n.severidad === 'success' ? (
                                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                    ) : (
                                      <Truck className="w-4 h-4 text-triton-aqua shrink-0 mt-0.5" />
                                    )}
                                    <div>
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="font-black text-white">{n.titulo}</span>
                                        <span className="text-[10px] text-slate-400 font-mono">
                                          {hora} hs
                                        </span>
                                      </div>
                                      <p className="text-slate-300 mt-1 leading-relaxed">{n.mensaje}</p>
                                    </div>
                                  </div>
                                </div>

                                <div className="flex items-center justify-end gap-2 mt-2.5 flex-wrap">
                                  {n.muestra_datos && n.muestra_datos.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedNotifId(isExpanded ? null : n.id)
                                      }
                                      className="px-2.5 py-1.5 rounded-lg bg-triton-deep hover:bg-triton-slate/50 text-triton-aqua border border-triton-teal/40 text-[10px] font-bold flex items-center gap-1"
                                    >
                                      <Eye className="w-3 h-3" />
                                      <span>
                                        {isExpanded ? 'Ocultar Muestra' : 'Ver Muestra Procesada'}
                                      </span>
                                    </button>
                                  )}

                                  {!n.leida && (
                                    <button
                                      type="button"
                                      onClick={() => void handleMarcarLeida(n.id)}
                                      className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold flex items-center gap-1"
                                    >
                                      <Check className="w-3 h-3" />
                                      <span>Marcar leída</span>
                                    </button>
                                  )}
                                </div>

                                {isExpanded && n.muestra_datos && n.muestra_datos.length > 0 && (
                                  <div className="mt-2.5 rounded-xl border border-triton-slate/50 bg-triton-deep/80 overflow-x-auto">
                                    <table className="w-full text-left text-[11px]">
                                      <thead className="bg-triton-navy text-slate-400 uppercase text-[9px] border-b border-triton-slate/50">
                                        <tr>
                                          <th className="px-2.5 py-1.5">Ítem</th>
                                          <th className="px-2 py-1.5 text-right">Remito</th>
                                          <th className="px-2 py-1.5 text-right text-triton-aqua">Procesado</th>
                                          <th className="px-2.5 py-1.5 text-right">Dif.</th>
                                        </tr>
                                      </thead>
                                      <tbody className="divide-y divide-triton-slate/40">
                                        {n.muestra_datos.map((m) => (
                                          <tr key={m.item_id}>
                                            <td className="px-2.5 py-1 font-semibold text-white">
                                              {m.item_nombre}
                                            </td>
                                            <td className="px-2 py-1 text-right text-slate-300">
                                              {formatNumber(m.cant_remito)}
                                            </td>
                                            <td className="px-2 py-1 text-right font-bold text-triton-aqua">
                                              {formatNumber(m.cant_procesada_prendas)}
                                            </td>
                                            <td className="px-2.5 py-1 text-right font-bold">
                                              {m.diferencia === 0 ? (
                                                <span className="text-emerald-400">0</span>
                                              ) : m.diferencia > 0 ? (
                                                <span className="text-amber-400">+{m.diferencia}</span>
                                              ) : (
                                                <span className="text-rose-400">{m.diferencia}</span>
                                              )}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="header-avatar" title={`${displayName} (${user?.rol || ''})`}>
              {initials}
            </div>

            <button
              type="button"
              onClick={logout}
              title="Cerrar sesión"
              aria-label="Cerrar sesión"
              className="icon-btn"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Barra rápida táctil en Mobile (< 860px) cuando hay múltiples pestañas */}
        {navItems.length > 1 && (
          <nav
            aria-label="Navegación rápida móvil"
            className="mobile-quick-strip items-center gap-1.5 overflow-x-auto px-3 py-2 no-scrollbar border-b border-[var(--border)] bg-[var(--surface)]"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold shrink-0 transition-all ${
                    isActive
                      ? 'bg-[var(--aqua)] text-[#052b2a]'
                      : 'bg-[var(--surface-2)] text-[var(--muted)] border border-[var(--border)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        )}

        {children}
      </div>
    </>
  );
};
