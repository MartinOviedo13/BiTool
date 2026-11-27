import React from 'react';
import { RefreshCw, Download, FileSpreadsheet, X, GitCompare, Filter } from 'lucide-react';
import { Hotel, Item, BIMetaResponse, BIQueryFilters } from '../../types';

export type BIPeriodPreset = 'last_active_month' | 'today' | 'last7' | 'month' | 'last90' | 'all' | 'custom';

interface BIFilterBarProps {
  preset: BIPeriodPreset;
  onPresetChange: (p: BIPeriodPreset) => void;
  customFrom: string;
  customTo: string;
  onCustomFromChange: (v: string) => void;
  onCustomToChange: (v: string) => void;
  compare: 'none' | 'previous_period' | 'year_over_year';
  onCompareChange: (c: 'none' | 'previous_period' | 'year_over_year') => void;
  filters: BIQueryFilters;
  onFiltersChange: (f: BIQueryFilters) => void;
  hoteles: Hotel[];
  items: Item[];
  meta: BIMetaResponse | null;
  loading: boolean;
  onRefresh: () => void;
  onExportExcel?: () => void;
  onExportCSV?: () => void;
  showCompare?: boolean;
}

export const BIFilterBar: React.FC<BIFilterBarProps> = ({
  preset,
  onPresetChange,
  customFrom,
  customTo,
  onCustomFromChange,
  onCustomToChange,
  compare,
  onCompareChange,
  filters,
  onFiltersChange,
  hoteles,
  items,
  meta,
  loading,
  onRefresh,
  onExportExcel,
  onExportCSV,
  showCompare = true,
}) => {
  const activeChips: { label: string; onClear: () => void }[] = [];
  if (filters.hotel_ids?.length) {
    filters.hotel_ids.forEach((id) => {
      const h = hoteles.find((x) => x.id === id);
      activeChips.push({
        label: `Hotel: ${h?.nombre || `#${id}`}`,
        onClear: () =>
          onFiltersChange({ ...filters, hotel_ids: filters.hotel_ids?.filter((x) => x !== id) }),
      });
    });
  }
  if (filters.item_ids?.length) {
    filters.item_ids.forEach((id) => {
      const it = items.find((x) => x.id === id);
      activeChips.push({
        label: `Prenda: ${it?.nombre || `#${id}`}`,
        onClear: () =>
          onFiltersChange({ ...filters, item_ids: filters.item_ids?.filter((x) => x !== id) }),
      });
    });
  }
  if (filters.sectores?.length) {
    filters.sectores.forEach((s) => {
      activeChips.push({
        label: `Sector: ${s === 'secadora' ? 'Secadora' : 'Planchado'}`,
        onClear: () =>
          onFiltersChange({ ...filters, sectores: filters.sectores?.filter((x) => x !== s) }),
      });
    });
  }
  if (filters.zonas?.length) {
    filters.zonas.forEach((z) => {
      activeChips.push({
        label: `Zona: ${z}`,
        onClear: () => onFiltersChange({ ...filters, zonas: filters.zonas?.filter((x) => x !== z) }),
      });
    });
  }
  if (filters.segmentos?.length) {
    filters.segmentos.forEach((seg) => {
      activeChips.push({
        label: `Segmento: ${seg}`,
        onClear: () =>
          onFiltersChange({ ...filters, segmentos: filters.segmentos?.filter((x) => x !== seg) }),
      });
    });
  }

  return (
    <div className="space-y-2">
      <div className="toolbar">
        <div className="flex flex-wrap items-center gap-2">
          <div className="segmented" role="group" aria-label="Período BI">
            {(
              [
                { id: 'last_active_month', label: 'Último Mes Activo' },
                { id: 'month', label: 'Mes Actual' },
                { id: 'last7', label: '7 días' },
                { id: 'last90', label: '90 días' },
                { id: 'all', label: 'Histórico' },
                { id: 'custom', label: 'Rango' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onPresetChange(opt.id)}
                className={preset === opt.id ? 'active' : ''}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {preset === 'custom' && (
            <div className="flex items-center gap-1.5 text-xs">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => onCustomFromChange(e.target.value)}
                className="h-9 rounded-lg px-2 text-xs border border-[var(--border)] bg-[var(--surface)]"
              />
              <span className="text-[var(--muted)]">a</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => onCustomToChange(e.target.value)}
                className="h-9 rounded-lg px-2 text-xs border border-[var(--border)] bg-[var(--surface)]"
              />
            </div>
          )}

          {showCompare && (
            <div className="flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs">
              <GitCompare className="h-3.5 w-3.5 text-[var(--aqua)] shrink-0" />
              <select
                value={compare}
                onChange={(e) =>
                  onCompareChange(e.target.value as 'none' | 'previous_period' | 'year_over_year')
                }
                aria-label="Modo de comparación"
                className="bg-transparent text-xs focus:outline-none"
              >
                <option value="previous_period">vs Período Anterior</option>
                <option value="year_over_year">vs Año Anterior (YoY)</option>
                <option value="none">Sin comparación</option>
              </select>
            </div>
          )}
        </div>

        <div className="toolbar-right flex-wrap">
          <select
            value={filters.hotel_ids?.[0] ?? ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                hotel_ids: e.target.value === '' ? [] : [parseInt(e.target.value, 10)],
              })
            }
            aria-label="Filtrar por hotel"
          >
            <option value="">Todos los hoteles</option>
            {hoteles.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nombre}
              </option>
            ))}
          </select>

          <select
            value={filters.sectores?.[0] ?? ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                sectores: e.target.value === '' ? [] : [e.target.value],
              })
            }
            aria-label="Filtrar por sector"
          >
            <option value="">Todos los sectores</option>
            <option value="planchado">Planchado / Calandra</option>
            <option value="secadora">Secadora / Felpa</option>
          </select>

          {meta && meta.zonas.length > 1 && (
            <select
              value={filters.zonas?.[0] ?? ''}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  zonas: e.target.value === '' ? [] : [e.target.value],
                })
              }
              aria-label="Filtrar por zona"
            >
              <option value="">Todas las zonas</option>
              {meta.zonas.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          )}

          <select
            value={filters.item_ids?.[0] ?? ''}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                item_ids: e.target.value === '' ? [] : [parseInt(e.target.value, 10)],
              })
            }
            aria-label="Filtrar por prenda"
          >
            <option value="">Todas las prendas</option>
            {items.map((it) => (
              <option key={it.id} value={it.id}>
                {it.nombre}
              </option>
            ))}
          </select>

          <button type="button" onClick={onRefresh} disabled={loading} className="live-btn">
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualizar</span>
          </button>

          {onExportExcel && (
            <button type="button" onClick={onExportExcel} className="btn primary">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Excel</span>
            </button>
          )}

          {onExportCSV && (
            <button type="button" onClick={onExportCSV} className="btn secondary">
              <Download className="h-3.5 w-3.5" />
              <span>CSV</span>
            </button>
          )}
        </div>
      </div>

      {/* Chips de filtros activos / Cross-filtering */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 px-1">
          <span className="text-[11px] text-[var(--muted)] flex items-center gap-1 font-semibold">
            <Filter className="h-3 w-3 text-[var(--aqua)]" />
            Filtros activos:
          </span>
          {activeChips.map((chip, idx) => (
            <button
              key={idx}
              type="button"
              onClick={chip.onClear}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--aqua)]/15 text-[var(--aqua)] border border-[var(--aqua)]/40 hover:bg-[var(--aqua)]/25 transition-colors"
            >
              <span>{chip.label}</span>
              <X className="h-3 w-3" />
            </button>
          ))}
          <button
            type="button"
            onClick={() => onFiltersChange({})}
            className="text-[11px] text-[var(--muted)] hover:text-[var(--text)] underline ml-1"
          >
            Limpiar todo
          </button>
        </div>
      )}
    </div>
  );
};
