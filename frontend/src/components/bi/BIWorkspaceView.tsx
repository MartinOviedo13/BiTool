import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  LayoutDashboard,
  DollarSign,
  ShieldCheck,
  Users,
  Factory,
  Compass,
} from 'lucide-react';
import { api } from '../../api/client';
import {
  Hotel,
  Item,
  Alerta,
  BIMetaResponse,
  BIQueryFilters,
  BIExecutiveResponse,
  BIRentabilidadResponse,
  BICalidadSLAResponse,
  BIClientesRetencionResponse,
  BICapacidadForecastResponse,
  BISavedView,
} from '../../types';
import { getDateRange, getTodayDateString } from '../../utils/date';
import { FichaHotel360Modal } from '../hotel360/FichaHotel360Modal';
import { BIFilterBar, BIPeriodPreset } from './BIFilterBar';
import { BIExecutiveTab } from './BIExecutiveTab';
import { BIRentabilidadTab } from './BIRentabilidadTab';
import { BICalidadSLATab } from './BICalidadSLATab';
import { BIClientesCapacidadTab } from './BIClientesCapacidadTab';
import { BIExplorerTab } from './BIExplorerTab';

type BISubTab = 'executive' | 'rentabilidad' | 'calidad' | 'clientes' | 'capacidad' | 'explorer';

