import React, { useState, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Package,
  RotateCcw,
  Clock,
  Building2,
  BarChart3,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Search,
  Sparkles,
  PinOff,
  ExternalLink,
  Gauge,
  Percent,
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
  ComposedChart,
  Line,
  Area,
  CartesianGrid,
} from 'recharts';
import {
  BIExecutiveResponse,
  Alerta,
  BIQueryFilters,
  BISavedView,
  IAArtifact,
} from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';
import { formatDateDisplay } from '../../utils/date';
import { AlertasPanel } from '../dashboard/AlertasPanel';
import { ArtifactRenderer } from '../ai/ArtifactRenderer';

const COLORS = ['#48c0b0', '#2589c7', '#5bb8fe', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#64748b'];

interface BIExecutiveTabProps {
  data: BIExecutiveResponse | null;
  alertas: Alerta[];
  pinnedViews: BISavedView[];
  loading: boolean;
  granularidad: 'diario' | 'semanal' | 'mensual';
  onGranularidadChange: (g: 'diario' | 'semanal' | 'mensual') => void;
  filters: BIQueryFilters;
  onFiltersChange: (f: BIQueryFilters) => void;
  onOpenHotel360: (hotelId: number, hotelNombre: string) => void;
  onUnpinView: (id: number) => void;
}

const DeltaBadge: React.FC<{ delta: number | null | undefined; invert?: boolean }> = ({ delta, invert }) => {
  if (delta == null || !isFinite(delta)) {
    return <span className="text-[11px] text-[var(--muted)]">sin base ant.</span>;
  }
  const up = delta >= 0;
  const good = invert ? !up : up;
  const Icon = up ? TrendingUp : TrendingDown;
  return (
    <span className={`status ${good ? 'green' : 'red'}`}>
      <Icon className="h-3 w-3" />
      {up ? '+' : ''}
      {delta.toFixed(1)}%
    </span>
  );
};

// Sparkline REAL construido a partir de la serie temporal de PostgreSQL
const RealSparkline: React.FC<{ series: number[]; color: string }> = ({ series, color }) => {
  const gradId = `sp-real-${color.replace('#', '')}`;
  const points = useMemo(() => {
    if (!series || series.length === 0) return '';
    if (series.length === 1) return '0,18 100,18';
    const min = Math.min(...series);
    const max = Math.max(...series);
    const span = max - min || 1;
    return series
      .map((val, idx) => {
        const x = (idx / (series.length - 1)) * 100;
        const y = 30 - ((val - min) / span) * 24;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [series]);

  if (!points) return null;

  return (
    <svg className="sparkline" viewBox="0 0 100 34" preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop stopColor={color} stopOpacity=".35" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,34 ${points} 100,34`} fill={`url(#${gradId})`} />
      <polyline points={points} fill="none" stroke={color} strokeWidth="2.2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
};

export const BIExecutiveTab: React.FC<BIExecutiveTabProps> = ({
  data,
  alertas,
  pinnedViews,
  loading,
  granularidad,
  onGranularidadChange,
  filters,
  onFiltersChange,
  onOpenHotel360,
  onUnpinView,
}) => {
  const [trendMetric, setTrendMetric] = useState<'facturacion' | 'margen_neto' | 'prendas_totales' | 'kilos_estimados'>('facturacion');
  const [searchHotel, setSearchHotel] = useState('');

  const kpis = data?.kpis;
  const deltas = data?.deltas || {};
  const sla = data?.sla;
  const config = data?.config;

  const filteredHotels = useMemo(() => {
    const list = data?.top_hoteles || [];
    if (!searchHotel.trim()) return list;
    const term = searchHotel.toLowerCase();
    return list.filter((h) => h.hotel.toLowerCase().includes(term) || h.zona.toLowerCase().includes(term));
  }, [data?.top_hoteles, searchHotel]);

  const toggleHotelCrossFilter = (hotelId: number) => {
    const active = filters.hotel_ids || [];
    if (active.includes(hotelId)) {
      onFiltersChange({ ...filters, hotel_ids: active.filter((x) => x !== hotelId) });
    } else {
      onFiltersChange({ ...filters, hotel_ids: [hotelId] });
    }
  };

  const toggleSectorCrossFilter = (sector: string) => {
    const active = filters.sectores || [];
    if (active.includes(sector)) {
      onFiltersChange({ ...filters, sectores: active.filter((x) => x !== sector) });
    } else {
      onFiltersChange({ ...filters, sectores: [sector] });
    }
  };

  const toggleItemCrossFilter = (itemId: number) => {
    const active = filters.item_ids || [];
    if (active.includes(itemId)) {
      onFiltersChange({ ...filters, item_ids: active.filter((x) => x !== itemId) });
    } else {
      onFiltersChange({ ...filters, item_ids: [itemId] });
    }
  };

  const metaFactPct =
    config && config.meta_facturacion_mensual > 0 && kpis
      ? Math.min(100, (kpis.facturacion_bruta / config.meta_facturacion_mensual) * 100)
      : 0;

  return (
    <div className="page-stack">
      {/* Insights Reales Calculados en Backend (cero textos hardcodeados) */}
      {data && data.insights.length > 0 && (
        <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {data.insights.slice(0, 3).map((ins) => {
            const tone =
              ins.severity === 'positive'
                ? 'border-emerald-500/35 bg-emerald-500/5'
                : ins.severity === 'danger'
                ? 'border-rose-500/40 bg-rose-500/5'
                : ins.severity === 'warning'
                ? 'border-amber-500/40 bg-amber-500/5'
                : 'border-[var(--aqua)]/35 bg-[var(--aqua)]/5';
            const badge =
              ins.severity === 'positive'
                ? 'green'
                : ins.severity === 'danger'
                ? 'red'
                : ins.severity === 'warning'
                ? 'amber'
                : 'blue';
            return (
              <article key={ins.id} className={`card p-3.5 border ${tone} flex flex-col justify-between gap-1.5`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1">
                    <Sparkles className="h-3 w-3 text-[var(--aqua)]" />
                    {ins.category}
                  </span>
                  {ins.metric && <span className={`status ${badge}`}>{ins.metric}</span>}
                </div>
                <p className="text-xs font-bold text-[var(--text)] leading-snug">{ins.title}</p>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">{ins.detail}</p>
              </article>
            );
          })}
        </section>
      )}

      {/* 6 KPIs Ejecutivos Reales con Sparklines Reales */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
        {/* 1. Facturación Bruta */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Facturación Bruta</span>
            <DollarSign className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="kpi-value">
            <strong className="truncate" style={{ color: 'var(--aqua)' }}>
              {loading ? '...' : formatCurrency(kpis?.facturacion_bruta || 0)}
            </strong>
          </div>
          <div className="kpi-foot">
            <DeltaBadge delta={deltas.facturacion_bruta} />
            <small>{metaFactPct > 0 ? `${metaFactPct.toFixed(0)}% meta` : 'tarifas vigentes'}</small>
          </div>
          {config && config.meta_facturacion_mensual > 0 && (
            <div className="w-full h-1.5 rounded-full bg-[var(--surface-3)] overflow-hidden mt-1.5">
              <div className="h-full bg-[var(--aqua)] rounded-full transition-all" style={{ width: `${metaFactPct}%` }} />
            </div>
          )}
          <RealSparkline series={data?.sparklines?.facturacion || []} color="#48c0b0" />
        </article>

        {/* 2. Margen Neto */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Margen Neto</span>
            <Percent className="h-4 w-4 text-[var(--green)]" />
          </div>
          <div className="kpi-value">
            <strong className="truncate text-[var(--green)]">
              {loading ? '...' : formatCurrency(kpis?.margen_neto || 0)}
            </strong>
          </div>
          <div className="kpi-foot">
            <DeltaBadge delta={deltas.margen_neto} />
            <span className={`status ${(kpis?.margen_pct || 0) >= (config?.meta_margen_pct || 50) ? 'green' : 'amber'}`}>
              {(kpis?.margen_pct || 0).toFixed(1)}% mg
            </span>
          </div>
          <RealSparkline series={data?.sparklines?.margen || []} color="#10b981" />
        </article>

        {/* 3. Volumen Procesado & Kilos */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Prendas &amp; Kilos</span>
            <Package className="h-4 w-4 text-[var(--blue)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : formatNumber(kpis?.prendas_totales || 0)}</strong>
            <small>u.</small>
          </div>
          <div className="kpi-foot">
            <DeltaBadge delta={deltas.prendas_totales} />
            <small>{formatNumber(Math.round(kpis?.kilos_estimados || 0))} kg est.</small>
          </div>
          <RealSparkline series={data?.sparklines?.prendas || []} color="#5bb8fe" />
        </article>

        {/* 4. Calidad: Relavado & Roturas Reales */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Relavado &amp; Merma</span>
            <RotateCcw className="h-4 w-4 text-[var(--amber)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : `${(kpis?.tasa_relavado_pct || 0).toFixed(1)}%`}</strong>
            <small>{formatNumber(kpis?.prendas_relavado || 0)} u.</small>
          </div>
          <div className="kpi-foot">
            <span className={`status ${(kpis?.tasa_relavado_pct || 0) > (config?.umbral_relavado_pct || 5) ? 'red' : 'green'}`}>
              {(kpis?.tasa_rotura_pct || 0).toFixed(1)}% roturas ({kpis?.prendas_rotas || 0})
            </span>
          </div>
          <RealSparkline series={data?.sparklines?.relavado || []} color="#f59e0b" />
        </article>

        {/* 5. Capacidad & Saturación Real de Planta */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>Uso de Planta</span>
            <Gauge className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="kpi-value">
            <strong>{loading ? '...' : `${(kpis?.utilizacion_planta_pct || 0).toFixed(1)}%`}</strong>
          </div>
          <div className="kpi-foot">
            <small>{formatNumber(Math.round(kpis?.promedio_diario_prendas || 0))} u./día</small>
            <small>{kpis?.dias_con_actividad || 0} días act.</small>
          </div>
        </article>

        {/* 6. SLA & Remitos Reales */}
        <article className="card kpi">
          <div className="kpi-top">
            <span>SLA &amp; Remitos</span>
            <Clock className="h-4 w-4 text-[var(--blue)]" />
          </div>
          <div className="kpi-value">
            <strong>
              {loading
                ? '...'
                : sla && sla.ciclos_medidos > 0
                ? `${sla.lead_time_promedio_hs.toFixed(1)}h`
                : `${sla?.total_remitos || 0}`}
            </strong>
            <small>{sla && sla.ciclos_medidos > 0 ? 'ciclo medio' : 'remitos'}</small>
          </div>
          <div className="kpi-foot">
            <span className="status blue">{sla?.remitos_activos || 0} en planta</span>
            <small>
              {kpis?.hoteles_activos || 0}/{kpis?.hoteles_cartera || 0} hoteles
            </small>
          </div>
        </article>
      </section>

      {/* Fila Principal de Gráficos: Serie Temporal con Período Anterior + Mix por Sector / Prenda */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Evolución Temporal Comparativa (7 cols) */}
        <article className="card lg:col-span-7 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <LineChartIcon className="h-4 w-4 text-[var(--aqua)]" />
                Evolución Temporal Comparativa
              </h3>
              <p className="text-xs text-[var(--muted)]">
                {data
                  ? `${formatDateDisplay(data.fecha_desde)} al ${formatDateDisplay(data.fecha_hasta)}${
                      data.compare_mode !== 'none'
                        ? ` vs ${formatDateDisplay(data.anterior_desde)}–${formatDateDisplay(data.anterior_hasta)}`
                        : ''
                    }`
                  : 'Serie histórica'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="segmented !p-0.5">
                {(
                  [
                    { id: 'facturacion', label: '$' },
                    { id: 'margen_neto', label: 'Margen' },
                    { id: 'prendas_totales', label: 'Prendas' },
                    { id: 'kilos_estimados', label: 'Kilos' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setTrendMetric(m.id)}
                    className={`!py-1 !px-2 !text-[11px] ${trendMetric === m.id ? 'active' : ''}`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <div className="segmented !p-0.5">
                {(['diario', 'semanal', 'mensual'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onGranularidadChange(g)}
                    className={`!py-1 !px-2 !text-[11px] capitalize ${granularidad === g ? 'active' : ''}`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="h-64 w-full">
            {loading ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">Cargando serie…</div>
            ) : !data?.tendencia?.length ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">
                Sin movimientos en el período seleccionado
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.tendencia} margin={{ top: 6, right: 12, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="biExecGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#48c0b0" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#48c0b0" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141820',
                      borderColor: '#2a313d',
                      borderRadius: '0.75rem',
                      color: '#e8eef4',
                      fontSize: '12px',
                    }}
                    formatter={(val: number, name: string) => {
                      const isMoney = trendMetric === 'facturacion' || trendMetric === 'margen_neto';
                      return [isMoney ? formatCurrency(val) : formatNumber(val), name];
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Area
                    type="monotone"
                    dataKey={trendMetric}
                    name="Período Actual"
                    stroke="#48c0b0"
                    fill="url(#biExecGrad)"
                    strokeWidth={2.5}
                  />
                  {data.compare_mode !== 'none' && trendMetric !== 'kilos_estimados' && (
                    <Line
                      type="monotone"
                      dataKey={`${trendMetric}_prev`}
                      name="Período Anterior"
                      stroke="#94a3b8"
                      strokeDasharray="5 5"
                      strokeWidth={1.8}
                      dot={false}
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        {/* Mix por Sector y Top Prendas con Cross-Filter (5 cols) */}
        <article className="card lg:col-span-5 p-4 sm:p-5 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div>
                <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                  <PieChartIcon className="h-4 w-4 text-[var(--blue)]" />
                  Mix por Sector &amp; Prendas
                </h3>
                <p className="text-xs text-[var(--muted)]">Clic en un sector o prenda para filtrar el tablero</p>
              </div>
            </div>

            {/* Pills de Sector interactivos (Cross-filter) */}
            <div className="grid grid-cols-2 gap-2 my-3">
              {(data?.sectores || []).map((sec) => {
                const isSelected = filters.sectores?.includes(sec.sector);
                return (
                  <button
                    key={sec.sector}
                    type="button"
                    onClick={() => toggleSectorCrossFilter(sec.sector)}
                    className={`text-left p-2.5 rounded-xl border transition-all ${
                      isSelected
                        ? 'border-[var(--aqua)] bg-[var(--aqua)]/15'
                        : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--aqua)]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="capitalize text-[var(--text)]">{sec.sector}</span>
                      <span style={{ color: 'var(--aqua)' }}>{sec.participacion_pct.toFixed(1)}%</span>
                    </div>
                    <div className="text-xs font-black text-[var(--text)] mt-0.5 numeric">
                      {formatNumber(sec.prendas_totales)} u. &bull; {formatNumber(Math.round(sec.kilos_estimados))} kg
                    </div>
                    <div className="text-[10px] text-[var(--muted)]">
                      Margen: {sec.margen_pct.toFixed(1)}%
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="h-48 w-full">
            {!data?.top_items?.length ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-xs">Sin prendas registradas</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.top_items.slice(0, 6)}
                    dataKey="prendas_totales"
                    nameKey="nombre"
                    innerRadius={42}
                    outerRadius={70}
                    paddingAngle={3}
                    onClick={(entry: { item_id?: number }) => {
                      if (entry?.item_id) toggleItemCrossFilter(entry.item_id);
                    }}
                    className="cursor-pointer"
                  >
                    {data.top_items.slice(0, 6).map((it, idx) => (
                      <Cell
                        key={it.item_id}
                        fill={COLORS[idx % COLORS.length]}
                        opacity={!filters.item_ids?.length || filters.item_ids.includes(it.item_id) ? 1 : 0.35}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141820',
                      borderColor: '#2a313d',
                      borderRadius: '0.75rem',
                      color: '#e8eef4',
                      fontSize: '12px',
                    }}
                    formatter={(val: number) => [`${formatNumber(val)} prendas`, 'Volumen']}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>
      </section>

      {/* Top Hoteles por Facturación (Cross-filter) + Alertas */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="card lg:col-span-7 p-4 sm:p-5">
          <div className="flex items-center justify-between mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-[var(--aqua)]" />
                Top Clientes por Facturación &amp; Margen
              </h3>
              <p className="text-xs text-[var(--muted)]">Clic en una barra para filtrar el tablero por ese hotel</p>
            </div>
          </div>
          <div className="h-64 w-full">
            {!data?.top_hoteles?.length ? (
              <div className="h-full flex items-center justify-center text-[var(--muted)] text-sm">
                Sin hoteles en el rango seleccionado
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.top_hoteles.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 18, left: 10, bottom: 4 }}
                >
                  <XAxis type="number" stroke="#64748b" fontSize={11} />
                  <YAxis type="category" dataKey="hotel" stroke="#94a3b8" fontSize={11} width={115} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#141820',
                      borderColor: '#2a313d',
                      borderRadius: '0.75rem',
                      color: '#e8eef4',
                      fontSize: '12px',
                    }}
                    formatter={(val: number, name: string) => [formatCurrency(val), name]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    dataKey="facturacion"
                    name="Facturación"
                    fill="#48c0b0"
                    radius={[0, 6, 6, 0]}
                    className="cursor-pointer"
                    onClick={(entry: { hotel_id?: number }) => {
                      if (entry?.hotel_id) toggleHotelCrossFilter(entry.hotel_id);
                    }}
                  />
                  <Bar
                    dataKey="margen_neto"
                    name="Margen Neto"
                    fill="#10b981"
                    radius={[0, 6, 6, 0]}
                    className="cursor-pointer"
                    onClick={(entry: { hotel_id?: number }) => {
                      if (entry?.hotel_id) toggleHotelCrossFilter(entry.hotel_id);
                    }}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        <div className="lg:col-span-5">
          <AlertasPanel alertas={alertas} loading={loading} />
        </div>
      </section>

      {/* Widgets Fijados desde Asistente IA / Explorador */}
      {pinnedViews.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center gap-2 px-1">
            <Sparkles className="h-4 w-4 text-[var(--aqua)]" />
            <h3 className="text-sm font-bold text-[var(--text)]">Widgets Fijados en tu Tablero</h3>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pinnedViews.map((pv) => {
              const art = pv.tipo === 'ai_artifact' ? (pv.config as unknown as IAArtifact) : null;
              return (
                <article key={pv.id} className="card p-4 relative">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div>
                      <h4 className="text-xs font-bold text-[var(--text)]">{pv.nombre}</h4>
                      {pv.descripcion && <p className="text-[11px] text-[var(--muted)]">{pv.descripcion}</p>}
                    </div>
                    <button
                      type="button"
                      onClick={() => onUnpinView(pv.id)}
                      className="p-1.5 rounded-lg bg-[var(--surface-2)] text-[var(--muted)] hover:text-rose-400"
                      title="Desanclar del tablero"
                    >
                      <PinOff className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  {art ? (
                    <ArtifactRenderer artifact={art} isExpanded={false} />
                  ) : (
                    <p className="text-xs text-[var(--muted)]">Vista del Explorador guardada (abrí el Explorador BI para ejecutar en vivo).</p>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* Tabla Maestra con Drill-Down Directo a Ficha 360 */}
      <article className="card table-card">
        <div className="table-heading">
          <div className="flex items-center gap-2.5">
            <Building2 className="h-5 w-5 text-[var(--aqua)]" />
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Rendimiento Integral por Cliente</h3>
              <p className="text-xs text-[var(--muted)]">
                Clic en cualquier hotel para abrir su Ficha 360° (consumo, liquidación y remitos)
              </p>
            </div>
          </div>
          <label className="small-search w-full sm:w-64">
            <Search className="h-4 w-4 shrink-0" />
            <input
              type="text"
              placeholder="Buscar hotel o zona..."
              value={searchHotel}
              onChange={(e) => setSearchHotel(e.target.value)}
            />
          </label>
        </div>

        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Hotel / Cliente</th>
                <th>Zona / Seg.</th>
                <th className="text-right">Prendas</th>
                <th className="text-right">Kilos</th>
                <th className="text-right">Facturación</th>
                <th className="text-right">Margen Neto</th>
                <th className="text-right">Relavado</th>
                <th className="text-right">Cuota</th>
                <th className="text-right">Ficha 360°</th>
              </tr>
            </thead>
            <tbody>
              {filteredHotels.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-[var(--muted)]">
                    No se encontraron clientes para los filtros aplicados.
                  </td>
                </tr>
              ) : (
                filteredHotels.map((h, idx) => (
                  <tr
                    key={h.hotel_id}
                    onClick={() => onOpenHotel360(h.hotel_id, h.hotel)}
                    className="cursor-pointer hover:bg-[var(--surface-2)] transition-colors"
                  >
                    <td className="numeric text-[var(--muted)] font-semibold">#{idx + 1}</td>
                    <td>
                      <strong className="text-[var(--text)]">{h.hotel}</strong>
                    </td>
                    <td className="text-xs text-[var(--muted)]">
                      {h.zona} &bull; {h.segmento}
                    </td>
                    <td className="numeric text-right font-semibold">{formatNumber(h.prendas_totales)}</td>
                    <td className="numeric text-right text-[var(--muted)]">{formatNumber(Math.round(h.kilos_estimados))} kg</td>
                    <td className="numeric text-right font-bold" style={{ color: 'var(--aqua)' }}>
                      {formatCurrency(h.facturacion)}
                    </td>
                    <td className="numeric text-right">
                      <span className="font-bold text-[var(--green)]">{formatCurrency(h.margen_neto)}</span>{' '}
                      <span className="text-[11px] text-[var(--muted)]">({h.margen_pct.toFixed(1)}%)</span>
                    </td>
                    <td className="numeric text-right">
                      <span className={`status ${h.tasa_relavado_pct > (config?.umbral_relavado_pct || 5) ? 'red' : 'green'}`}>
                        {h.tasa_relavado_pct.toFixed(1)}%
                      </span>
                    </td>
                    <td className="numeric text-right font-semibold">{h.cuota_fact_pct.toFixed(1)}%</td>
                    <td className="text-right">
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--aqua)]">
                        <span>Abrir</span>
                        <ExternalLink className="h-3 w-3" />
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </article>
    </div>
  );
};
