export interface Hotel {
  id: number;
  nombre: string;
  activo: boolean;
  telefono_whatsapp?: string | null;
  whatsapp_activo?: boolean;
  zona?: string;
  segmento?: string;
  estrellas?: number | null;
  habitaciones?: number | null;
}

export interface Item {
  id: number;
  nombre: string;
  precio_unitario: number | null;
  costo_quimico?: number;
  costo_energia?: number;
  costo_mano_obra?: number;
  se_factura: boolean;
  sector?: 'planchado' | 'secadora';
  categoria?: string;
  peso_kg?: number;
  activo?: boolean;
}

export interface Registro {
  id: number;
  fecha: string;
  hotel_id: number;
  item_id: number;
  cantidad: number;
  hotel: Hotel;
  item: Item;
}

export interface BatchRegistroItem {
  fecha: string;
  hotel_id: number;
  item_id: number;
  cantidad: number;
}

export interface ResumenGeneral {
  fecha_desde: string | null;
  fecha_hasta: string | null;
  cantidad_total: number;
  cantidad_facturable: number;
  cantidad_relavado: number;
  facturacion_estimada: number;
}

export interface RankingHotel {
  hotel_id: number;
  hotel: string;
  cantidad_total: number;
  facturacion: number;
}

export interface PrendaEstrella {
  item_id: number;
  nombre: string;
  cantidad: number;
  facturacion: number;
  porcentaje: number;
}

export interface MetricasResumenResponse {
  fecha_desde: string | null;
  fecha_hasta: string | null;
  facturacion_total: number;
  delta_facturacion: number | null;
  ticket_promedio: number;
  delta_ticket_promedio: number | null;
  total_remitos: number;
  remitos_activos: number;
  tiempo_medio_horas: number;
  prendas_totales: number;
  delta_prendas_totales: number | null;
  prendas_estrella: PrendaEstrella[];
}

export interface ComparacionPeriodo {
  actual_desde: string | null;
  actual_hasta: string | null;
  anterior_desde: string | null;
  anterior_hasta: string | null;
  cantidad_total_actual: number;
  cantidad_facturable_actual: number;
  cantidad_relavado_actual: number;
  facturacion_actual: number;
  cantidad_total_anterior: number;
  cantidad_facturable_anterior: number;
  cantidad_relavado_anterior: number;
  facturacion_anterior: number;
}

export interface TendenciaRegistro {
  fecha: string;
  cantidad_total: number;
  cantidad_facturable: number;
  facturacion: number;
}

export type PeriodOption = 'today' | 'last7' | 'month' | 'all' | 'custom';

export interface ImportRecordPreview {
  fecha: string;
  hotel_nombre_leido: string;
  hotel_id: number | null;
  item_nombre_leido: string;
  item_id: number | null;
  cantidad: number;
  mapeado: boolean;
}

export interface ImportPreviewResponse {
  registros: ImportRecordPreview[];
  resumen: {
    total_filas: number;
    mapeados_ok: number;
    pendientes_reconciliar: number;
  };
}

export interface Alerta {
  id: string;
  nivel: 'info' | 'warning' | 'danger';
  categoria: string;
  titulo: string;
  detalle: string;
  accion?: string;
}

export type UserRole = 'admin' | 'operario' | 'cliente' | 'repartidor';

export interface User {
  id: number;
  username: string;
  rol: UserRole;
  hotel_id?: number | null;
  hotel_nombre?: string | null;
  telefono_whatsapp?: string | null;
  activo?: boolean;
}

export interface EnvioDetalle {
  id: number;
  envio_id: number;
  item_id: number;
  item?: Item;
  cantidad_declarada: number;
}

export interface Envio {
  id: number;
  hotel_id: number;
  hotel?: Hotel;
  fecha: string;
  codigo_qr: string;
  numero_remito?: string | null;
  observaciones?: string | null;
  total_prendas?: number;
  estado?: 'listo_para_retiro' | 'retirado' | 'en_planta' | 'entregado' | string;
  retirado_por_id?: number | null;
  retirado_por_username?: string | null;
  retirado_en?: string | null;
  observacion_retiro?: string | null;
  creado_en: string;
  detalles?: EnvioDetalle[];
}

export interface RetiroItemDTO {
  item_nombre: string;
  cantidad_declarada: number;
}

