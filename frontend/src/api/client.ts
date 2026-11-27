import {
  Hotel,
  User,
  Item,
  Registro,
  BatchRegistroItem,
  ResumenGeneral,
  RankingHotel,
  ImportPreviewResponse,
  ComparacionPeriodo,
  TendenciaRegistro,
  Alerta,
  Envio,
  CreateEnvioRequest,
  AuditoriaItem,
  AuditoriaRemitoResponse,
  GuardarAuditoriaRemitoRequest,
  PortalHotelDashboard,
  ConteoRequest,
  FichaHotel360,
  MetricasResumenResponse,
  IAAskResponse,
  DespachoConciliacion,
  ValidarConciliacionRequest,
  EntregarDespachoRequest,
  NotificacionOperativa,
  RetiroPendienteDTO,
  ConfirmarRetiroRequest,
  RemitoBorrador,
  LoteProcesamientoResponse,
  ConfirmarLoteOKResponse,
  UpdateRemitoBorradorRequest,
  WhatsAppStatus,
  WhatsAppLogEntry,
  WhatsAppQRCodeResponse,
  BIMetaResponse,
  BIConfigMetas,
  BIQueryRequest,
  BIQueryResponse,
  BISavedView,
  BIExecutiveResponse,
  BIRentabilidadResponse,
  BICalidadSLAResponse,
  BIClientesRetencionResponse,
  BICapacidadForecastResponse,
  BIQueryFilters,
} from '../types';

const getApiBase = () => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return `http://${host}:8000`;
    }
    return 'https://triton-91bd.onrender.com';
  }
  return 'http://localhost:8000';
};
const API_BASE = getApiBase();
const TOKEN_KEY = 'lavadero_bi_token';

function buildBIParams(params?: {
  fecha_desde?: string;
  fecha_hasta?: string;
  compare?: string;
  periodo?: string;
  filters?: BIQueryFilters;
}): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  if (params.fecha_desde) sp.set('fecha_desde', params.fecha_desde);
  if (params.fecha_hasta) sp.set('fecha_hasta', params.fecha_hasta);
  if (params.compare) sp.set('compare', params.compare);
  if (params.periodo) sp.set('periodo', params.periodo);
  if (params.filters?.hotel_ids?.length) sp.set('hotel_ids', params.filters.hotel_ids.join(','));
  if (params.filters?.item_ids?.length) sp.set('item_ids', params.filters.item_ids.join(','));
  if (params.filters?.sectores?.length) sp.set('sectores', params.filters.sectores.join(','));
  if (params.filters?.categorias?.length) sp.set('categorias', params.filters.categorias.join(','));
  if (params.filters?.zonas?.length) sp.set('zonas', params.filters.zonas.join(','));
  if (params.filters?.segmentos?.length) sp.set('segmentos', params.filters.segmentos.join(','));
  return sp.toString();
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = {};
  if (!(options?.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  // Inyectar JWT si existe
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...headers,
      ...((options?.headers as Record<string, string>) || {}),
    },
  });

  // Si el servidor rechaza el token (salvo en login), limpiar sesion local y notificar por evento
  if (res.status === 401 && !path.includes('/auth/login')) {
    localStorage.removeItem(TOKEN_KEY);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('auth:unauthorized'));
    }
    throw new Error('Sesion expirada. Por favor ingresa nuevamente.');
  }

  if (!res.ok) {
    let errorMsg = 'Error en la solicitud';
    try {
      const json: { error?: string } = await res.json();
      errorMsg = json.error || errorMsg;
    } catch {
      errorMsg = res.statusText || errorMsg;
    }
    throw new Error(errorMsg);
  }

  if (res.status === 204) {
    return {} as T;
  }

  return res.json();
}

