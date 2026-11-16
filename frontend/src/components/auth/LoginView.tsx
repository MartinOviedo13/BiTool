import React, { useState } from 'react';
import { LogIn, AlertCircle, Eye, EyeOff, Sun, Moon, User, Lock } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';

const QUICK_ROLES = [
  { label: 'Administrador', user: 'admin' },
  { label: 'Operario', user: 'operario' },
  { label: 'Repartidor', user: 'repartidor' },
  { label: 'Hotel King David', user: 'kingdavid' },
];

export const LoginView: React.FC = () => {
  const { login } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(username.trim(), password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error al iniciar sesion.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <div className="ocean-glow" />

      <div className="login-brand">
        <div className="logo">
          <div className="logo-mark">
            <img src="/logo-triton.jpg" alt="Logo Tritón" />
          </div>
          <div>
            <strong>TRITÓN</strong>
            <span>Lavadero Industrial</span>
          </div>
        </div>
        <span>Plataforma BI &amp; Trazabilidad B2B</span>
      </div>

      {/* Toggle tema claro / oscuro en pantalla de login */}
      <button
        type="button"
        onClick={toggleTheme}
        title={theme === 'dark' ? 'Cambiar a Modo Claro' : 'Cambiar a Modo Oscuro'}
        className="theme-login"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-amber-400" />
        ) : (
          <Moon className="h-4 w-4" />
        )}
      </button>

      <main className="login-card">
        {/* Banner Institucional Oficial TRITÓN */}
        <div className="mb-4 rounded-xl overflow-hidden border border-[#2d4650] bg-[#0a161c] p-1">
          <img
            src="/banner-triton.png"
            alt="Tritón Lavadero Industrial"
            className="w-full h-auto rounded-lg object-cover"
          />
        </div>

        <div className="login-intro">
          <span className="status blue">
            <i className="pulse" />
            Acceso Seguro
          </span>
          <h1>Iniciar Sesión</h1>
          <p>Ingresá tus credenciales para operar en TRITÓN BI.</p>
        </div>

        <form onSubmit={handleSubmit} className="login-form">
          <label>
            Usuario
            <div className="login-input-wrap">
              <User className="w-4 h-4 shrink-0" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                placeholder="ej: admin / operario / repartidor / kingdavid"
              />
            </div>
          </label>

          <label>
            Contraseña
            <div className="login-input-wrap">
              <Lock className="w-4 h-4 shrink-0" />
              <input
                type={showPass ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                placeholder="••••••••"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                className="text-slate-400 hover:text-[#6fd3c5] transition-colors p-1"
                aria-label="Mostrar u ocultar contraseña"
              >
                {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </label>

          {error && (
            <div className="flex items-center gap-2 bg-rose-950/70 border border-rose-800 rounded-xl px-3.5 py-2.5 text-xs text-rose-300">
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || !username || !password}
            className="btn primary login-submit"
          >
            <LogIn className="h-4 w-4" />
            <span>{loading ? 'Ingresando...' : 'Ingresar al sistema'}</span>
          </button>
        </form>

        <div className="demo-roles">
          <span>Accesos rápidos por rol</span>
          <div>
            {QUICK_ROLES.map((r) => (
              <button
                key={r.user}
                type="button"
                className={username.trim().toLowerCase() === r.user ? 'active' : ''}
                onClick={() => setUsername(r.user)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </main>

      <footer>
        <span>TRITÓN &bull; Poseidón Servicio de Lavandería SRL</span>
      </footer>
    </div>
  );
};