export interface RetiroPendienteDTO {
  envio_id: number;
  hotel_id: number;
  hotel_nombre: string;
  fecha: string;
  codigo_qr: string;
  estado: 'listo_para_retiro' | 'retirado' | string;
  total_prendas: number;
  creado_en: string;
  retirado_en?: string | null;
  retirado_por_username?: string | null;
  observacion_retiro?: string | null;
  detalles: RetiroItemDTO[];
}

export interface ConfirmarRetiroRequest {
  observacion?: string;
}

export interface CreateEnvioItem {
  item_id: number;
  cantidad_declarada: number;
}

export interface CreateEnvioRequest {
  hotel_id?: number;
  fecha: string;
  numero_remito?: string;
  observaciones?: string;
  detalles: CreateEnvioItem[];
}

export interface AuditoriaItem {
  fecha: string;
  hotel_id: number;
  hotel_nombre: string;
  item_id: number;
  item_nombre: string;
  cantidad_declarada: number;
  cantidad_limpia: number;
  cantidad_relavado: number;
  cantidad_rota: number;
  total_contado: number;
  diferencia: number;
  estado: 'OK' | 'FALTANTE' | 'SOBRANTE' | 'PENDIENTE_LAVADERO' | 'SIN_REMITO';
  numeros_remito?: string;
}

export interface ConteoRequest {
  fecha: string;
  hotel_id: number;
  item_id: number;
  cantidad_limpia: number;
  cantidad_relavado: number;
  cantidad_rota: number;
}

export interface PrendaEstadoHotel {
  item_id: number;
  item_nombre: string;
  en_relavado: number;
  dadas_de_baja: number;
  limpias_devueltas: number;
}

export interface PrendaConsumoHotel {
  item_id: number;
  item_nombre: string;
  cantidad: number;
  subtotal: number;
}

export interface PortalHotelDashboard {
  hotel_nombre: string;
  total_prendas_mes: number;
  prendas_facturables: number;
  prendas_relavadas: number;
  prendas_rotas: number;
  tasa_relavado: number;
  tasa_rotura: number;
  gasto_estimado_mes: number;
  ropa_en_lavadero: PrendaEstadoHotel[];
  envios_recientes: Envio[];
  consumo_por_prenda: PrendaConsumoHotel[];
}

export interface ItemConsumoDetalle {
  item_id: number;
  item_nombre: string;
  precio_unitario: number | null;
  se_factura: boolean;
  sector?: 'planchado' | 'secadora';
  activo?: boolean;
  cantidad_facturable: number;
  cantidad_relavado: number;
  cantidad_rota: number;
  subtotal: number;
}

export interface EvolucionMesHotel {
  mes: string;
  cantidad: number;
  facturacion: number;
  relavado: number;
}

export interface FichaHotel360 {
  hotel_id: number;
  hotel_nombre: string;
  activo: boolean;
  zona?: string;
  segmento?: string;
  habitaciones?: number | null;
  fecha_desde: string;
  fecha_hasta: string;
  total_prendas: number;
  prendas_facturables: number;
  prendas_relavadas: number;
  prendas_rotas: number;
  kilos_estimados?: number;
  facturacion_estimada: number;
  costo_total?: number;
  margen_neto?: number;
  margen_pct?: number;
  tasa_relavado: number;
  tasa_rotura: number;
  tasa_relavado_promedio_total: number;
  consumo_prendas: ItemConsumoDetalle[];
  total_envios: number;
  total_prendas_declaradas: number;
  total_prendas_auditadas: number;
  diferencia_total: number;
  evolucion_mensual: EvolucionMesHotel[];
  ropa_en_lavadero: PrendaEstadoHotel[];
  envios_recientes: Envio[];
}

export type Ficha360PresetPeriod = 'month' | 'last_month' | 'quarter' | 'year' | 'custom';

export type MatrixDraftGrid = Record<string, Record<string, number>>;

export interface ImportErrorItem {
  fila: number;
  columna?: string;
  mensaje: string;
}

export interface ImportJob {
  id: number;
  nombre_archivo: string;
  estado: 'procesando' | 'completado' | 'error';
  filas_totales: number;
  filas_con_error: number;
  errores?: ImportErrorItem[];
  creado_en: string;
}

export interface ChartSeries {
  key: string;
  label: string;
  color?: string;
  is_currency?: boolean;
}

export interface ArtifactKPI {
  label: string;
  value: string;
  tone?: 'brand' | 'emerald' | 'amber' | 'rose' | string;
}

export interface SheetPreview {
  name: string;
  headers: string[];
  rows: string[][];
}

