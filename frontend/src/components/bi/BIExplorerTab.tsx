import React, { useState, useEffect, useCallback } from 'react';
import {
  Table2,
  BarChart3,
  LineChart as LineChartIcon,
  PieChart as PieChartIcon,
  Grid3X3,
  Play,
  BookmarkPlus,
  Trash2,
  FileSpreadsheet,
  Download,
  Bookmark,
} from 'lucide-react';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../../api/client';
import {
  BIMetaResponse,
  BIQueryFilters,
  BIQueryRequest,
  BIQueryResponse,
  BISavedView,
} from '../../types';
import { formatCurrency, formatNumber } from '../../utils/formatters';

const COLORS = ['#48c0b0', '#2589c7', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#38bdf8'];

interface BIExplorerTabProps {
  meta: BIMetaResponse | null;
  fechaDesde?: string;
  fechaHasta?: string;
  compare: 'none' | 'previous_period' | 'year_over_year';
  filters: BIQueryFilters;
  savedViews: BISavedView[];
  onViewsChanged: () => void;
}

type VizMode = 'table' | 'pivot' | 'bar' | 'line' | 'pie';

export const BIExplorerTab: React.FC<BIExplorerTabProps> = ({
  meta,
  fechaDesde,
  fechaHasta,
  compare,
  filters,
  savedViews,
  onViewsChanged,
}) => {
  const [rowDim, setRowDim] = useState<string>('hotel');
  const [pivotDim, setPivotDim] = useState<string>('fecha_mes');
  const [selectedMetrics, setSelectedMetrics] = useState<string[]>([
    'facturacion_bruta',
    'margen_neto',
    'prendas_totales',
  ]);
  const [vizMode, setVizMode] = useState<VizMode>('pivot');
  const [result, setResult] = useState<BIQueryResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [saveName, setSaveName] = useState<string>('');
  const [savingView, setSavingView] = useState<boolean>(false);

  const buildRequest = useCallback((): BIQueryRequest => {
    return {
      fecha_desde: fechaDesde,
      fecha_hasta: fechaHasta,
      compare,
      dimensions: [rowDim],
      pivot_dimension: vizMode === 'pivot' && pivotDim && pivotDim !== rowDim ? pivotDim : undefined,
      metrics: selectedMetrics.length > 0 ? selectedMetrics : ['facturacion_bruta'],
      filters,
      limit: 200,
    };
  }, [fechaDesde, fechaHasta, compare, rowDim, pivotDim, vizMode, selectedMetrics, filters]);

  const runQuery = useCallback(async (overrideReq?: BIQueryRequest) => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.queryBI(overrideReq || buildRequest());
      setResult(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error ejecutando consulta BI');
    } finally {
      setLoading(false);
    }
  }, [buildRequest]);

  useEffect(() => {
    void runQuery();
  }, [runQuery]);

  const toggleMetric = (mId: string) => {
    setSelectedMetrics((prev) => {
      if (prev.includes(mId)) {
        return prev.length > 1 ? prev.filter((x) => x !== mId) : prev;
      }
      if (prev.length >= 5) return prev;
      return [...prev, mId];
    });
  };

  const formatMetricVal = (metricId: string, val: number) => {
    const def = meta?.metrics.find((m) => m.id === metricId);
    if (!def) return formatNumber(val);
    if (def.format === 'currency') return formatCurrency(val);
    if (def.format === 'percent') return `${val.toFixed(1)}%`;
    if (def.format === 'kg') return `${formatNumber(Math.round(val))} kg`;
    return formatNumber(Math.round(val));
  };

  const handleSaveView = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!saveName.trim()) return;
    setSavingView(true);
    try {
      await api.createBIView({
        nombre: saveName.trim(),
        descripcion: `Filas: ${rowDim}${pivotDim ? ` × ${pivotDim}` : ''} · Métricas: ${selectedMetrics.join(', ')}`,
        tipo: 'explorer',
        config: {
          rowDim,
          pivotDim,
          selectedMetrics,
          vizMode,
        },
        pinned_dashboard: false,
      });
      setSaveName('');
      onViewsChanged();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Error guardando vista');
    } finally {
      setSavingView(false);
    }
  };

  const handleLoadView = (v: BISavedView) => {
    const cfg = v.config as {
      rowDim?: string;
      pivotDim?: string;
      selectedMetrics?: string[];
      vizMode?: VizMode;
    };
    if (cfg.rowDim) setRowDim(cfg.rowDim);
    if (cfg.pivotDim !== undefined) setPivotDim(cfg.pivotDim);
    if (Array.isArray(cfg.selectedMetrics) && cfg.selectedMetrics.length > 0) {
      setSelectedMetrics(cfg.selectedMetrics);
    }
    if (cfg.vizMode) setVizMode(cfg.vizMode);
  };

  const handleDeleteView = async (id: number) => {
    try {
      await api.deleteBIView(id);
      onViewsChanged();
    } catch {
      /* ignore */
    }
  };

  const explorerSaved = savedViews.filter((v) => v.tipo === 'explorer');
  const dims = meta?.dimensions || [];
  const mets = meta?.metrics || [];
  const primaryMetric = selectedMetrics[0] || 'facturacion_bruta';

  return (
    <div className="page-stack">
      {/* Constructor Declarativo sin SQL */}
      <article className="card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[var(--text)]">Explorador Ad-Hoc &amp; Tabla Dinámica (Pivot)</h3>
            <p className="text-xs text-[var(--muted)]">
              Combiná cualquier dimensión y métrica sobre la capa semántica sin escribir SQL
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="segmented !p-0.5">
              {(
                [
                  { id: 'pivot', label: 'Pivot', icon: Grid3X3 },
                  { id: 'table', label: 'Tabla', icon: Table2 },
                  { id: 'bar', label: 'Barras', icon: BarChart3 },
                  { id: 'line', label: 'Líneas', icon: LineChartIcon },
                  { id: 'pie', label: 'Torta', icon: PieChartIcon },
                ] as const
              ).map((v) => {
                const Icon = v.icon;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => setVizMode(v.id)}
                    className={`!py-1 !px-2.5 !text-xs flex items-center gap-1 ${vizMode === v.id ? 'active' : ''}`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => api.exportBI({ format: 'xlsx', title: `Explorador_${rowDim}`, query: buildRequest() })}
              className="btn primary !py-1.5 !px-3 !text-xs"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => api.exportBI({ format: 'csv', title: `Explorador_${rowDim}`, query: buildRequest() })}
              className="btn secondary !py-1.5 !px-3 !text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          </div>
        </div>

        {/* Selectores de Filas, Columnas Pivot y Métricas */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-3 space-y-1.5">
            <span className="font-bold text-[var(--muted)] uppercase text-[10px] tracking-wider block">
              Dimensión Principal (Filas / Eje X)
            </span>
            <select
              value={rowDim}
              onChange={(e) => setRowDim(e.target.value)}
              className="w-full h-9 rounded-xl px-3 border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] font-semibold"
            >
              {dims.map((d) => (
                <option key={d.id} value={d.id}>
                  [{d.group}] {d.label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 space-y-1.5">
            <span className="font-bold text-[var(--muted)] uppercase text-[10px] tracking-wider block">
              Columna Pivot (Matriz Dinámica)
            </span>
            <select
              value={pivotDim}
              onChange={(e) => setPivotDim(e.target.value)}
              disabled={vizMode !== 'pivot'}
              className="w-full h-9 rounded-xl px-3 border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] font-semibold disabled:opacity-50"
            >
              <option value="">Sin desglose en columnas</option>
              {dims
                .filter((d) => d.id !== rowDim)
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    [{d.group}] {d.label}
                  </option>
                ))}
            </select>
          </div>

          <div className="lg:col-span-6 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--muted)] uppercase text-[10px] tracking-wider">
                Métricas (hasta 5 · la 1ª define el Pivot/Torta)
              </span>
              <button
                type="button"
                onClick={() => void runQuery()}
                disabled={loading}
                className="text-[11px] font-bold text-[var(--aqua)] flex items-center gap-1 hover:underline"
              >
                <Play className="h-3 w-3" />
                Ejecutar
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {mets.map((m) => {
                const active = selectedMetrics.includes(m.id);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => toggleMetric(m.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all ${
                      active
                        ? 'bg-[var(--aqua)]/20 text-[var(--aqua)] border-[var(--aqua)]/50'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] border-[var(--border)] hover:text-[var(--text)]'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Guardar / Cargar Vistas */}
        <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-bold text-[var(--muted)] flex items-center gap-1">
              <Bookmark className="h-3.5 w-3.5 text-[var(--aqua)]" />
              Vistas Guardadas:
            </span>
            {explorerSaved.length === 0 ? (
              <span className="text-[11px] text-[var(--muted)]">Aún no guardaste ninguna vista</span>
            ) : (
              explorerSaved.map((v) => (
                <div
                  key={v.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--surface-2)] border border-[var(--border)] text-[11px]"
                >
                  <button
                    type="button"
                    onClick={() => handleLoadView(v)}
                    className="font-semibold text-[var(--text)] hover:text-[var(--aqua)]"
                  >
                    {v.nombre}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteView(v.id)}
                    className="text-[var(--muted)] hover:text-rose-400 ml-0.5"
                    title="Eliminar vista"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSaveView} className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="Nombre para guardar vista..."
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              className="h-8 rounded-lg px-2.5 text-xs border border-[var(--border)] bg-[var(--surface-2)] text-[var(--text)] w-48"
            />
            <button type="submit" disabled={savingView || !saveName.trim()} className="btn secondary !py-1 !px-2.5 !text-xs">
              <BookmarkPlus className="h-3.5 w-3.5" />
              <span>Guardar</span>
            </button>
          </form>
        </div>
      </article>

      {error && (
        <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs">{error}</div>
      )}

      {/* Resultados Totales */}
      {result && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {result.metrics.map((mId) => {
            const def = mets.find((m) => m.id === mId);
            const delta = result.deltas?.[mId];
            return (
              <div key={mId} className="card p-3.5">
                <span className="text-[10px] font-bold uppercase text-[var(--muted)] block truncate">
                  {def?.label || mId}
                </span>
                <strong className="text-base font-black text-[var(--text)] numeric block mt-1">
                  {formatMetricVal(mId, result.totals[mId] ?? 0)}
                </strong>
                {delta != null && (
                  <span className={`text-[11px] font-bold ${delta >= 0 ? 'text-[var(--green)]' : 'text-[var(--red)]'}`}>
                    {delta >= 0 ? '+' : ''}
                    {delta.toFixed(1)}% vs ant.
                  </span>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* Lienzo de Resultado */}
      <article className="card p-4 sm:p-5">
        {loading ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">Consultando capa semántica…</div>
        ) : !result || result.rows.length === 0 ? (
          <div className="py-12 text-center text-sm text-[var(--muted)]">
            No hay registros para la combinación de filtros y período seleccionada.
          </div>
        ) : vizMode === 'pivot' && result.pivot ? (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>{dims.find((d) => d.id === result.pivot?.row_dimension)?.label || result.pivot.row_dimension}</th>
                  {result.pivot.col_keys.map((ck) => (
                    <th key={ck} className="text-right">
                      {ck}
                    </th>
                  ))}
                  <th className="text-right">TOTAL</th>
                </tr>
              </thead>
              <tbody>
                {result.pivot.row_keys.map((rk) => (
                  <tr key={rk}>
                    <td>
                      <strong>{rk || '(Sin dato)'}</strong>
                    </td>
                    {result.pivot!.col_keys.map((ck) => {
                      const val = result.pivot!.cells[rk]?.[ck] || 0;
                      const maxV = result.pivot!.max_val || 1;
                      const intensity = val > 0 ? Math.min(0.35, (val / maxV) * 0.35) : 0;
                      return (
                        <td
                          key={ck}
                          className="numeric text-right"
                          style={intensity > 0 ? { backgroundColor: `rgba(72, 192, 176, ${intensity.toFixed(2)})` } : undefined}
                        >
                          {val > 0 ? formatMetricVal(result.pivot!.metric, val) : '-'}
                        </td>
                      );
                    })}
                    <td className="numeric text-right font-black" style={{ color: 'var(--aqua)' }}>
                      {formatMetricVal(result.pivot!.metric, result.pivot!.row_totals[rk] || 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-black bg-[var(--surface-2)]">
                  <td>TOTAL GENERAL</td>
                  {result.pivot.col_keys.map((ck) => (
                    <td key={ck} className="numeric text-right">
                      {formatMetricVal(result.pivot!.metric, result.pivot!.col_totals[ck] || 0)}
                    </td>
                  ))}
                  <td className="numeric text-right" style={{ color: 'var(--aqua)' }}>
                    {formatMetricVal(result.pivot.metric, result.pivot.grand_total)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : vizMode === 'bar' ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.rows.slice(0, 20)} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey={rowDim} stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {result.metrics.map((mId, idx) => (
                  <Bar
                    key={mId}
                    dataKey={mId}
                    name={mets.find((m) => m.id === mId)?.label || mId}
                    fill={COLORS[idx % COLORS.length]}
                    radius={[4, 4, 0, 0]}
                  />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        ) : vizMode === 'line' ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.rows} margin={{ top: 10, right: 16, left: 0, bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey={rowDim} stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                {result.metrics.map((mId, idx) => (
                  <Line
                    key={mId}
                    type="monotone"
                    dataKey={mId}
                    name={mets.find((m) => m.id === mId)?.label || mId}
                    stroke={COLORS[idx % COLORS.length]}
                    strokeWidth={2.5}
                    dot={{ r: 3 }}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : vizMode === 'pie' ? (
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={result.rows.slice(0, 10)}
                  dataKey={primaryMetric}
                  nameKey={rowDim}
                  innerRadius={55}
                  outerRadius={105}
                  paddingAngle={3}
                >
                  {result.rows.slice(0, 10).map((_, idx) => (
                    <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: '#141820', borderColor: '#2a313d', borderRadius: '0.75rem', color: '#e8eef4', fontSize: '12px' }}
                  formatter={(val: number) => [formatMetricVal(primaryMetric, val), mets.find((m) => m.id === primaryMetric)?.label || primaryMetric]}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {result.dimensions.map((d) => (
                    <th key={d}>{dims.find((x) => x.id === d)?.label || d}</th>
                  ))}
                  {result.metrics.map((m) => (
                    <th key={m} className="text-right">
                      {mets.find((x) => x.id === m)?.label || m}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r, idx) => (
                  <tr key={idx}>
                    {result.dimensions.map((d) => (
                      <td key={d}>
                        <strong>{String(r[d] || '(Sin dato)')}</strong>
                      </td>
                    ))}
                    {result.metrics.map((m) => (
                      <td key={m} className="numeric text-right font-semibold">
                        {formatMetricVal(m, Number(r[m] || 0))}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  );
};
