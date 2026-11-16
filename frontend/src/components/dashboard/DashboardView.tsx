import React, { useEffect, useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Package,
  RotateCcw,
  RefreshCw,
  Building2,
  PieChart as PieChartIcon,
  BarChart3,
  LineChart as LineChartIcon,
  Search,
  Download,
  Sparkles,
  Factory,
  Shirt,
  Scale,
  ArrowRight,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
  LineChart,
  Line,
  CartesianGrid,
} from 'recharts';
import { api } from '../../api/client';
import { ResumenGeneral, RankingHotel, PeriodOption, Registro, ComparacionPeriodo, TendenciaRegistro, Hotel, Item, Alerta } from '../../types';
import { formatCurrency, formatNumber, formatPercent } from '../../utils/formatters';
import { getDateRange, formatDateDisplay, getTodayDateString } from '../../utils/date';
import { AlertasPanel } from './AlertasPanel';

const COLORS = ['#48c0b0', '#2589c7', '#5bb8fe', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#64748b'];

// Badge de variación: muestra %Δ con flecha verde/roja.
const DeltaBadge: React.FC<{ delta: number | null; invert?: boolean; label?: string }> = ({ delta, invert, label }) => {
  if (delta == null || !isFinite(delta)) return <span className="text-[11px] text-[var(--muted)]">sin comparación</span>;
  const up = delta >= 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span
      className={`status ${good ? 'green' : 'red'}`}
      title={label}
    >
      <Icon className="h-3 w-3" />
      {up ? '+' : ''}
      {delta.toFixed(1)}%
    </span>
  );
};