export interface IAArtifact {
  id: string;
  type: 'chart' | 'excel';
  title: string;
  subtitle?: string;
  chart_type?: 'bar' | 'line' | 'area' | 'pie' | 'scatter' | 'heatmap';
  x_key?: string;
  series?: ChartSeries[];
  data?: Record<string, any>[];
  kpis?: ArtifactKPI[];
  filename?: string;
  mime_type?: string;
  file_base64?: string;
  size_bytes?: number;
  sheets_preview?: SheetPreview[];
}

export interface IAAskResponse {
  respuesta: string;
  tools_usadas?: string[];
  artifacts?: IAArtifact[];
}

export type EstadoConciliacion =
  | 'pendiente'
  | 'validado_ok'
  | 'validado_con_diferencia'
  | 'entregado';

export interface MuestraItemConciliacion {
  item_id: number;
  item_nombre: string;
  cant_remito: number;
  cant_procesada_prendas: number;
  cant_procesada_kilos: number;
  diferencia: number;
}

export interface DespachoConciliacion {
  id: number;
  hotel_id: number;
  hotel_nombre: string;
  remito_id: number | null;
  codigo_qr?: string | null;
  numero_remito?: string | null;
  fecha_remito?: string | null;
  fecha: string;
  estado: EstadoConciliacion;
  total_remito_prendas: number;
  total_procesado_prendas: number;
  total_procesado_kilos: number;
  diferencia_prendas: number;
  muestra_procesado: MuestraItemConciliacion[];
  validado_por_id: number | null;
  validado_por_username?: string | null;
  validado_en: string | null;
  entregado_por_id: number | null;
  entregado_por_username?: string | null;
  entregado_en: string | null;
  observacion_entrega: string | null;
}

export interface ValidarConciliacionRequest {
  hotel_id: number;
  fecha: string;
  remito_id?: number | null;
}

export interface ItemAuditoriaRemito {
  item_id: number;
  item_nombre: string;
  cantidad_declarada: number;
  cantidad_limpia: number;
  cantidad_relavado: number;
  cantidad_rota: number;
  total_contado: number;
  diferencia: number;
  estado: 'OK' | 'FALTANTE' | 'SOBRANTE' | 'PENDIENTE_LAVADERO';
}

export interface AuditoriaRemitoResponse {
  remito_id: number;
  numero_remito?: string | null;
  fecha_remito: string;
  hotel_id: number;
  hotel_nombre: string;
  fecha_conteo: string;
  total_declaradas: number;
  total_limpias: number;
  total_relavado: number;
  total_rotas: number;
  total_contado: number;
  diferencia_total: number;
  estado_conciliacion: 'OK' | 'DIFERENCIA' | 'PENDIENTE';
  items: ItemAuditoriaRemito[];
}

export interface ItemConteoAuditoria {
  item_id: number;
  cantidad_limpia: number;
  cantidad_relavado: number;
  cantidad_rota: number;
}

export interface GuardarAuditoriaRemitoRequest {
  fecha_conteo: string;
  conteo: ItemConteoAuditoria[];
}

export interface EntregarDespachoRequest {
  observacion_entrega?: string;
}

export interface NotificacionOperativa {
  id: number;
  rol_destino: 'repartidor' | 'admin' | string;
  hotel_id: number;
  hotel_nombre: string;
  despacho_id?: number | null;
  tipo: 'ALERTA_DIFERENCIA_REMITO' | 'CARGA_LISTA_REPARTO' | 'PEDIDO_ENTREGADO' | string;
  severidad: 'info' | 'warning' | 'success';
  titulo: string;
  mensaje: string;
  muestra_datos: MuestraItemConciliacion[];
  leida: boolean;
  leida_en: string | null;
  created_at: string;
}

// ── Remitos con IA (Fases 1 a 4) ────────────────────────────────────

export interface RemitoBorradorItem {
  id: number;
  borrador_id: number;
  item_id: number | null;
  item_nombre_detectado: string;
  item?: Item;
  cantidad: number;
  cantidad_relavado: number;
  cantidad_rota: number;
  confianza: number;
  dudoso: boolean;
  nota?: string | null;
}