export const api = {
  checkHealth: () => request<{ status: string }>('/health'),

  // Hoteles
  getHoteles: () => request<Hotel[]>('/hoteles'),
  createHotel: (
    data:
      | {
          nombre: string;
          telefono_whatsapp?: string;
          whatsapp_activo?: boolean;
          zona?: string;
          segmento?: string;
          estrellas?: number | null;
          habitaciones?: number | null;
        }
      | string
  ) => {
    const payload = typeof data === 'string' ? { nombre: data } : data;
    return request<Hotel>('/hoteles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  updateHotel: (
    id: number,
    data: {
      nombre?: string;
      activo?: boolean;
      telefono_whatsapp?: string;
      whatsapp_activo?: boolean;
      zona?: string;
      segmento?: string;
      estrellas?: number | null;
      habitaciones?: number | null;
    }
  ) =>
    request<Hotel>(`/hoteles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Usuarios / Personal y Choferes
  getUsuarios: () => request<User[]>('/api/usuarios'),
  createUsuario: (data: {
    username: string;
    password: string;
    rol?: string;
    hotel_id?: number | null;
    telefono_whatsapp?: string;
  }) =>
    request<User>('/api/usuarios', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateUsuario: (
    id: number,
    data: {
      rol?: string;
      activo?: boolean;
      telefono_whatsapp?: string;
      password?: string;
    }
  ) =>
    request<User>(`/api/usuarios/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Items / Prendas
  getItems: (all = false) => request<Item[]>(`/items${all ? '?all=true' : ''}`),
  createItem: (data: {
    nombre: string;
    precio_unitario?: number | null;
    costo_quimico?: number;
    costo_energia?: number;
    costo_mano_obra?: number;
    se_factura?: boolean;
    sector?: 'planchado' | 'secadora';
    categoria?: string;
    peso_kg?: number;
    activo?: boolean;
  }) =>
    request<Item>('/items', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateItem: (
    id: number,
    data: {
      nombre?: string;
      precio_unitario?: number | null;
      costo_quimico?: number;
      costo_energia?: number;
      costo_mano_obra?: number;
      se_factura?: boolean;
      sector?: 'planchado' | 'secadora';
      categoria?: string;
      peso_kg?: number;
      activo?: boolean;
      vigente_desde?: string;
    }
  ) =>
    request<Item>(`/items/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  // Registros
  getRegistros: (params?: { fecha_desde?: string; fecha_hasta?: string; hotel_id?: number; item_id?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    const qs = searchParams.toString();
    return request<Registro[]>(`/registros${qs ? `?${qs}` : ''}`);
  },
  createRegistro: (
    data: { fecha: string; hotel_id: number; item_id: number; cantidad: number },
    options?: { signal?: AbortSignal }
  ) =>
    request<Registro>('/registros', {
      method: 'POST',
      body: JSON.stringify(data),
      signal: options?.signal,
    }),
  createRegistrosBatch: (items: BatchRegistroItem[], options?: { signal?: AbortSignal }) =>
    request<{ success: boolean; count: number }>('/registros/batch', {
      method: 'POST',
      body: JSON.stringify(items),
      signal: options?.signal,
    }),
importPreview: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<ImportPreviewResponse>('/registros/import/preview', {
      method: 'POST',
      body: formData,
    });
  },
  importExtractIA: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<ImportPreviewResponse>('/registros/import/ia-extract', {
      method: 'POST',
      body: formData,
    });
  },
  deleteRegistro: (id: number) =>
    request<void>(`/registros/${id}`, {
      method: 'DELETE',
    }),

  // Analisis / BI
  getResumen: (params?: { fecha_desde?: string; fecha_hasta?: string; hotel_id?: number; item_id?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    const qs = searchParams.toString();
    return request<ResumenGeneral>(`/analisis/resumen${qs ? `?${qs}` : ''}`);
  },
  obtenerMetricasResumen: (params?: { fecha_desde?: string; fecha_hasta?: string; hotel_id?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    const qs = searchParams.toString();
    return request<MetricasResumenResponse>(`/analisis/metricas-resumen${qs ? `?${qs}` : ''}`);
  },
  getRankingHoteles: (params?: { fecha_desde?: string; fecha_hasta?: string; limit?: number; item_id?: number; orden?: 'cantidad' | 'facturacion' }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    if (params?.orden) searchParams.set('orden', params.orden);
    const qs = searchParams.toString();
    return request<RankingHotel[]>(`/analisis/ranking-hoteles${qs ? `?${qs}` : ''}`);
  },
  getComparacion: (params?: { fecha_desde?: string; fecha_hasta?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    const qs = searchParams.toString();
    return request<ComparacionPeriodo>(`/analisis/comparar${qs ? `?${qs}` : ''}`);
  },
  getTendencia: (params?: { fecha_desde?: string; fecha_hasta?: string; hotel_id?: number; item_id?: number; periodo?: 'diario' | 'semanal' | 'mensual' }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    if (params?.periodo) searchParams.set('periodo', params.periodo);
    const qs = searchParams.toString();
    return request<TendenciaRegistro[]>(`/analisis/tendencia${qs ? `?${qs}` : ''}`);
  },

  // Alertas automÃ¡ticas
  getAlertas: (params?: { fecha_desde?: string; fecha_hasta?: string; hotel_id?: number; item_id?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    const qs = searchParams.toString();
    return request<Alerta[]>(`/alertas${qs ? `?${qs}` : ''}`);
  },

  // IA
  askIA: (mensaje: string, rango?: { fecha_desde?: string; fecha_hasta?: string }, historial?: { role: 'user' | 'assistant'; content: string }[]) => request<IAAskResponse>('/ia/ask', { method: 'POST', body: JSON.stringify({ mensaje, ...rango, historial }), }),

  // Exportación autenticada
  exportarCSV: async (params?: { fecha_desde?: string; fecha_hasta?: string; item_id?: number; orden?: string; limit?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.item_id) searchParams.set('item_id', params.item_id.toString());
    if (params?.orden) searchParams.set('orden', params.orden);
    if (params?.limit) searchParams.set('limit', params.limit.toString());
    const qs = searchParams.toString();
    const token = localStorage.getItem(TOKEN_KEY);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/analisis/exportar.csv${qs ? `?${qs}` : ''}`, { headers });
    if (!res.ok) throw new Error('No se pudo generar el reporte');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte_${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '_')}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // ── Suite Business Intelligence v2 ────────────────────────────────────
  getBIMeta: () => request<BIMetaResponse>('/api/bi/meta'),
  getBIConfig: () => request<BIConfigMetas>('/api/bi/config'),
  updateBIConfig: (data: BIConfigMetas) =>
    request<BIConfigMetas>('/api/bi/config', {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  queryBI: (data: BIQueryRequest) =>
    request<BIQueryResponse>('/api/bi/query', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  exportBI: async (data: { format: 'xlsx' | 'csv'; title?: string; query: BIQueryRequest }) => {
    const token = localStorage.getItem(TOKEN_KEY);
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${API_BASE}/api/bi/export`, {
      method: 'POST',
      headers,
      body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error('No se pudo exportar el reporte BI');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `triton_bi_${new Date().toISOString().slice(0, 10)}.${data.format === 'csv' ? 'csv' : 'xlsx'}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  getBIExecutive: (params?: {
    fecha_desde?: string;
    fecha_hasta?: string;
    compare?: 'none' | 'previous_period' | 'year_over_year';
    periodo?: 'diario' | 'semanal' | 'mensual';
    filters?: BIQueryFilters;
  }) => {
    const qs = buildBIParams(params);
    return request<BIExecutiveResponse>(`/api/bi/executive${qs ? `?${qs}` : ''}`);
  },
  getBIRentabilidad: (params?: { fecha_desde?: string; fecha_hasta?: string; filters?: BIQueryFilters }) => {
    const qs = buildBIParams(params);
    return request<BIRentabilidadResponse>(`/api/bi/rentabilidad${qs ? `?${qs}` : ''}`);
  },
  getBICalidadSLA: (params?: { fecha_desde?: string; fecha_hasta?: string; filters?: BIQueryFilters }) => {
    const qs = buildBIParams(params);
    return request<BICalidadSLAResponse>(`/api/bi/calidad-sla${qs ? `?${qs}` : ''}`);
  },
  getBIClientesRetencion: (params?: { fecha_desde?: string; fecha_hasta?: string; filters?: BIQueryFilters }) => {
    const qs = buildBIParams(params);
    return request<BIClientesRetencionResponse>(`/api/bi/clientes-retencion${qs ? `?${qs}` : ''}`);
  },
  getBICapacidadForecast: (params?: {
    fecha_desde?: string;
    fecha_hasta?: string;
    horizonte?: 7 | 15 | 30;
    temporada?: 'auto' | 'alta' | 'media' | 'baja';
    filters?: BIQueryFilters;
  }) => {
    const sp = new URLSearchParams(buildBIParams(params));
    if (params?.horizonte) sp.set('horizonte', String(params.horizonte));
    if (params?.temporada) sp.set('temporada', params.temporada);
    const qs = sp.toString();
    return request<BICapacidadForecastResponse>(`/api/bi/capacidad-forecast${qs ? `?${qs}` : ''}`);
  },
  listBIViews: (pinnedOnly = false) =>
    request<BISavedView[]>(`/api/bi/views${pinnedOnly ? '?pinned=true' : ''}`),
  createBIView: (data: {
    nombre: string;
    descripcion?: string;
    tipo?: 'explorer' | 'ai_artifact';
    config: Record<string, unknown>;
    pinned_dashboard?: boolean;
  }) =>
    request<BISavedView>('/api/bi/views', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  updateBIView: (
    id: number,
    data: { nombre?: string; descripcion?: string; config?: Record<string, unknown>; pinned_dashboard?: boolean }
  ) =>
    request<BISavedView>(`/api/bi/views/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteBIView: (id: number) =>
    request<void>(`/api/bi/views/${id}`, {
      method: 'DELETE',
    }),

  // Portal B2B (Envios / Remitos)
  createEnvio: (data: CreateEnvioRequest, hotelId?: number) => {
    const targetHotelId = hotelId || data.hotel_id;
    const qs = targetHotelId ? `?hotel_id=${targetHotelId}` : '';
    return request<Envio>(`/api/envios${qs}`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  },
  getEnvios: (params?: { fecha?: string; fecha_desde?: string; fecha_hasta?: string; hotel_id?: number; remito?: string; q?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha) searchParams.set('fecha', params.fecha);
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.remito) searchParams.set('remito', params.remito);
    if (params?.q) searchParams.set('q', params.q);
    const qs = searchParams.toString();
    return request<Envio[]>(`/api/envios${qs ? `?${qs}` : ''}`);
  },
  getEnvio: (id: number) => request<Envio>(`/api/envios/${id}`),
  deleteEnvio: (id: number) =>
    request<{ success: boolean; message?: string }>(`/api/envios/${id}`, {
      method: 'DELETE',
    }),
  getEnvioByQR: (codigoQR: string) =>
    request<Envio>(`/api/envios/qr/${encodeURIComponent(codigoQR)}`),
  getPortalDashboard: (hotelId?: number) => {
    const qs = hotelId ? `?hotel_id=${hotelId}` : '';
    return request<PortalHotelDashboard>(`/api/portal/dashboard${qs}`);
  },
  getAuditoria: (params?: { fecha?: string; hotel_id?: number; remito?: string; remito_id?: number }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha) searchParams.set('fecha', params.fecha);
    if (params?.hotel_id) searchParams.set('hotel_id', params.hotel_id.toString());
    if (params?.remito) searchParams.set('remito', params.remito);
    if (params?.remito_id) searchParams.set('remito_id', params.remito_id.toString());
    const qs = searchParams.toString();
    return request<AuditoriaItem[]>(`/api/auditoria${qs ? `?${qs}` : ''}`);
  },
  getAuditoriaRemito: (remitoId: number, fechaConteo?: string) => {
    const qs = fechaConteo ? `?fecha_conteo=${encodeURIComponent(fechaConteo)}` : '';
    return request<AuditoriaRemitoResponse>(`/api/remitos/${remitoId}/auditar${qs}`);
  },
  guardarAuditoriaRemito: (remitoId: number, data: GuardarAuditoriaRemitoRequest) =>
    request<{ success: boolean; mensaje: string; remito_id: number; fecha_conteo: string }>(
      `/api/remitos/${remitoId}/auditar`,
      {
        method: 'POST',
        body: JSON.stringify(data),
      }
    ),
  registrarConteo: (data: ConteoRequest) =>
    request<{ success: boolean }>('/api/auditoria/conteo', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getFichaHotel360: (hotelId: number, params?: { fecha_desde?: string; fecha_hasta?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    const qs = searchParams.toString();
    return request<FichaHotel360>(`/api/hoteles/${hotelId}/ficha360${qs ? `?${qs}` : ''}`);
  },
  exportarLiquidacionCSV: async (hotelId: number, params?: { fecha_desde?: string; fecha_hasta?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha_desde) searchParams.set('fecha_desde', params.fecha_desde);
    if (params?.fecha_hasta) searchParams.set('fecha_hasta', params.fecha_hasta);
    const qs = searchParams.toString();
    const token = localStorage.getItem(TOKEN_KEY);
    const headers: Record<string, string> = {};
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const res = await fetch(`${API_BASE}/api/hoteles/${hotelId}/liquidacion/exportar.csv${qs ? `?${qs}` : ''}`, {
      headers,
    });
    if (!res.ok) throw new Error('No se pudo generar la liquidación');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `liquidacion_hotel_${hotelId}_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  // Circuito Operativo de Conciliación y Notificaciones
  validarConciliacion: (data: ValidarConciliacionRequest) =>
    request<DespachoConciliacion>('/api/conciliacion/validar', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getDespachosConciliacion: (params?: { fecha?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha) searchParams.set('fecha', params.fecha);
    const qs = searchParams.toString();
    return request<DespachoConciliacion[]>(`/api/conciliacion/despachos${qs ? `?${qs}` : ''}`);
  },
  entregarDespachoConciliacion: (despachoId: number, data?: EntregarDespachoRequest) =>
    request<DespachoConciliacion>(`/api/conciliacion/despachos/${despachoId}/entregar`, {
      method: 'POST',
      body: JSON.stringify(data || {}),
    }),
  getNotificaciones: () => request<NotificacionOperativa[]>('/api/notificaciones'),
  marcarNotificacionLeida: (notifId: number) =>
    request<{ success: boolean; id: number }>(`/api/notificaciones/${notifId}/leer`, {
      method: 'PATCH',
    }),

  // Hoja de Retiros (Logística / Repartidor)
  getRetirosPendientes: (params?: { fecha?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.fecha) searchParams.set('fecha', params.fecha);
    const qs = searchParams.toString();
    return request<RetiroPendienteDTO[]>(`/api/logistica/retiros${qs ? `?${qs}` : ''}`);
  },
  confirmarRetiroEnvio: (envioId: number, data?: ConfirmarRetiroRequest) =>
    request<{ success: boolean; envio_id: number; estado: string; retirado_en: string }>(
      `/api/logistica/retiros/${envioId}/confirmar`,
      {
        method: 'POST',
        body: JSON.stringify(data || {}),
      }
    ),

  // ── Digitalización de Remitos con IA (Fases 1 a 4) ────────────────────
  uploadRemitoFoto: (file: File, hotelId?: number) => {
    const formData = new FormData();
    formData.append('imagen', file);
    if (hotelId) formData.append('hotel_id', hotelId.toString());
    return request<RemitoBorrador>('/api/remitos/ia/extraer', {
      method: 'POST',
      body: formData,
    });
  },

  uploadRemitosLote: (files: File[]) => {
    const formData = new FormData();
    files.forEach((f) => formData.append('imagenes', f));
    return request<{ lote_id: string; total_archivos: number; mensaje: string }>('/api/remitos/ia/lote', {
      method: 'POST',
      body: formData,
    });
  },

  getLoteStatus: (loteId: string) =>
    request<LoteProcesamientoResponse>(`/api/remitos/ia/lote/${encodeURIComponent(loteId)}`),

  confirmarTodosOKLote: (loteId: string) =>
    request<ConfirmarLoteOKResponse>(`/api/remitos/ia/lote/${encodeURIComponent(loteId)}/confirmar-todos-ok`, {
      method: 'POST',
    }),

  deleteLote: (loteId: string) =>
    request<{ success: boolean; mensaje: string }>(`/api/remitos/ia/lote/${encodeURIComponent(loteId)}`, {
      method: 'DELETE',
    }),

  getRemitosBorradores: (params?: { estado?: string; lote_id?: string }) => {
    const searchParams = new URLSearchParams();
    if (params?.estado) searchParams.set('estado', params.estado);
    if (params?.lote_id) searchParams.set('lote_id', params.lote_id);
    const qs = searchParams.toString();
    return request<RemitoBorrador[]>(`/api/remitos/ia/borradores${qs ? `?${qs}` : ''}`);
  },

  getRemitoBorrador: (id: number) =>
    request<RemitoBorrador>(`/api/remitos/ia/borradores/${id}`),

  getRemitoBorradorImagenUrl: (id: number) => {
    const token = localStorage.getItem(TOKEN_KEY) || '';
    return `${API_BASE}/api/remitos/ia/borradores/${id}/imagen?token=${encodeURIComponent(token)}`;
  },

  updateRemitoBorrador: (id: number, data: UpdateRemitoBorradorRequest) =>
    request<RemitoBorrador>(`/api/remitos/ia/borradores/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),

  confirmarRemitoBorrador: (id: number) =>
    request<{
      success: boolean;
      envio_id: number;
      codigo_qr: string;
      total_prendas: number;
      hotel_id?: number;
      fecha?: string;
      numero_remito?: string;
      mensaje: string;
    }>(`/api/remitos/ia/borradores/${id}/confirmar`, {
      method: 'POST',
    }),

  deleteRemitoBorrador: (id: number) =>
    request<{ success: boolean; mensaje: string }>(`/api/remitos/ia/borradores/${id}`, {
      method: 'DELETE',
    }),

  // WhatsApp & Notificaciones
  getWhatsAppStatus: () => request<WhatsAppStatus>('/api/whatsapp/status'),
  getWhatsAppQR: () => request<WhatsAppQRCodeResponse>('/api/whatsapp/qr'),
  testWhatsAppMessage: (data: { telefono?: string; hotel_id?: number; mensaje: string }) =>
    request<{ status: string; telefono: string; mensaje: string }>('/api/whatsapp/test', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getWhatsAppLogs: (hotelId?: number, limite?: number) => {
    const params = new URLSearchParams();
    if (hotelId) params.append('hotel_id', hotelId.toString());
    if (limite) params.append('limite', limite.toString());
    const qs = params.toString();
    return request<WhatsAppLogEntry[]>(`/api/whatsapp/logs${qs ? `?${qs}` : ''}`);
  },
};