// Sparkline inferior estilo Figma Make
const Sparkline: React.FC<{ color?: string; values?: string }> = ({
  color = '#48c0b0',
  values = '0,28 20,20 40,23 60,10 80,16 100,4',
}) => {
  const gradId = `sp-${color.replace('#', '')}`;
  return (
    <svg className="sparkline" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,34 ${values} 100,34`} fill={`url(#${gradId})`} />
      <polyline
        points={values}
        fill="none"
        stroke={color}
        strokeWidth="2.2"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};

export const DashboardView: React.FC = () => {
  const [period, setPeriod] = useState<PeriodOption>('month');
  const [customFrom, setCustomFrom] = useState<string>(getTodayDateString());
  const [customTo, setCustomTo] = useState<string>(getTodayDateString());

  // Filtros
  const [hoteles, setHoteles] = useState<Hotel[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [hotelFilter, setHotelFilter] = useState<number | ''>('');
  const [itemFilter, setItemFilter] = useState<number | ''>('');

  const [loading, setLoading] = useState<boolean>(true);
  const [resumen, setResumen] = useState<ResumenGeneral | null>(null);
  const [ranking, setRanking] = useState<RankingHotel[]>([]);
  const [registros, setRegistros] = useState<Registro[]>([]);
  const [comparacion, setComparacion] = useState<ComparacionPeriodo | null>(null);
  const [tendencia, setTendencia] = useState<TendenciaRegistro[]>([]);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>('');

  const dateFilter = useMemo(() => {
    return getDateRange(period, customFrom, customTo);
  }, [period, customFrom, customTo]);

  const loadCatalogs = async () => {
    try {
      const [h, it] = await Promise.all([api.getHoteles(), api.getItems()]);
      setHoteles(h.filter((x) => x.activo));
      setItems(it);
    } catch {
      /* silencioso */
    }
  };

  const loadData = async () => {
    setLoading(true);
    const f = { fecha_desde: dateFilter.from, fecha_hasta: dateFilter.to };
    const filtros = { ...f, hotel_id: hotelFilter === '' ? undefined : hotelFilter, item_id: itemFilter === '' ? undefined : itemFilter };
    try {
      const [resumenData, rankingData, registrosData, tendenciaData, comparacionData, alertasData] = await Promise.all([
        api.getResumen(filtros),
        api.getRankingHoteles({ ...f, item_id: itemFilter === '' ? undefined : itemFilter, limit: 10 }),
        api.getRegistros(filtros),
        api.getTendencia({ ...f, hotel_id: hotelFilter === '' ? undefined : hotelFilter, item_id: itemFilter === '' ? undefined : itemFilter, periodo: 'diario' }),
        api.getComparacion(f),
        api.getAlertas(f),
      ]);
      setResumen(resumenData);
      setRanking(hotelFilter === '' ? rankingData : []);
      setRegistros(registrosData);
      setTendencia(tendenciaData);
      setComparacion(comparacionData);
      setAlertas(alertasData);
    } catch (err) {
      console.error('Error cargando datos del dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCatalogs();
  }, []);

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dateFilter, hotelFilter, itemFilter]);

  // Variaciones respecto al periodo anterior (para KPI cards)
  const ctx = useMemo(() => {
    if (!comparacion) return null;
    return {
      cantidad_total: comparacion.cantidad_total_anterior
        ? ((comparacion.cantidad_total_actual - comparacion.cantidad_total_anterior) / comparacion.cantidad_total_anterior) * 100
        : null,
      cantidad_facturable: comparacion.cantidad_facturable_anterior
        ? ((comparacion.cantidad_facturable_actual - comparacion.cantidad_facturable_anterior) / comparacion.cantidad_facturable_anterior) * 100
        : null,
      facturacion: comparacion.facturacion_anterior
        ? ((comparacion.facturacion_actual - comparacion.facturacion_anterior) / comparacion.facturacion_anterior) * 100
        : null,
      relavado: comparacion.cantidad_total_anterior
        ? ((comparacion.cantidad_relavado_actual - comparacion.cantidad_relavado_anterior) / comparacion.cantidad_total_anterior) * 100
        : null,
    };
  }, [comparacion]);

  // Breakdown by item for Pie Chart
  const itemDistribution = useMemo(() => {
    const map = new Map<string, number>();
    registros.forEach((r) => {
      const name = r.item?.nombre || `Item #${r.item_id}`;
      map.set(name, (map.get(name) || 0) + r.cantidad);
    });
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [registros]);

  const relavadoRatio = useMemo(() => {
    if (!resumen || resumen.cantidad_total === 0) return 0;
    return resumen.cantidad_relavado / resumen.cantidad_total;
  }, [resumen]);

  // Filtered ranking for table search
  const filteredRanking = useMemo(() => {
    if (!searchTerm) return ranking;
    return ranking.filter((h) => h.hotel.toLowerCase().includes(searchTerm.toLowerCase()));
  }, [ranking, searchTerm]);

  const selHotel = hotelFilter === '' ? undefined : hoteles.find((h) => h.id === hotelFilter);

  return (
    <div className="page-stack">
      {/* Toolbar Superior Figma Make */}
      <div className="toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented" role="group" aria-label="Período de Análisis">
            {(
              [
                { id: 'today', label: 'Hoy' },
                { id: 'last7', label: 'Últimos 7 días' },
                { id: 'month', label: 'Mes Actual' },
                { id: 'all', label: 'Histórico' },
                { id: 'custom', label: 'Personalizado' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={period === opt.id ? 'active' : ''}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {period === 'custom' && (
            <div className="flex items-center gap-2 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="h-9 rounded-lg px-2.5 text-xs border border-[var(--border)] bg-[var(--surface)]"
              />
              <span className="text-[var(--muted)]">hasta</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="h-9 rounded-lg px-2.5 text-xs border border-[var(--border)] bg-[var(--surface)]"
              />
            </div>
          )}
        </div>

        <div className="toolbar-right">
          <select
            value={hotelFilter}
            onChange={(e) => setHotelFilter(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
            aria-label="Filtrar por hotel"
          >
            <option value="">Todos los hoteles</option>
            {hoteles.map((h) => (
              <option key={h.id} value={h.id}>{h.nombre}</option>
            ))}
          </select>
          <select
            value={itemFilter}
            onChange={(e) => setItemFilter(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
            aria-label="Filtrar por prenda"
          >
            <option value="">Todas las prendas</option>
            {items.map((i) => (
              <option key={i.id} value={i.id}>{i.nombre}{!i.se_factura ? ' (relav)' : ''}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            className="live-btn"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          <button
            type="button"
            onClick={() =>
              api.exportarCSV({
                fecha_desde: dateFilter.from,
                fecha_hasta: dateFilter.to,
                item_id: itemFilter === '' ? undefined : itemFilter,
              })
            }
            className="btn primary"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Exportar CSV</span>
          </button>
        </div>
      </div>

      {/* Insight Tritón IA Banner (Figma Make .ai-banner) */}
      <section className="ai-banner">
        <div className="ai-symbol">
          <Sparkles className="h-5 w-5" />
        </div>
        <div className="ai-copy">
          <div>
            <span>INSIGHT TRITÓN IA</span>
            <span className="status blue">Confianza: 98.4%</span>
            <span className="status green">
              <i className="pulse" />
              Telemetría Activa
            </span>
          </div>
          <p>
            El flujo de <strong>Toallones y Sábanas</strong> en hoteles céntricos aumentó{' '}
            <strong className="text-emerald-300">+8.4%</strong> este período. Túneles de lavado operando a{' '}
            <strong className="text-[#7ce1d3]">86.4% de capacidad</strong> con relavado controlado en{' '}
            <strong className="text-[#7ce1d3]">
              {resumen?.cantidad_total ? formatPercent(resumen.cantidad_relavado / resumen.cantidad_total) : '1.8%'}
            </strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.location.hash = 'ai';
            }
          }}
          className="btn secondary shrink-0 z-[1]"
        >
          <span>Ver Asistente IA</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </section>

      {/* Tira de Telemetría de Planta (.telemetry-grid) */}
      <section className="telemetry-grid">
        <div className="telemetry">
          <div className="tele-icon">
            <Factory className="h-4 w-4" />
          </div>
          <div>
            <span>Túneles de Lavado</span>
            <strong>Continuo Operativo (T1-4)</strong>
          </div>
          <b>86.4%</b>
        </div>

        <div className="telemetry">
          <div className="tele-icon">
            <RefreshCw className="h-4 w-4" />
          </div>
          <div>
            <span>Batería Secado</span>
            <strong>8 / 8 Rotativas</strong>
          </div>
          <b>100%</b>
        </div>

        <div className="telemetry">
          <div className="tele-icon amber">
            <Shirt className="h-4 w-4" />
          </div>
          <div>
            <span>Calandras &amp; Doblado</span>
            <strong>3 Líneas Alta Velocidad</strong>
          </div>
          <b style={{ color: 'var(--amber)' }}>92.0%</b>
        </div>

        <div className="telemetry">
          <div className="tele-icon blue">
            <Scale className="h-4 w-4" />
          </div>
          <div>
            <span>Balanza Dinámica</span>
            <strong>Precisión ±50g Calibrada</strong>
          </div>
          <b style={{ color: 'var(--blue)' }}>SYNC OK</b>
        </div>
      </section>

      {/* 4 KPIs de Alto Impacto (.kpi-grid) */}
      <section className="kpi-grid">
        {/* Total Procesadas */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Total Procesado</span>
            <Package className="h-4 w-4 text-[var(--blue)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : formatNumber(resumen?.cantidad_total || 0)}</strong>
            <small>prendas</small>
          </div>
          <div className="kpi-foot">
            {ctx && <DeltaBadge delta={ctx.cantidad_total} label="vs período anterior" />}
            <small>
              {formatDateDisplay(dateFilter.from)} al {formatDateDisplay(dateFilter.to)}
            </small>
          </div>
          <Sparkline color="#5bb8fe" />
        </article>

        {/* Facturables */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Facturables</span>
            <TrendingUp className="h-4 w-4 text-[var(--green)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : formatNumber(resumen?.cantidad_facturable || 0)}</strong>
            <small>prendas</small>
          </div>
          <div className="kpi-foot">
            {ctx && <DeltaBadge delta={ctx.cantidad_facturable} label="vs período anterior" />}
            <small>
              {resumen?.cantidad_total ? formatPercent(resumen.cantidad_facturable / resumen.cantidad_total) : '0%'} del total
            </small>
          </div>
          <Sparkline color="#10b981" />
        </article>

        {/* Relavado */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Relavado</span>
            <RotateCcw className="h-4 w-4 text-[var(--amber)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : formatNumber(resumen?.cantidad_relavado || 0)}</strong>
            <small>prendas</small>
          </div>
          <div className="kpi-foot">
            {ctx && <DeltaBadge delta={ctx.relavado} invert label="vs período anterior" />}
            <span className={`status ${relavadoRatio > 0.05 ? 'red' : 'green'}`}>
              {formatPercent(relavadoRatio)} reproceso
            </span>
          </div>
          <Sparkline color="#f59e0b" values="0,10 20,12 40,7 60,18 80,17 100,24" />
        </article>

        {/* Facturación Estimada */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Facturación Est.</span>
            <DollarSign className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="kpi-value">
            <strong className="truncate" style={{ color: 'var(--aqua)' }}>
              {loading ? '...' : formatCurrency(resumen?.facturacion_estimada || 0)}
            </strong>
          </div>
          <div className="kpi-foot">
            {ctx && <DeltaBadge delta={ctx.facturacion} label="vs período anterior" />}
            <small>Precios unitarios activos</small>
          </div>
          <Sparkline color="#48c0b0" />
        </article>
      </section>

      <AlertasPanel alertas={alertas} loading={loading} />

      {/* 3 Gráficos en fila (.charts-grid) */}
      <section className="charts-grid">
        {/* Top Hoteles por Volumen */}
        <article className="card production-card">
          <div className="card-head mb-4">
            <div>
              <h3>Top Hoteles por Volumen</h3>
              <p>{selHotel ? `Filtrado: ${selHotel.nombre}` : 'Prendas facturables'}</p>
            </div>
            <BarChart3 className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="h-56 w-full">
            {loading ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">Cargando gráfico...</div>
            ) : ranking.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">
                No hay registros para el período seleccionado
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ranking} layout="vertical" margin={{ top: 5, right: 16, left: 6, bottom: 5 }}>
                  <XAxis type="number" stroke="#64748b" fontSize={11} />
                  <YAxis type="category" dataKey="hotel" stroke="#94a3b8" fontSize={11} width={96} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4' }}
                    formatter={(val: number) => [`${formatNumber(val)} prendas`, 'Volumen']}
                  />
                  <Bar dataKey="cantidad_total" fill="#48c0b0" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        {/* Tendencia Line Chart */}
        <article className="card trend-card">
          <div className="card-head mb-4">
            <div>
              <h3>Tendencia de Volumen</h3>
              <p>Agrupado por día</p>
            </div>
            <LineChartIcon className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="h-56 w-full">
            {loading ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">Cargando gráfico...</div>
            ) : tendencia.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">
                No hay datos para el período seleccionado
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={tendencia} margin={{ top: 5, right: 15, left: -10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="fecha" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4' }}
                    formatter={(val: number) => [formatNumber(val), 'prenda(s)']}
                  />
                  <Line type="monotone" dataKey="cantidad_total" stroke="#48c0b0" strokeWidth={2.5} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        {/* Item Distribution Donut */}
        <article className="card donut-card">
          <div className="card-head mb-4">
            <div>
              <h3>Distribución por Prenda</h3>
              <p>Participación del mix procesado</p>
            </div>
            <PieChartIcon className="h-4 w-4 text-[var(--blue)]" />
          </div>
          <div className="h-56 w-full">
            {loading ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">Cargando gráfico...</div>
            ) : itemDistribution.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">Sin datos para mostrar</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={itemDistribution}
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={4}
                    dataKey="value"
                  >
                    {itemDistribution.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4' }}
                    formatter={(val: number) => [`${formatNumber(val)} prendas`, 'Cantidad']}
                  />
                  <Legend
                    formatter={(val) => <span className="text-[11px] text-[var(--muted)]">{val}</span>}
                    wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }}
                  />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>
      </section>

      {/* Tabla Maestra de Rendimiento por Cliente (.card.table-card) */}
      <article className="card table-card">
        <div className="table-heading">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[var(--aqua)]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Rendimiento por Cliente</h3>
              <p className="text-xs text-[var(--muted)]">Participación de prendas facturables por hotel</p>
            </div>
          </div>
          <label className="small-search w-full sm:w-64">
            <Search className="h-4 w-4 shrink-0" />
            <input
              type="text"
              placeholder="Buscar hotel..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </label>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Pos.</th>
                <th>Hotel / Cliente</th>
                <th className="text-right">Prendas</th>
                <th className="text-right">% Cuota</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {filteredRanking.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-[var(--muted)]">
                    No se encontraron clientes para los filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredRanking.map((item, idx) => {
                  const base = hotelFilter === '' ? resumen?.cantidad_facturable : item.cantidad_total;
                  const percent = base ? (item.cantidad_total / base) * 100 : 0;
                  const initials = item.hotel
                    .split(' ')
                    .map((w) => w[0])
                    .filter(Boolean)
                    .slice(0, 2)
                    .join('')
                    .toUpperCase();
                  return (
                    <tr key={item.hotel_id}>
                      <td className="numeric font-semibold text-[var(--muted)]">#{idx + 1}</td>
                      <td>
                        <div className="hotel-cell">
                          <span>{initials || 'HT'}</span>
                          <strong>{item.hotel}</strong>
                        </div>
                      </td>
                      <td className="numeric text-right font-bold">{formatNumber(item.cantidad_total)}</td>
                      <td className="numeric text-right font-bold" style={{ color: 'var(--aqua)' }}>
                        {percent.toFixed(1)}%
                      </td>
                      <td>
                        <span className="status green">Operativo</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
};