export interface RemitoBorrador {
  id: number;
  lote_id?: string | null;
  hotel_id?: number | null;
  hotel_nombre_detectado?: string | null;
  hotel?: Hotel;
  fecha?: string | null;
  numero_remito?: string | null;
  observaciones?: string | null;
  estado: 'procesando' | 'pendiente_revision' | 'confirmado' | 'descartado' | 'error';
  confianza_promedio: number;
  imagen_path?: string | null;
  imagen_mime?: string | null;
  gemini_raw_json?: string | null;
  error_mensaje?: string | null;
  envio_id?: number | null;
  creado_por_id?: number | null;
  creado_en: string;
  actualizado_en: string;
  items: RemitoBorradorItem[];
}

export interface LoteProcesamientoResponse {
  lote_id: string;
  total: number;
  procesados: number;
  pendientes: number;
  con_error: number;
  completado: boolean;
  borradores: RemitoBorrador[];
}

export interface ConfirmarLoteOKResponse {
  lote_id: string;
  confirmados: number;
  omitidos: number;
  mensaje: string;
}

export interface UpdateRemitoBorradorItemDTO {
  id?: number;
  item_id: number | null;
  item_nombre_detectado: string;
  cantidad: number;
  cantidad_relavado: number;
  cantidad_rota: number;
  confianza: number;
  dudoso: boolean;
  nota?: string | null;
}

export interface UpdateRemitoBorradorRequest {
  hotel_id: number | null;
  fecha: string | null;
  numero_remito: string | null;
  observaciones: string | null;
  items: UpdateRemitoBorradorItemDTO[];
}

export interface WhatsAppStatus {
  habilitado: boolean;
  gateway_configurado: boolean;
  mensajes_enviados_24h: number;
  mensajes_recibidos_24h: number;
  fallidos_24h: number;
}

export interface WhatsAppLogEntry {
  id: number;
  direccion: 'saliente' | 'entrante';
  telefono: string;
  hotel_id?: number | null;
  hotel_nombre?: string | null;
  usuario_id?: number | null;
  usuario_nombre?: string | null;
  tipo_evento: string;
  mensaje: string;
  estado: 'pendiente' | 'enviado' | 'fallido' | 'recibido' | 'simulado';
  error_detalle?: string | null;
  created_at: string;
}

export interface WhatsAppQRCodeResponse {
  estado: string;
  conectado: boolean;
  qrcode?: string;
  numero?: string;
  instancia: string;
  mensaje?: string;
}

// ── Suite Business Intelligence v2 ──────────────────────────────────────

export interface BIConfigMetas {
  capacidad_diaria_planchado: number;
  capacidad_diaria_secadora: number;
  capacidad_diaria_kilos: number;
  meta_facturacion_mensual: number;
  meta_margen_pct: number;
  umbral_relavado_pct: number;
  umbral_rotura_pct: number;
  umbral_concentracion_pct: number;
  sla_objetivo_horas: number;
  rendimiento_prendas_hora: number;
}

export interface BIDimensionInfo {
  id: string;
  label: string;
  group: string;
}

export interface BIMetricInfo {
  id: string;
  label: string;
  format: 'currency' | 'number' | 'percent' | 'kg' | 'hours' | string;
  group: string;
}

export interface BIMetaResponse {
  dimensions: BIDimensionInfo[];
  metrics: BIMetricInfo[];
  min_fecha: string | null;
  max_fecha: string | null;
  ultimo_mes_desde: string | null;
  ultimo_mes_hasta: string | null;
  zonas: string[];
  segmentos: string[];
  categorias: string[];
  sectores: string[];
  config: BIConfigMetas;
  total_registros: number;
}

export interface BIQueryFilters {
  hotel_ids?: number[];
  item_ids?: number[];
  sectores?: string[];
  categorias?: string[];
  zonas?: string[];
  segmentos?: string[];
}

export interface BIQueryRequest {
  fecha_desde?: string;
  fecha_hasta?: string;
  compare?: 'none' | 'previous_period' | 'year_over_year';
  dimensions: string[];
  pivot_dimension?: string;
  metrics: string[];
  filters?: BIQueryFilters;
  sort_by?: string;
  sort_dir?: 'ASC' | 'DESC';
  limit?: number;
}

export interface BIPivotMatrix {
  row_dimension: string;
  col_dimension: string;
  metric: string;
  row_keys: string[];
  col_keys: string[];
  cells: Record<string, Record<string, number>>;
  row_totals: Record<string, number>;
  col_totals: Record<string, number>;
  grand_total: number;
  min_val: number;
  max_val: number;
}

export interface BIQueryResponse {
  periodo_actual: [string, string];
  periodo_anterior?: [string, string];
  dimensions: string[];
  metrics: string[];
  rows: Record<string, string | number>[];
  totals: Record<string, number>;
  comparison_totals?: Record<string, number>;
  deltas?: Record<string, number | null>;
  pivot?: BIPivotMatrix;
  row_count: number;
}

