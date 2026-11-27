import React from 'react';
import { RotateCcw, AlertOctagon, ShieldCheck, Clock, DollarSign } from 'lucide-react';
import {
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from 'recharts';
import { BICalidadSLAResponse } from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';

interface BICalidadSLATabProps {
  data: BICalidadSLAResponse | null;
  loading: boolean;
  onOpenHotel360: (hotelId: number, hotelNombre: string) => void;
}

export const BICalidadSLATab: React.FC<BICalidadSLATabProps> = ({ data, loading, onOpenHotel360 }) => {
  if (loading && !data) {
    return <div className="card p-12 text-center text-sm text-[var(--muted)]">Analizando calidad y SLA…</div>;
  }
  if (!data) return null;

  return (
    <div className="page-stack">
      {/* KPIs Calidad & SLA */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        <article className="card kpi">
          <div className="kpi-top">
            <span>Tasa de Relavado</span>
            <RotateCcw className="h-4 w-4 text-[var(--amber)]" />
          </div>
          <div className="kpi-value">
            <strong>{data.tasa_relavado_pct.toFixed(1)}%</strong>
            <small>{formatNumber(data.total_relavado)} u.</small>
          </div>
          <div className="kpi-foot">
            <span className={`status ${data.tasa_relavado_pct > data.umbral_relavado_pct ? 'red' : 'green'}`}>
              Umbral ≤ {data.umbral_relavado_pct}%
            </span>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Tasa de Roturas</span>
            <AlertOctagon className="h-4 w-4 text-[var(--red)]" />
          </div>
          <div className="kpi-value">
            <strong>{data.tasa_rotura_pct.toFixed(1)}%</strong>
            <small>{formatNumber(data.total_rotas)} u.</small>
          </div>
          <div className="kpi-foot">
            <span className={`status ${data.tasa_rotura_pct > data.umbral_rotura_pct ? 'red' : 'green'}`}>
              Umbral ≤ {data.umbral_rotura_pct}%
            </span>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Sobrecosto Relavado</span>
            <DollarSign className="h-4 w-4 text-[var(--amber)]" />
          </div>
          <div className="kpi-value">
            <strong className="text-[var(--amber)]">{formatCurrency(data.costo_relavado_extra)}</strong>
          </div>
          <div className="kpi-foot">
            <small>Doble ciclo de insumos/energía</small>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Exactitud Remitos</span>
            <ShieldCheck className="h-4 w-4 text-[var(--green)]" />
          </div>
          <div className="kpi-value">
            <strong>{data.sla.remitos_conciliados > 0 ? `${data.sla.exactitud_pct.toFixed(1)}%` : 'N/A'}</strong>
          </div>
          <div className="kpi-foot">
            <small>
              {data.sla.remitos_con_diferencia} con dif. / {data.sla.remitos_conciliados} conciliados
            </small>
          </div>
        </article>

        <article className="card kpi">
          <div className="kpi-top">
            <span>Lead Time &amp; SLA</span>
            <Clock className="h-4 w-4 text-[var(--blue)]" />
          </div>
          <div className="kpi-value">
            <strong>{data.sla.ciclos_medidos > 0 ? `${data.sla.lead_time_promedio_hs.toFixed(1)}h` : 'Sin cierre'}</strong>
          </div>
          <div className="kpi-foot">
            <small>
              SLA ≤ {data.sla_objetivo_horas}h ({data.sla.cumplimiento_sla_pct.toFixed(0)}% OK)
            </small>
          </div>
        </article>
      </section>

      {/* Gráfico Tendencia de Calidad + Calidad por Prenda */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <article className="card lg:col-span-7 p-4 sm:p-5">
          <div className="mb-3">
            <h3 className="text-sm font-bold text-[var(--text)]">Evolución de Reprocesos y Roturas</h3>
            <p className="text-xs text-[var(--muted)]">Unidades relavadas y dadas de baja por jornada</p>
          </div>
          <div className="h-64 w-full">
            {data.tendencia_calidad.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[var(--muted)]">Sin datos de calidad en el período</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={data.tendencia_calidad} margin={{ top: 5, right: 12, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" stroke="#64748b" fontSize={10} />
                  <YAxis stroke="#64748b" fontSize={10} />
                  <Tooltip
                    contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="prendas_relavado" name="Relavados" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="prendas_rotas" name="Rotas / Bajas" stroke="#ef4444" strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </article>

        <article className="card table-card lg:col-span-5">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Incidencias por Prenda</h3>
              <p className="text-xs text-[var(--muted)]">Dónde se concentra el relavado y la merma</p>
            </div>
          </div>
          <div className="table-scroll max-h-72">
            <table>
              <thead>
                <tr>
                  <th>Prenda</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Relav.</th>
                  <th className="text-right">Rotas</th>
                </tr>
              </thead>
              <tbody>
                {data.por_item.map((it) => (
                  <tr key={it.item_id}>
                    <td>
                      <strong>{it.item}</strong>
                      <span className="text-[10px] text-[var(--muted)] ml-1.5">({it.sector})</span>
                    </td>
                    <td className="numeric text-right">{formatNumber(it.prendas_totales)}</td>
                    <td className="numeric text-right text-[var(--amber)] font-bold">
                      {it.prendas_relavado} ({it.tasa_relavado_pct.toFixed(1)}%)
                    </td>
                    <td className="numeric text-right text-[var(--red)] font-bold">
                      {it.prendas_rotas} ({it.tasa_rotura_pct.toFixed(1)}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      </section>

      {/* Auditoría por Hotel + Trazabilidad de Ciclos SLA */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <article className="card table-card xl:col-span-6">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Calidad y Conciliación por Hotel</h3>
              <p className="text-xs text-[var(--muted)]">Relavado, sobrecosto y diferencias de remitos</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Hotel</th>
                  <th className="text-right">Relavado</th>
                  <th className="text-right">Rotas</th>
                  <th className="text-right">Sobrecosto</th>
                  <th className="text-right">Dif. Remitos</th>
                </tr>
              </thead>
              <tbody>
                {data.por_hotel.map((h) => (
                  <tr
                    key={h.hotel_id}
                    onClick={() => onOpenHotel360(h.hotel_id, h.hotel)}
                    className="cursor-pointer hover:bg-[var(--surface-2)]"
                  >
                    <td>
                      <strong>{h.hotel}</strong>
                      <div className="text-[10px] text-[var(--muted)]">{formatNumber(h.prendas_totales)} prendas</div>
                    </td>
                    <td className="numeric text-right">
                      <span className={`status ${h.tasa_relavado_pct > data.umbral_relavado_pct ? 'red' : 'green'}`}>
                        {h.tasa_relavado_pct.toFixed(1)}% ({h.prendas_relavado})
                      </span>
                    </td>
                    <td className="numeric text-right">{h.prendas_rotas} ({h.tasa_rotura_pct.toFixed(1)}%)</td>
                    <td className="numeric text-right font-semibold text-[var(--amber)]">
                      {formatCurrency(h.costo_relavado_extra)}
                    </td>
                    <td className="numeric text-right">
                      {h.total_remitos > 0 ? `${h.remitos_con_diferencia}/${h.total_remitos} (${h.diferencia_acumulada >= 0 ? '+' : ''}${h.diferencia_acumulada})` : '-'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>

        <article className="card table-card xl:col-span-6">
          <div className="table-heading">
            <div>
              <h3 className="text-sm font-bold text-[var(--text)]">Trazabilidad de Tiempos de Ciclo (SLA)</h3>
              <p className="text-xs text-[var(--muted)]">Medición real desde emisión del remito hasta validación/entrega</p>
            </div>
          </div>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Remito</th>
                  <th>Hotel</th>
                  <th className="text-right">Decl / Proc</th>
                  <th className="text-right">Ciclo (hs)</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {data.ciclos_recientes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-[var(--muted)]">
                      No hay remitos registrados en el período seleccionado.
                    </td>
                  </tr>
                ) : (
                  data.ciclos_recientes.map((c) => (
                    <tr key={c.envio_id}>
                      <td className="font-mono text-xs">
                        {c.numero_remito || c.codigo_qr}
                        <div className="text-[10px] text-[var(--muted)]">{c.fecha}</div>
                      </td>
                      <td><strong>{c.hotel}</strong></td>
                      <td className="numeric text-right">
                        {c.total_declarado} / {c.total_procesado}
                        {c.diferencia_prendas !== 0 && (
                          <span className="ml-1 text-rose-400 font-bold">({c.diferencia_prendas > 0 ? `+${c.diferencia_prendas}` : c.diferencia_prendas})</span>
                        )}
                      </td>
                      <td className="numeric text-right font-semibold">
                        {c.horas_ciclo_total != null ? `${c.horas_ciclo_total.toFixed(1)}h` : 'En curso'}
                      </td>
                      <td>
                        <span className={`status ${c.estado_conciliacion === 'validado_con_diferencia' ? 'amber' : c.cumple_sla === false ? 'red' : 'green'}`}>
                          {c.estado_conciliacion}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </article>
      </section>
    </div>
  );
};
