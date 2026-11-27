import React, { useState, useMemo } from 'react';
import { DollarSign, TrendingUp, Sliders, Award, AlertTriangle, Layers } from 'lucide-react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  Cell,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { BIRentabilidadResponse } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';

interface BIRentabilidadTabProps {
  data: BIRentabilidadResponse | null;
  loading: boolean;
  onOpenHotel360: (hotelId: number, hotelNombre: string) => void;
}

const CUADRANTE_COLOR: Record<string, string> = {
  Estrella: '#10b981',
  'Vaca Lechera': '#38bdf8',
  'En Riesgo': '#f59e0b',
  'A Revisar': '#f43f5e',
};

export const BIRentabilidadTab: React.FC<BIRentabilidadTabProps> = ({
  data,
  loading,
  onOpenHotel360,
}) => {
  // Simulador What-If
  const [deltaTarifaPct, setDeltaTarifaPct] = useState<number>(0);
  const [deltaCostosPct, setDeltaCostosPct] = useState<number>(0);
  const [reduccionRelavadoPct, setReduccionRelavadoPct] = useState<number>(0);

  const sim = useMemo(() => {
    if (!data) return null;
    const factSim = data.facturacion_total * (1 + deltaTarifaPct / 100);
    const ahorroRelavado = data.costo_relavado_extra * (reduccionRelavadoPct / 100);
    const costoBaseSinRel = Math.max(0, data.costo_total - data.costo_relavado_extra);
    const costoSim = (costoBaseSinRel + (data.costo_relavado_extra - ahorroRelavado)) * (1 + deltaCostosPct / 100);
    const margenSim = factSim - costoSim;
    const margenPctSim = factSim > 0 ? (margenSim / factSim) * 100 : 0;
    const impacto = margenSim - data.margen_neto;
    return { factSim, costoSim, margenSim, margenPctSim, impacto };
  }, [data, deltaTarifaPct, deltaCostosPct, reduccionRelavadoPct]);

  if (loading && !data) {
    return <div className="card p-12 text-center text-sm text-[var(--muted)]">Calculando Unit Economics…</div>;
  }
  if (!data) return null;

  const waterfallChartData = data.waterfall.map((w) => ({
    label: w.label,
    valor: Math.abs(w.amount),
    amount: w.amount,
    fill: w.type === 'revenue' ? '#48c0b0' : w.type === 'margin' ? '#10b981' : '#f43f5e',
  }));

  return (
    <div className="page-stack">
      {/* KPIs Financieros Unit Economics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <article className="card kpi">
          <div className="kpi-top">
            <span>Facturación Bruta</span>
            <DollarSign className="h-4 w-4 text-[var(--aqua)]" />
          </div>
          <div className="kpi-value">
            <strong style={{ color: 'var(--aqua)' }}>{formatCurrency(data.facturacion_total)}</strong>
          </div>
          <div className="kpi-foot">
            <small>Precios históricos vigentes</small>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Costo Operativo Directo</span>
            <Layers className="h-4 w-4 text-[var(--red)]" />
          </div>
          <div className="kpi-value">
            <strong className="text-rose-400">{formatCurrency(data.costo_total)}</strong>
          </div>
          <div className="kpi-foot">
            <small>
              Q: {formatCurrency(data.costo_quimico)} · E: {formatCurrency(data.costo_energia)}
            </small>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Margen de Contribución Neto</span>
            <TrendingUp className="h-4 w-4 text-[var(--green)]" />
          </div>
          <div className="kpi-value">
            <strong className="text-[var(--green)]">{formatCurrency(data.margen_neto)}</strong>
          </div>
          <div className="kpi-foot">
            <span className={`status ${data.margen_pct >= data.meta_margen_pct ? 'green' : 'amber'}`}>
              {data.margen_pct.toFixed(1)}% (meta {data.meta_margen_pct.toFixed(0)}%)
            </span>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Sobrecosto por Relavado</span>
            <AlertTriangle className="h-4 w-4 text-[var(--amber)]" />
          </div>
          <div className="kpi-value">
            <strong className="text-[var(--amber)]">{formatCurrency(data.costo_relavado_extra)}</strong>
          </div>
          <div className="kpi-foot">
            <small>Erosión directa de margen</small>
          </div>
        </article>
      </section>

      {/* Waterfall + Cuadrante BCG */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Waterfall Ingresos vs Costos (5 cols) */}
        <article className="card lg:col-span-5 p-4 sm:p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--text)]">Estructura de Costos y Margen</h3>
            <p className="text-xs text-[var(--muted)]">Descomposición desde Facturación Bruta hasta Margen Neto</p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfallChartData} margin={{ top: 10, right: 12, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                <YAxis stroke="#64748b" fontSize={10} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                  formatter={(_v: number, _n: string, item: { payload?: { amount?: number } }) => [
                    formatCurrency(item?.payload?.amount ?? 0),
                    'Importe',
                  ]}
                />
                <Bar dataKey="valor" radius={[6, 6, 0, 0]}>
                  {waterfallChartData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        {/* Cuadrante BCG: Volumen vs Margen % (7 cols) */}
        <article className="card lg:col-span-7 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)] flex items-center gap-2">
                <Award className="h-4 w-4 text-[var(--aqua)]" />
                Matriz BCG de Rentabilidad (Volumen vs Margen %)
              </h3>
              <p className="text-xs text-[var(--muted)]">
                Clic en un punto para abrir la Ficha 360° del cliente
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
              {Object.entries(CUADRANTE_COLOR).map(([k, col]) => (
                <span key={k} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--surface-2)] border border-[var(--border)]">
                  <i className="w-2 h-2 rounded-full" style={{ backgroundColor: col }} />
                  {k}
                </span>
              ))}
            </div>
          </div>
          <div className="h-64 w-full">
            {data.hoteles.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--muted)]">Sin datos para graficar</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 16, left: 0, bottom: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis type="number" dataKey="prendas_totales" name="Prendas" stroke="#64748b" fontSize={10} />
                  <YAxis type="number" dataKey="margen_pct" name="Margen %" stroke="#64748b" fontSize={10} unit="%" />
                  <ReferenceLine y={data.meta_margen_pct} stroke="#10b981" strokeDasharray="4 4" />
                  <Tooltip
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ payload }) => {
                      if (!payload?.length) return null;
                      const d = payload[0].payload;
                      return (
                        <div className="bg-slate-950 border border-slate-700 p-2.5 rounded-xl text-xs space-y-1 shadow-xl">
                          <div className="font-bold text-white">{d.hotel}</div>
                          <div className="text-slate-300">Cuadrante: <b className="text-triton-aqua">{d.cuadrante}</b></div>
                          <div className="text-slate-300">Volumen: <b>{formatNumber(d.prendas_totales)} u.</b></div>
                          <div className="text-slate-300">Facturación: <b>{formatCurrency(d.facturacion)}</b></div>
                          <div className="text-slate-300">Margen Neto: <b className="text-emerald-400">{formatCurrency(d.margen_neto)} ({d.margen_pct}%)</b></div>
                        </div>
                      );
                    }}
                  />
                  <Scatter
                    data={data.hoteles}
                    className="cursor-pointer"
                    onClick={(node: { hotel_id?: number; hotel?: string }) => {
                      if (node?.hotel_id && node?.hotel) onOpenHotel360(node.hotel_id, node.hotel);
                    }}
                  >
                    {data.hoteles.map((h) => (
                      <Cell key={h.hotel_id} fill={CUADRANTE_COLOR[h.cuadrante] || '#48c0b0'} />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>
      </section>

      {/* Simulador What-If Interactivo */}
      {sim && (
        <article className="card p-4 sm:p-5 border border-[var(--aqua)]/30 bg-[var(--aqua)]/5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4 text-[var(--aqua)]" />
              <div>
                <h3 className="text-sm font-bold text-[var(--text)]">Simulador Gerencial &ldquo;What-If&rdquo;</h3>
                <p className="text-xs text-[var(--muted)]">
                  Proyectá el impacto en tu Margen Neto ajustando tarifas, costos de insumos o reduciendo relavados
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDeltaTarifaPct(0);
                setDeltaCostosPct(0);
                setReduccionRelavadoPct(0);
              }}
              className="btn secondary !py-1 !px-2.5 !text-xs"
            >
              Resetear
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <label className="space-y-1.5 block">
                <div className="flex justify-between font-semibold">
                  <span>Ajuste Tarifario</span>
                  <span style={{ color: 'var(--aqua)' }}>{deltaTarifaPct >= 0 ? `+${deltaTarifaPct}%` : `${deltaTarifaPct}%`}</span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={40}
                  step={1}
                  value={deltaTarifaPct}
                  onChange={(e) => setDeltaTarifaPct(Number(e.target.value))}
                  className="w-full accent-[var(--aqua)]"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex justify-between font-semibold">
                  <span>Inflación Costos</span>
                  <span className="text-rose-400">{deltaCostosPct >= 0 ? `+${deltaCostosPct}%` : `${deltaCostosPct}%`}</span>
                </div>
                <input
                  type="range"
                  min={-15}
                  max={40}
                  step={1}
                  value={deltaCostosPct}
                  onChange={(e) => setDeltaCostosPct(Number(e.target.value))}
                  className="w-full accent-rose-400"
                />
              </label>

              <label className="space-y-1.5 block">
                <div className="flex justify-between font-semibold">
                  <span>Reducción Relavado</span>
                  <span className="text-emerald-400">-{reduccionRelavadoPct}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={reduccionRelavadoPct}
                  onChange={(e) => setReduccionRelavadoPct(Number(e.target.value))}
                  className="w-full accent-emerald-400"
                />
              </label>
            </div>

            <div className="lg:col-span-5 grid grid-cols-3 gap-2.5">
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Facturación Sim.</span>
                <strong className="text-sm font-black text-[var(--text)] numeric">{formatCurrency(sim.factSim)}</strong>
              </div>
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Margen Sim.</span>
                <strong className="text-sm font-black text-[var(--green)] numeric">
                  {formatCurrency(sim.margenSim)} ({sim.margenPctSim.toFixed(1)}%)
                </strong>
              </div>
              <div className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <span className="text-[10px] uppercase font-bold text-[var(--muted)] block">Impacto Neto</span>
                <strong className={`text-sm font-black numeric ${sim.impacto >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>
                  {sim.impacto >= 0 ? '+' : ''}
                  {formatCurrency(sim.impacto)}
                </strong>
              </div>
            </div>
          </div>
        </article>
      )}

      {/* Tablas de Rentabilidad por Hotel y por Prenda */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <article className="card table-card xl:col-span-7">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Unit Economics por Hotel</h3>
              <p className="text-xs text-[var(--muted)]">Desglose de costos directos y clasificación estratégica</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Hotel</th>
                  <th className="text-right">Facturación</th>
                  <th className="text-right">Costos</th>
                  <th className="text-right">Margen</th>
                  <th>Cuadrante</th>
                </tr>
              </thead>
              <tbody>
                {data.hoteles.map((h) => (
                  <tr
                    key={h.hotel_id}
                    onClick={() => onOpenHotel360(h.hotel_id, h.hotel)}
                    className="cursor-pointer hover:bg-[var(--surface-2)]"
                  >
                    <td>
                      <strong>{h.hotel}</strong>
                      <div className="text-[10px] text-[var(--muted)]">{formatNumber(h.prendas_totales)} u. · {h.kilos_estimados} kg</div>
                    </td>
                    <td className="numeric text-right font-semibold">{formatCurrency(h.facturacion)}</td>
                    <td className="numeric text-right text-[var(--muted)]">{formatCurrency(h.costo_total)}</td>
                    <td className="numeric text-right">
                      <span className="font-bold text-[var(--green)]">{formatCurrency(h.margen_neto)}</span>{' '}
                      <span className="text-[11px] text-[var(--muted)]">({h.margen_pct.toFixed(1)}%)</span>
                    </td>
                    <td>
                      <span
                        className="status"
                        style={{
                          color: CUADRANTE_COLOR[h.cuadrante] || 'var(--aqua)',
                          borderColor: CUADRANTE_COLOR[h.cuadrante] || 'var(--aqua)',
                        }}
                      >
                        {h.cuadrante}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="card table-card xl:col-span-5">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Rentabilidad por Prenda</h3>
              <p className="text-xs text-[var(--muted)]">Contribución neta por tipo de artículo</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Prenda</th>
                  <th className="text-right">Vol.</th>
                  <th className="text-right">Margen</th>
                  <th className="text-right">% Mg</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((it) => (
                  <tr key={it.item_id}>
                    <td>
                      <strong>{it.nombre}</strong>
                      <div className="text-[10px] text-[var(--muted)]">{it.sector} · {it.categoria}</div>
                    </td>
                    <td className="numeric text-right">{formatNumber(it.prendas_totales)}</td>
                    <td className="numeric text-right font-bold text-[var(--green)]">{formatCurrency(it.margen_neto)}</td>
                    <td className="numeric text-right font-semibold">{it.margen_pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
};