export interface BISavedView {
  id: number;
  nombre: string;
  descripcion: string;
  tipo: 'explorer' | 'ai_artifact';
  config: Record<string, unknown>;
  pinned_dashboard: boolean;
  created_by?: number | null;
  created_at: string;
  updated_at: string;
}

export interface BIExecutiveInsight {
  id: string;
  severity: 'positive' | 'warning' | 'danger' | 'info';
  category: string;
  title: string;
  detail: string;
  metric?: string;
}

export interface BITrendPoint {
  bucket: string;
  label: string;
  facturacion: number;
  margen_neto: number;
  prendas_totales: number;
  prendas_limpias: number;
  prendas_relavado: number;
  prendas_rotas: number;
  kilos_estimados: number;
  facturacion_prev: number;
  margen_neto_prev: number;
  prendas_totales_prev: number;
}

export interface BIHotelSummaryRow {
  hotel_id: number;
  hotel: string;
  zona: string;
  segmento: string;
  prendas_totales: number;
  prendas_limpias: number;
  prendas_relavado: number;
  prendas_rotas: number;
  kilos_estimados: number;
  facturacion: number;
  costo_total: number;
  margen_neto: number;
  margen_pct: number;
  tasa_relavado_pct: number;
  cuota_fact_pct: number;
}

export interface BISectorSummary {
  sector: string;
  prendas_totales: number;
  kilos_estimados: number;
  facturacion: number;
  margen_neto: number;
  margen_pct: number;
  participacion_pct: number;
}

export interface BIItemSummaryRow {
  item_id: number;
  nombre: string;
  sector: string;
  categoria: string;
  prendas_totales: number;
  prendas_relavado: number;
  kilos_estimados: number;
  facturacion: number;
  costo_total: number;
  margen_neto: number;
  margen_pct: number;
  participacion_pct: number;
}

export interface BISLASummary {
  total_remitos: number;
  remitos_activos: number;
  remitos_conciliados: number;
  remitos_con_diferencia: number;
  exactitud_pct: number;
  lead_time_promedio_hs: number;
  cumplimiento_sla_pct: number;
  ciclos_medidos: number;
}

export interface BIExecutiveKPIs {
  facturacion_bruta: number;
  costo_total: number;
  margen_neto: number;
  margen_pct: number;
  prendas_totales: number;
  prendas_facturables: number;
  prendas_relavado: number;
  prendas_rotas: number;
  tasa_relavado_pct: number;
  tasa_rotura_pct: number;
  kilos_estimados: number;
  hoteles_activos: number;
  hoteles_cartera: number;
  dias_con_actividad: number;
  promedio_diario_prendas: number;
  utilizacion_planta_pct: number;
}

export interface BIExecutiveResponse {
  fecha_desde: string;
  fecha_hasta: string;
  anterior_desde: string;
  anterior_hasta: string;
  compare_mode: string;
  granularidad: string;
  kpis: BIExecutiveKPIs;
  kpis_anterior: BIExecutiveKPIs;
  deltas: Record<string, number | null>;
  sparklines: Record<string, number[]>;
  sla: BISLASummary;
  tendencia: BITrendPoint[];
  top_hoteles: BIHotelSummaryRow[];
  sectores: BISectorSummary[];
  top_items: BIItemSummaryRow[];
  insights: BIExecutiveInsight[];
  config: BIConfigMetas;
}

export interface BIWaterfallStep {
  label: string;
  amount: number;
  type: 'revenue' | 'cost' | 'margin';
}

export interface BIRentabilidadHotel {
  hotel_id: number;
  hotel: string;
  zona: string;
  segmento: string;
  prendas_totales: number;
  prendas_relavado: number;
  kilos_estimados: number;
  facturacion: number;
  costo_quimico: number;
  costo_energia: number;
  costo_mano_obra: number;
  costo_relavado_extra: number;
  costo_total: number;
  margen_neto: number;
  margen_pct: number;
  tasa_relavado_pct: number;
  cuadrante: 'Estrella' | 'Vaca Lechera' | 'En Riesgo' | 'A Revisar' | string;
}

