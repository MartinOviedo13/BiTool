import React, { useEffect, useState, useMemo } from 'react';
import {
  Sparkles,
  AlertTriangle,
  CheckCircle,
  BrainCircuit,
  Building,
  ShieldAlert,
} from 'lucide-react';
import { api } from '../../api/client';
import { ResumenGeneral, RankingHotel, Item } from '../../types';
import { formatCurrency, formatNumber, formatPercent } from '../../utils/formatters';
import { ChatWidget } from './ChatWidget';

export const AIInsightsView: React.FC = () => {
  const [resumen, setResumen] = useState<ResumenGeneral | null>(null);
  const [ranking, setRanking] = useState<RankingHotel[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const [resumenData, rankingData, itemsData] = await Promise.all([
          api.getResumen(),
          api.getRankingHoteles({ limit: 5 }),
          api.getItems(),
        ]);
        setResumen(resumenData);
        setRanking(rankingData);
        setItems(itemsData);
      } catch (err) {
        console.error('Error cargando métricas para IA:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const relavadoRatio = useMemo(() => {
    if (!resumen || resumen.cantidad_total === 0) return 0;
    return resumen.cantidad_relavado / resumen.cantidad_total;
  }, [resumen]);

  const unpricedItems = useMemo(() => {
    return items.filter((i) => i.se_factura && (i.precio_unitario == null || i.precio_unitario <= 0));
  }, [items]);

  return (
    <div className="page-stack">
      {/* Top Banner (.ai-banner Figma Make) */}
      <section className="ai-banner">
        <div className="ai-symbol">
          <BrainCircuit className="h-6 w-6 animate-pulse" />
        </div>
        <div className="ai-copy">
          <div>
            <span>MÓDULO DE IA &amp; BUSINESS INTELLIGENCE</span>
            <span className="status blue">Gemini 3.8 Flash &bull; MCP Conectado</span>
            <span className="status green">
              <i className="pulse" />
              9 Herramientas en Vivo
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-black text-white tracking-tight mt-1.5">
            Diagnóstico Automatizado &amp; Análisis en Lenguaje Natural
          </h2>
          <p>
            El Asistente opera mediante el estándar Model Context Protocol (MCP) conectando Gemini a 9 herramientas de auditoría en tiempo real (KPIs, Ficha 360, remitos, calidad, tarifas y proyección de personal). Hacé preguntas en lenguaje natural para auditar la operatoria.
          </p>
        </div>
      </section>

      {/* Acciones Rápidas Copilot */}
      <article className="card p-4">
        <div className="card-head mb-3 items-center">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--aqua)]" />
            <div>
              <h3>Acciones Rápidas Copilot</h3>
              <p>9 Herramientas de Auditoría Disponibles</p>
            </div>
          </div>
          <span className="status blue">MCP Activo</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col justify-between">
            <div className="text-xs font-bold text-[var(--text)] mb-1">Previsión Predictiva de Demanda</div>
            <p className="text-xs text-[var(--muted)]">Proyección de prendas y dotación de personal para el próximo fin de semana.</p>
            <span className="text-[11px] font-bold mt-2 flex items-center gap-1" style={{ color: 'var(--aqua)' }}>Preguntar en chat &rarr;</span>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col justify-between">
            <div className="text-xs font-bold text-[var(--text)] mb-1">Unit Economics &amp; Margen Neto</div>
            <p className="text-xs text-[var(--muted)]">Análisis de rentabilidad por cliente deduciendo costos de gas, agua y flete.</p>
            <span className="text-[11px] font-bold mt-2 flex items-center gap-1" style={{ color: 'var(--aqua)' }}>Preguntar en chat &rarr;</span>
          </div>
          <div className="p-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] flex flex-col justify-between">
            <div className="text-xs font-bold text-[var(--text)] mb-1">Dossier Ejecutivo &amp; Heatmaps</div>
            <p className="text-xs text-[var(--muted)]">Generación interactiva de gráficos en Canvas y exportación a PDF / Excel.</p>
            <span className="text-[11px] font-bold mt-2 flex items-center gap-1" style={{ color: 'var(--aqua)' }}>Preguntar en chat &rarr;</span>
          </div>
        </div>
      </article>

      {/* Automated Diagnostic Cards */}
      {loading ? (
        <div className="card p-12 text-center text-[var(--muted)] text-sm">Cargando diagnóstico inteligente...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Quality / Relavado Diagnosis */}
          <article className="card p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider">Control de Calidad</span>
                {relavadoRatio > 0.05 ? (
                  <div className="tele-icon" style={{ color: 'var(--red)', background: 'color-mix(in srgb, var(--red) 12%, transparent)' }}>
                    <ShieldAlert className="h-4 w-4" />
                  </div>
                ) : (
                  <div className="tele-icon">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                )}
              </div>
              <h3 className="text-base font-bold text-[var(--text)] mb-2">Tasa de Relavado ({formatPercent(relavadoRatio)})</h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {relavadoRatio > 0.05 ? (
                  <span style={{ color: 'var(--red)' }}>
                    El reproceso supera el umbral óptimo del 5%. Se recomienda auditar los lotes de toallería y dosificación química de blanqueadores.
                  </span>
                ) : (
                  <span style={{ color: 'var(--green)' }}>
                    El porcentaje de relavado se encuentra dentro del rango óptimo industrial (menor al 5%), minimizando el sobrecosto de agua y energía.
                  </span>
                )}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border)] text-xs text-[var(--muted)]">
              Total reprocesado: <span className="font-bold text-[var(--text)] numeric">{formatNumber(resumen?.cantidad_relavado || 0)} prendas</span>
            </div>
          </article>

          {/* Client Concentration Analysis */}
          <article className="card p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider">Concentración de Demanda</span>
                <div className="tele-icon blue">
                  <Building className="h-4 w-4" />
                </div>
              </div>
              <h3 className="text-base font-bold text-[var(--text)] mb-2">Top Clientes Activos</h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {ranking.length > 0 ? (
                  <span>
                    El cliente principal es <strong style={{ color: 'var(--aqua)' }}>{ranking[0]?.hotel}</strong> con{' '}
                    {formatNumber(ranking[0]?.cantidad_total)} prendas registradas.
                  </span>
                ) : (
                  'Sin datos suficientes aún para calcular la matriz de concentración.'
                )}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border)] text-xs text-[var(--muted)]">
              Líderes de volumen: <span className="truncate font-semibold text-[var(--text)]">{ranking.map((r) => r.hotel).slice(0, 2).join(', ')}</span>
            </div>
          </article>

          {/* Pricing / Revenue Optimization */}
          <article className="card p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-bold text-[var(--muted)] uppercase tracking-wider">Completitud Tarifaria</span>
                {unpricedItems.length > 0 ? (
                  <div className="tele-icon amber">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                ) : (
                  <div className="tele-icon">
                    <CheckCircle className="h-4 w-4" />
                  </div>
                )}
              </div>
              <h3 className="text-base font-bold text-[var(--text)] mb-2">
                {unpricedItems.length === 0 ? 'Tarifario 100% Configurado' : `${unpricedItems.length} Prendas sin Precio`}
              </h3>
              <p className="text-xs text-[var(--muted)] leading-relaxed">
                {unpricedItems.length > 0 ? (
                  <span style={{ color: 'var(--amber)' }}>
                    Hay {unpricedItems.length} prendas facturables sin precio unitario definido. La facturación estimada aumentará al fijar sus tarifas en Catálogos.
                  </span>
                ) : (
                  <span style={{ color: 'var(--green)' }}>
                    Todas las prendas facturables tienen precio asignado, permitiendo cálculos de facturación precisos.
                  </span>
                )}
              </p>
            </div>
            <div className="mt-4 pt-3 border-t border-[var(--border)] text-xs text-[var(--muted)]">
              Facturación calculada:{' '}
              <span className="font-bold numeric" style={{ color: 'var(--aqua)' }}>{formatCurrency(resumen?.facturacion_estimada || 0)}</span>
            </div>
          </article>
        </div>
      )}

      {/* Chat Assistant */}
      <div className="h-[500px] sm:h-[560px]">
        <ChatWidget />
      </div>
    </div>
  );
};