export const BIWorkspaceView: React.FC = () => {
  const [subTab, setSubTab] = useState<BISubTab>('executive');
  const [preset, setPreset] = useState<BIPeriodPreset>('last_active_month');
  const [customFrom, setCustomFrom] = useState<string>(getTodayDateString());
  const [customTo, setCustomTo] = useState<string>(getTodayDateString());
  const [compare, setCompare] = useState<'none' | 'previous_period' | 'year_over_year'>('previous_period');
  const [granularidad, setGranularidad] = useState<'diario' | 'semanal' | 'mensual'>('diario');
  const [filters, setFilters] = useState<BIQueryFilters>({});

  // Forecast controls
  const [horizonte, setHorizonte] = useState<7 | 15 | 30>(15);
  const [temporada, setTemporada] = useState<'auto' | 'alta' | 'media' | 'baja'>('auto');

  // Catálogos y metadatos
  const [hoteles, setHoteles] = useState<Hotel[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [meta, setMeta] = useState<BIMetaResponse | null>(null);
  const [savedViews, setSavedViews] = useState<BISavedView[]>([]);

  // Datos por sub-pestaña
  const [loading, setLoading] = useState<boolean>(true);
  const [execData, setExecData] = useState<BIExecutiveResponse | null>(null);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [rentData, setRentData] = useState<BIRentabilidadResponse | null>(null);
  const [calData, setCalData] = useState<BICalidadSLAResponse | null>(null);
  const [cliData, setCliData] = useState<BIClientesRetencionResponse | null>(null);
  const [capData, setCapData] = useState<BICapacidadForecastResponse | null>(null);

  // Drill-down Ficha 360
  const [fichaHotel, setFichaHotel] = useState<{ id: number; nombre: string } | null>(null);

  const loadBootstrap = useCallback(async () => {
    try {
      const [h, it, m, views] = await Promise.all([
        api.getHoteles(),
        api.getItems(),
        api.getBIMeta(),
        api.listBIViews().catch(() => [] as BISavedView[]),
      ]);
      setHoteles(h.filter((x) => x.activo));
      setItems(it);
      setMeta(m);
      setSavedViews(views);
    } catch (err) {
      console.error('Error cargando metadatos BI:', err);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  const effectiveRange = useMemo((): { from?: string; to?: string } => {
    if (preset === 'last_active_month') {
      if (meta?.ultimo_mes_desde && meta?.ultimo_mes_hasta) {
        return { from: meta.ultimo_mes_desde, to: meta.ultimo_mes_hasta };
      }
      return getDateRange('month');
    }
    if (preset === 'last90') {
      const now = new Date();
      const past = new Date();
      past.setDate(now.getDate() - 90);
      return { from: past.toISOString().slice(0, 10), to: now.toISOString().slice(0, 10) };
    }
    if (preset === 'all') {
      if (meta?.min_fecha && meta?.max_fecha) {
        return { from: meta.min_fecha, to: meta.max_fecha };
      }
      return {};
    }
    return getDateRange(preset, customFrom, customTo);
  }, [preset, customFrom, customTo, meta]);

  const loadActiveTab = useCallback(async () => {
    setLoading(true);
    const base = {
      fecha_desde: effectiveRange.from,
      fecha_hasta: effectiveRange.to,
      filters,
    };
    try {
      if (subTab === 'executive') {
        const [ex, al] = await Promise.all([
          api.getBIExecutive({ ...base, compare, periodo: granularidad }),
          api.getAlertas({ fecha_desde: effectiveRange.from, fecha_hasta: effectiveRange.to }),
        ]);
        setExecData(ex);
        setAlertas(al);
      } else if (subTab === 'rentabilidad') {
        setRentData(await api.getBIRentabilidad(base));
      } else if (subTab === 'calidad') {
        setCalData(await api.getBICalidadSLA(base));
      } else if (subTab === 'clientes') {
        setCliData(await api.getBIClientesRetencion(base));
      } else if (subTab === 'capacidad') {
        setCapData(await api.getBICapacidadForecast({ ...base, horizonte, temporada }));
      }
    } catch (err) {
      console.error('Error cargando suite BI:', err);
    } finally {
      setLoading(false);
    }
  }, [subTab, effectiveRange, filters, compare, granularidad, horizonte, temporada]);

  useEffect(() => {
    void loadActiveTab();
  }, [loadActiveTab]);

  const refreshSavedViews = async () => {
    try {
      setSavedViews(await api.listBIViews());
    } catch {
      /* ignore */
    }
  };

  const handleUnpinView = async (id: number) => {
    try {
      await api.updateBIView(id, { pinned_dashboard: false });
      await refreshSavedViews();
    } catch {
      /* ignore */
    }
  };

  const handleExport = (format: 'xlsx' | 'csv') => {
    void api.exportBI({
      format,
      title: `Tritón BI - ${subTab}`,
      query: {
        fecha_desde: effectiveRange.from,
        fecha_hasta: effectiveRange.to,
        compare,
        dimensions: ['hotel', 'fecha_mes'],
        metrics: ['facturacion_bruta', 'costo_total', 'margen_neto', 'prendas_totales', 'prendas_relavado', 'kilos_estimados'],
        filters,
        limit: 500,
      },
    });
  };

  const pinnedViews = useMemo(() => savedViews.filter((v) => v.pinned_dashboard), [savedViews]);

  const SUB_TABS: { id: BISubTab; label: string; icon: React.ElementType }[] = [
    { id: 'executive', label: 'Ejecutivo', icon: LayoutDashboard },
    { id: 'rentabilidad', label: 'Rentabilidad & Margin', icon: DollarSign },
    { id: 'calidad', label: 'Calidad & SLA', icon: ShieldCheck },
    { id: 'clientes', label: 'Clientes & Pareto', icon: Users },
    { id: 'capacidad', label: 'Capacidad & Forecast', icon: Factory },
    { id: 'explorer', label: 'Explorador & Pivot', icon: Compass },
  ];

  return (
    <div className="page-stack">
      {/* Sub-navegación de la Suite BI */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="tabs overflow-x-auto no-scrollbar max-w-full" role="tablist" aria-label="Vistas Business Intelligence">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={subTab === t.id ? 'active' : ''}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Barra Global de Filtros BI */}
      <BIFilterBar
        preset={preset}
        onPresetChange={setPreset}
        customFrom={customFrom}
        customTo={customTo}
        onCustomFromChange={setCustomFrom}
        onCustomToChange={setCustomTo}
        compare={compare}
        onCompareChange={setCompare}
        filters={filters}
        onFiltersChange={setFilters}
        hoteles={hoteles}
        items={items}
        meta={meta}
        loading={loading}
        onRefresh={loadActiveTab}
        onExportExcel={subTab !== 'explorer' ? () => handleExport('xlsx') : undefined}
        onExportCSV={subTab !== 'explorer' ? () => handleExport('csv') : undefined}
        showCompare={subTab === 'executive' || subTab === 'explorer'}
      />

      {/* Contenido de cada Módulo BI */}
      {subTab === 'executive' && (
        <BIExecutiveTab
          data={execData}
          alertas={alertas}
          pinnedViews={pinnedViews}
          loading={loading}
          granularidad={granularidad}
          onGranularidadChange={setGranularidad}
          filters={filters}
          onFiltersChange={setFilters}
          onOpenHotel360={(id, nombre) => setFichaHotel({ id, nombre })}
          onUnpinView={handleUnpinView}
        />
      )}

      {subTab === 'rentabilidad' && (
        <BIRentabilidadTab
          data={rentData}
          loading={loading}
          onOpenHotel360={(id, nombre) => setFichaHotel({ id, nombre })}
        />
      )}

      {subTab === 'calidad' && (
        <BICalidadSLATab
          data={calData}
          loading={loading}
          onOpenHotel360={(id, nombre) => setFichaHotel({ id, nombre })}
        />
      )}

      {(subTab === 'clientes' || subTab === 'capacidad') && (
        <BIClientesCapacidadTab
          mode={subTab}
          clientesData={cliData}
          capacidadData={capData}
          loading={loading}
          horizonte={horizonte}
          onHorizonteChange={setHorizonte}
          temporada={temporada}
          onTemporadaChange={setTemporada}
          onOpenHotel360={(id, nombre) => setFichaHotel({ id, nombre })}
        />
      )}

      {subTab === 'explorer' && (
        <BIExplorerTab
          meta={meta}
          fechaDesde={effectiveRange.from}
          fechaHasta={effectiveRange.to}
          compare={compare}
          filters={filters}
          savedViews={savedViews}
          onViewsChanged={refreshSavedViews}
        />
      )}

      {/* Modal Drill-Down Ficha 360° */}
      {fichaHotel && (
        <FichaHotel360Modal
          hotelId={fichaHotel.id}
          initialHotelNombre={fichaHotel.nombre}
          onClose={() => setFichaHotel(null)}
        />
      )}
    </div>
  );
};