export interface BIRentabilidadResponse {
  fecha_desde: string;
  fecha_hasta: string;
  facturacion_total: number;
  costo_quimico: number;
  costo_energia: number;
  costo_mano_obra: number;
  costo_relavado_extra: number;
  costo_total: number;
  margen_neto: number;
  margen_pct: number;
  waterfall: BIWaterfallStep[];
  hoteles: BIRentabilidadHotel[];
  items: BIItemSummaryRow[];
  sectores: BISectorSummary[];
  meta_margen_pct: number;
}

export interface BICalidadHotelRow {
  hotel_id: number;
  hotel: string;
  prendas_totales: number;
  prendas_relavado: number;
  prendas_rotas: number;
  tasa_relavado_pct: number;
  tasa_rotura_pct: number;
  costo_relavado_extra: number;
  total_remitos: number;
  remitos_con_diferencia: number;
  diferencia_acumulada: number;
}

export interface BICalidadItemRow {
  item_id: number;
  item: string;
  sector: string;
  prendas_totales: number;
  prendas_relavado: number;
  prendas_rotas: number;
  tasa_relavado_pct: number;
  tasa_rotura_pct: number;
}

export interface BICicloSLARow {
  envio_id: number;
  fecha: string;
  hotel: string;
  codigo_qr: string;
  numero_remito?: string | null;
  estado_envio: string;
  estado_conciliacion: string;
  total_declarado: number;
  total_procesado: number;
  diferencia_prendas: number;
  horas_hasta_retiro?: number | null;
  horas_en_planta?: number | null;
  horas_ciclo_total?: number | null;
  cumple_sla?: boolean | null;
}

export interface BICalidadSLAResponse {
  fecha_desde: string;
  fecha_hasta: string;
  total_prendas: number;
  total_relavado: number;
  total_rotas: number;
  tasa_relavado_pct: number;
  tasa_rotura_pct: number;
  costo_relavado_extra: number;
  umbral_relavado_pct: number;
  umbral_rotura_pct: number;
  sla_objetivo_horas: number;
  sla: BISLASummary;
  tendencia_calidad: BITrendPoint[];
  por_hotel: BICalidadHotelRow[];
  por_item: BICalidadItemRow[];
  ciclos_recientes: BICicloSLARow[];
}

export interface BIParetoHotelRow {
  pos: number;
  hotel_id: number;
  hotel: string;
  zona: string;
  segmento: string;
  facturacion: number;
  margen_neto: number;
  prendas_totales: number;
  participacion_pct: number;
  acumulado_pct: number;
  clase_abc: 'A' | 'B' | 'C' | string;
}

export interface BIChurnHotelRow {
  hotel_id: number;
  hotel: string;
  zona: string;
  segmento: string;
  facturacion_actual: number;
  facturacion_anterior: number;
  prendas_actual: number;
  prendas_anterior: number;
  delta_fact_pct: number | null;
  ultima_actividad: string | null;
  dias_inactivo: number | null;
  estado_salud: string;
}

export interface BIClientesRetencionResponse {
  fecha_desde: string;
  fecha_hasta: string;
  total_activos_cartera: number;
  con_movimiento: number;
  sin_movimiento: number;
  concentracion_top3_pct: number;
  clientes_clase_a: number;
  clientes_en_riesgo: number;
  pareto: BIParetoHotelRow[];
  radar_retencion: BIChurnHotelRow[];
}

export interface BIHeatmapDay {
  dow: number;
  dia: string;
  muestras_dias: number;
  prom_planchado: number;
  prom_secadora: number;
  prom_total_prendas: number;
  prom_kilos: number;
  util_planchado_pct: number;
  util_secadora_pct: number;
  util_kilos_pct: number;
}

export interface BIForecastDay {
  fecha: string;
  dia: string;
  es_fin_de_semana: boolean;
  prendas_estimadas: number;
  kilos_estimados: number;
  horas_hombre: number;
  operarios_sugeridos: number;
  utilizacion_pct: number;
}

export interface BICapacidadForecastResponse {
  fecha_desde: string;
  fecha_hasta: string;
  horizonte_dias: number;
  factor_estacional: number;
  temporada: string;
  tiene_historial: boolean;
  capacidad_planchado: number;
  capacidad_secadora: number;
  capacidad_kilos: number;
  rendimiento_prendas_hora: number;
  heatmap: BIHeatmapDay[];
  forecast: BIForecastDay[];
  total_prendas_proy: number;
  total_kilos_proy: number;
  litros_detergente: number;
  litros_blanqueador: number;
  litros_suavizante: number;
  pico_operarios: number;
  dias_sobrecarga: number;
}




