import React from 'react';
import { Users, TrendingUp, AlertTriangle, Factory, Calendar, Sparkles } from 'lucide-react';
import {
  ComposedChart,
  Bar,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
  ReferenceLine,
} from 'recharts';
import { BIClientesRetencionResponse, BICapacidadForecastResponse } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';

interface BIClientesCapacidadTabProps {
  mode: 'clientes' | 'capacidad';
  clientesData: BIClientesRetencionResponse | null;
  capacidadData: BICapacidadForecastResponse | null;
  loading: boolean;
  horizonte: 7 | 15 | 30;
  onHorizonteChange: (h: 7 | 15 | 30) => void;
  temporada: 'auto' | 'alta' | 'media' | 'baja';
  onTemporadaChange: (t: 'auto' | 'alta' | 'media' | 'baja') => void;
  onOpenHotel360: (hotelId: number, hotelNombre: string) => void;
}

export const BIClientesCapacidadTab: React.FC<BIClientesCapacidadTabProps> = ({
  mode,
  clientesData,
  capacidadData,
  loading,
  horizonte,
  onHorizonteChange,
  temporada,
  onTemporadaChange,
  onOpenHotel360,
}) => {
  if (loading && ((mode === 'clientes' && !clientesData) || (mode === 'capacidad' && !capacidadData))) {
    return <div className="card p-12 text-center text-sm text-[var(--muted)]">Cargando análisis…</div>;
  }

  if (mode === 'clientes' && clientesData) {
    return (
      <div className="page-stack">
        {/* KPIs Cartera, Pareto y Churn */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <article className="card kpi">
            <div className="kpi-top">
              <span>Cartera Activa</span>
              <Users className="h-4 w-4 text-[var(--aqua)]" />
            </div>
            <div className="kpi-value">
              <strong>{clientesData.con_movimiento}</strong>
              <small>/ {clientesData.total_activos_cartera} hoteles</small>
            </div>
            <div className="kpi-foot">
              <small>{clientesData.sin_movimiento} sin movimiento en el período</small>
            </div>
          </article>

          <article className="card kpi">
            <div className="kpi-top">
              <span>Clientes Clase A (80%)</span>
              <TrendingUp className="h-4 w-4 text-[var(--green)]" />
            </div>
            <div className="kpi-value">
              <strong className="text-[var(--green)]">{clientesData.clientes_clase_a}</strong>
              <small>hoteles clave</small>
            </div>
            <div className="kpi-foot">
              <small>Concentran ~80% de los ingresos</small>
            </div>
          </article>

          <article className="card kpi">
            <div className="kpi-top">
              <span>Concentración Top 3</span>
              <Users className="h-4 w-4 text-[var(--blue)]" />
            </div>
            <div className="kpi-value">
              <strong>{clientesData.concentracion_top3_pct.toFixed(1)}%</strong>
            </div>
            <div className="kpi-foot">
              <small>Participación de los 3 mayores clientes</small>
            </div>
          </article>

          <article className="card kpi">
            <div className="kpi-top">
              <span>Clientes en Riesgo / Caída</span>
              <AlertTriangle className="h-4 w-4 text-[var(--red)]" />
            </div>
            <div className="kpi-value">
              <strong className="text-[var(--red)]">{clientesData.clientes_en_riesgo}</strong>
            </div>
            <div className="kpi-foot">
              <small>Caída ≥ 25% o sin actividad reciente</small>
            </div>
          </article>
        </section>

        {/* Curva Pareto ABC 80/20 */}
        <article className="card p-4 sm:p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--text)]">Curva Pareto ABC (Concentración de Facturación 80/20)</h3>
            <p className="text-xs text-[var(--muted)]">Barras de facturación y línea de porcentaje acumulado</p>
          </div>
          <div className="h-64 w-full">
            {clientesData.pareto.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--muted)]">Sin movimientos en el período</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={clientesData.pareto.slice(0, 15)} margin={{ top: 10, right: 18, left: 0, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="hotel" stroke="#64748b" fontSize={10} />
                  <YAxis yAxisId="left" stroke="#64748b" fontSize={10} />
                  <YAxis yAxisId="right" orientation="right" stroke="#f59e0b" fontSize={10} domain={[0, 100]} unit="%" />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                    formatter={(val: number, name: string) => [
                      name.includes('%') ? `${val.toFixed(1)}%` : formatCurrency(val),
                      name,
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <ReferenceLine yAxisId="right" y={80} stroke="#10b981" strokeDasharray="4 4" />
                  <Bar yAxisId="left" dataKey="facturacion" name="Facturación ($)" fill="#48c0b0" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="acumulado_pct" name="% Acumulado" stroke="#f59e0b" strokeWidth={2.5} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        {/* Radar de Retención / Churn */}
        <article className="card table-card">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Radar de Retención y Salud de Cartera</h3>
              <p className="text-xs text-[var(--muted)]">Comparativa MoM, última fecha de actividad y clasificación automática de riesgo</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Hotel</th>
                  <th>Zona / Seg.</th>
                  <th className="text-right">Fact. Actual</th>
                  <th className="text-right">Fact. Anterior</th>
                  <th className="text-right">Variación</th>
                  <th className="text-right">Último Mov.</th>
                  <th>Salud</th>
                </tr>
              </thead>
              <tbody>
                {clientesData.radar_retencion.map((c) => {
                  const badge =
                    c.estado_salud === 'Creciendo' || c.estado_salud === 'Nuevo / Reactivado'
                      ? 'green'
                      : c.estado_salud === 'En riesgo' || c.estado_salud === 'En caída'
                      ? 'red'
                      : c.estado_salud === 'Estable'
                      ? 'blue'
                      : 'gray';
                  return (
                    <tr
                      key={c.hotel_id}
                      onClick={() => onOpenHotel360(c.hotel_id, c.hotel)}
                      className="cursor-pointer hover:bg-[var(--surface-2)]"
                    >
                      <td><strong>{c.hotel}</strong></td>
                      <td className="text-xs text-[var(--muted)]">{c.zona} · {c.segmento}</td>
                      <td className="numeric text-right font-bold">{formatCurrency(c.facturacion_actual)}</td>
                      <td className="numeric text-right text-[var(--muted)]">{formatCurrency(c.facturacion_anterior)}</td>
                      <td className="numeric text-right font-semibold">
                        {c.delta_fact_pct != null ? `${c.delta_fact_pct >= 0 ? '+' : ''}${c.delta_fact_pct.toFixed(1)}%` : '-'}
                      </td>
                      <td className="numeric text-right text-xs text-[var(--muted)]">
                        {c.ultima_actividad || 'Nunca'}
                        {c.dias_inactivo != null && c.dias_inactivo > 0 ? ` (${c.dias_inactivo}d)` : ''}
                      </td>
                      <td>
                        <span className={`status ${badge}`}>{c.estado_salud}</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      </div>
    );
  }

  if (mode === 'capacidad' && capacidadData) {
    return (
      <div className="page-stack">
        {/* Heatmap Real de Carga Semanal por Sector */}
        <article className="card p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <Factory className="h-4 w-4 text-[var(--aqua)]" />
                Heatmap Real de Saturación por Día y Sector
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Promedio histórico real vs capacidad instalada ({formatNumber(capacidadData.capacidad_planchado)} planchado / {formatNumber(capacidadData.capacidad_secadora)} secadora u./día)
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
            {capacidadData.heatmap.map((d) => {
              const peakPct = Math.max(d.util_planchado_pct, d.util_secadora_pct);
              const tone =
                peakPct >= 90
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : peakPct >= 65
                  ? 'border-amber-500/40 bg-amber-500/10'
                  : 'border-[var(--border)] bg-[var(--surface-2)]';
              return (
                <div key={d.dow} className={`p-3 rounded-xl border ${tone} space-y-2`}>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-[var(--text)]">{d.dia}</span>
                    <span className="text-[10px] text-[var(--muted)]">{d.muestras_dias}d</span>
                  </div>
                  <div className="space-y-1 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-indigo-400">Calandra</span>
                      <span className="font-bold numeric">{Math.round(d.prom_planchado)} ({d.util_planchado_pct.toFixed(0)}%)</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-teal-400">Secadora</span>
                      <span className="font-bold numeric">{Math.round(d.prom_secadora)} ({d.util_secadora_pct.toFixed(0)}%)</span>
                    </div>
                  </div>
                  <div className="pt-1.5 border-t border-[var(--border)] flex justify-between text-[11px]">
                    <span className="text-[var(--muted)]">Prom.</span>
                    <strong className="numeric text-[var(--text)]">{Math.round(d.prom_total_prendas)} u. · {Math.round(d.prom_kilos)} kg</strong>
                  </div>
                </div>
              );
            })}
          </div>
        </article>

        {/* Controles y KPIs del Forecast */}
        <article className="card p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--aqua)]" />
                Proyección de Demanda, Insumos Químicos y Dotación (Base Real)
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Calculado sobre promedios reales por día de la semana × factor estacional ({capacidadData.factor_estacional.toFixed(2)}x)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="segmented !p-0.5">
                {([7, 15, 30] as const).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => onHorizonteChange(h)}
                    className={`!py-1 !px-2.5 !text-xs ${horizonte === h ? 'active' : ''}`}
                  >
                    {h} días
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-xs">
                <Calendar className="h-3.5 w-3.5 text-[var(--aqua)]" />
                <select
                  value={temporada}
                  onChange={(e) => onTemporadaChange(e.target.value as 'auto' | 'alta' | 'media' | 'baja')}
                  className="bg-transparent text-xs focus:outline-none"
                >
                  <option value="auto">Temporada Auto</option>
                  <option value="alta">Temporada Alta (1.30x)</option>
                  <option value="media">Temporada Media (1.00x)</option>
                  <option value="baja">Temporada Baja (0.85x)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Prendas Proy.</span>
              <strong className="text-base font-black text-[var(--aqua)] numeric">{formatNumber(capacidadData.total_prendas_proy)}</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Kilos Proy.</span>
              <strong className="text-base font-black text-[var(--text)] numeric">{formatNumber(Math.round(capacidadData.total_kilos_proy))} kg</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Detergente Est.</span>
              <strong className="text-base font-black text-[var(--blue)] numeric">{capacidadData.litros_detergente.toFixed(1)} L</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Blanqueador Est.</span>
              <strong className="text-base font-black text-[var(--blue)] numeric">{capacidadData.litros_blanqueador.toFixed(1)} L</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Suavizante Est.</span>
              <strong className="text-base font-black text-[var(--blue)] numeric">{capacidadData.litros_suavizante.toFixed(1)} L</strong>
            </div>
            <div className="p-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)]">
              <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Pico Dotación</span>
              <strong className="text-base font-black text-[var(--green)] numeric">{capacidadData.pico_operarios} op./turno</strong>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={capacidadData.forecast} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="biForecastGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#48c0b0" stopOpacity={0.4} />
                    <stop offset="95%" stopColor="#48c0b0" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="dia" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area type="monotone" dataKey="prendas_estimadas" name="Prendas Estimadas" stroke="#48c0b0" fill="url(#biForecastGrad)" strokeWidth={2.5} />
                <Area type="monotone" dataKey="kilos_estimados" name="Kilos Estimados" stroke="#38bdf8" fillOpacity={0} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
      </div>
    );
  }

  return null;
};
