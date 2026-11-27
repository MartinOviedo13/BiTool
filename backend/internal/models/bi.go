package models

import (
	"encoding/json"
	"time"
)

// BIConfigMetas almacena capacidades de planta, metas gerenciales y umbrales de alertas.
type BIConfigMetas struct {
	CapacidadDiariaPlanchado int       `json:"capacidad_diaria_planchado"`
	CapacidadDiariaSecadora  int       `json:"capacidad_diaria_secadora"`
	CapacidadDiariaKilos     float64   `json:"capacidad_diaria_kilos"`
	MetaFacturacionMensual   float64   `json:"meta_facturacion_mensual"`
	MetaMargenPct            float64   `json:"meta_margen_pct"`
	UmbralRelavadoPct        float64   `json:"umbral_relavado_pct"`
	UmbralRoturaPct          float64   `json:"umbral_rotura_pct"`
	UmbralConcentracionPct   float64   `json:"umbral_concentracion_pct"`
	SLAObjetivoHoras         float64   `json:"sla_objetivo_horas"`
	RendimientoPrendasHora   int       `json:"rendimiento_prendas_hora"`
	UpdatedAt                time.Time `json:"updated_at,omitempty"`
}

// BIDimensionInfo describe una dimensión consultable del motor BI.
type BIDimensionInfo struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Group string `json:"group"`
}

// BIMetricInfo describe una medida consultable del motor BI.
type BIMetricInfo struct {
	ID     string `json:"id"`
	Label  string `json:"label"`
	Format string `json:"format"` // currency, number, percent, kg, hours
	Group  string `json:"group"`
}

// BIMetaResponse expone metadatos del catálogo semántico, rangos con datos y configuración BI.
type BIMetaResponse struct {
	Dimensions      []BIDimensionInfo `json:"dimensions"`
	Metrics         []BIMetricInfo    `json:"metrics"`
	MinFecha        *string           `json:"min_fecha"`
	MaxFecha        *string           `json:"max_fecha"`
	UltimoMesDesde  *string           `json:"ultimo_mes_desde"`
	UltimoMesHasta  *string           `json:"ultimo_mes_hasta"`
	Zonas           []string          `json:"zonas"`
	Segmentos       []string          `json:"segmentos"`
	Categorias      []string          `json:"categorias"`
	Sectores        []string          `json:"sectores"`
	Config          BIConfigMetas     `json:"config"`
	TotalRegistros  int               `json:"total_registros"`
}

// BIQueryFilters agrupa los filtros dimensionales multi-selección del motor BI.
type BIQueryFilters struct {
	HotelIDs   []int    `json:"hotel_ids,omitempty"`
	ItemIDs    []int    `json:"item_ids,omitempty"`
	Sectores   []string `json:"sectores,omitempty"`
	Categorias []string `json:"categorias,omitempty"`
	Zonas      []string `json:"zonas,omitempty"`
	Segmentos  []string `json:"segmentos,omitempty"`
}

// BIQueryRequest define una consulta declarativa al motor semántico POST /api/bi/query.
type BIQueryRequest struct {
	FechaDesde     string         `json:"fecha_desde,omitempty"`
	FechaHasta     string         `json:"fecha_hasta,omitempty"`
	Compare        string         `json:"compare,omitempty"` // none, previous_period, year_over_year
	Dimensions     []string       `json:"dimensions"`
	PivotDimension string         `json:"pivot_dimension,omitempty"`
	Metrics        []string       `json:"metrics"`
	Filters        BIQueryFilters `json:"filters,omitempty"`
	SortBy         string         `json:"sort_by,omitempty"`
	SortDir        string         `json:"sort_dir,omitempty"` // ASC, DESC
	Limit          int            `json:"limit,omitempty"`
}

// BIPivotMatrix representa una tabla dinámica pre-calculada lista para renderizar.
type BIPivotMatrix struct {
	RowDimension string                        `json:"row_dimension"`
	ColDimension string                        `json:"col_dimension"`
	Metric       string                        `json:"metric"`
	RowKeys      []string                      `json:"row_keys"`
	ColKeys      []string                      `json:"col_keys"`
	Cells        map[string]map[string]float64 `json:"cells"`
	RowTotals    map[string]float64            `json:"row_totals"`
	ColTotals    map[string]float64            `json:"col_totals"`
	GrandTotal   float64                       `json:"grand_total"`
	MinVal       float64                       `json:"min_val"`
	MaxVal       float64                       `json:"max_val"`
}

// BIQueryResponse devuelve el resultado tabular, totales, deltas y matriz pivot opcional.
type BIQueryResponse struct {
	PeriodoActual    [2]string          `json:"periodo_actual"`
	PeriodoAnterior  *[2]string         `json:"periodo_anterior,omitempty"`
	Dimensions       []string           `json:"dimensions"`
	Metrics          []string           `json:"metrics"`
	Rows             []map[string]any   `json:"rows"`
	Totals           map[string]float64 `json:"totals"`
	ComparisonTotals map[string]float64 `json:"comparison_totals,omitempty"`
	Deltas           map[string]*float64 `json:"deltas,omitempty"`
	Pivot            *BIPivotMatrix     `json:"pivot,omitempty"`
	RowCount         int                `json:"row_count"`
}

// BISavedView persiste una vista del Explorador BI o un artefacto fijado desde Copilot IA.
type BISavedView struct {
	ID              int             `json:"id"`
	Nombre          string          `json:"nombre"`
	Descripcion     string          `json:"descripcion"`
	Tipo            string          `json:"tipo"` // explorer | ai_artifact
	Config          json.RawMessage `json:"config"`
	PinnedDashboard bool            `json:"pinned_dashboard"`
	CreatedBy       *int            `json:"created_by,omitempty"`
	CreatedAt       time.Time       `json:"created_at"`
	UpdatedAt       time.Time       `json:"updated_at"`
}

// ── Executive Overview BI ───────────────────────────────────────────────

type BIExecutiveInsight struct {
	ID       string `json:"id"`
	Severity string `json:"severity"` // positive, warning, danger, info
	Category string `json:"category"`
	Title    string `json:"title"`
	Detail   string `json:"detail"`
	Metric   string `json:"metric,omitempty"`
}

type BITrendPoint struct {
	Bucket            string  `json:"bucket"`
	Label             string  `json:"label"`
	Facturacion       float64 `json:"facturacion"`
	MargenNeto        float64 `json:"margen_neto"`
	PrendasTotales    int     `json:"prendas_totales"`
	PrendasLimpias    int     `json:"prendas_limpias"`
	PrendasRelavado   int     `json:"prendas_relavado"`
	PrendasRotas      int     `json:"prendas_rotas"`
	KilosEstimados    float64 `json:"kilos_estimados"`
	FacturacionPrev   float64 `json:"facturacion_prev"`
	MargenNetoPrev    float64 `json:"margen_neto_prev"`
	PrendasTotalesPrev int    `json:"prendas_totales_prev"`
}

type BIHotelSummaryRow struct {
	HotelID         int     `json:"hotel_id"`
	Hotel           string  `json:"hotel"`
	Zona            string  `json:"zona"`
	Segmento        string  `json:"segmento"`
	PrendasTotales  int     `json:"prendas_totales"`
	PrendasLimpias  int     `json:"prendas_limpias"`
	PrendasRelavado int     `json:"prendas_relavado"`
	PrendasRotas    int     `json:"prendas_rotas"`
	KilosEstimados  float64 `json:"kilos_estimados"`
	Facturacion     float64 `json:"facturacion"`
	CostoTotal      float64 `json:"costo_total"`
	MargenNeto      float64 `json:"margen_neto"`
	MargenPct       float64 `json:"margen_pct"`
	TasaRelavadoPct float64 `json:"tasa_relavado_pct"`
	CuotaFactPct    float64 `json:"cuota_fact_pct"`
}

type BISectorSummary struct {
	Sector          string  `json:"sector"`
	PrendasTotales  int     `json:"prendas_totales"`
	KilosEstimados  float64 `json:"kilos_estimados"`
	Facturacion     float64 `json:"facturacion"`
	MargenNeto      float64 `json:"margen_neto"`
	MargenPct       float64 `json:"margen_pct"`
	ParticipacionPct float64 `json:"participacion_pct"`
}

type BIItemSummaryRow struct {
	ItemID          int     `json:"item_id"`
	Nombre          string  `json:"nombre"`
	Sector          string  `json:"sector"`
	Categoria       string  `json:"categoria"`
	PrendasTotales  int     `json:"prendas_totales"`
	PrendasRelavado int     `json:"prendas_relavado"`
	KilosEstimados  float64 `json:"kilos_estimados"`
	Facturacion     float64 `json:"facturacion"`
	CostoTotal      float64 `json:"costo_total"`
	MargenNeto      float64 `json:"margen_neto"`
	MargenPct       float64 `json:"margen_pct"`
	ParticipacionPct float64 `json:"participacion_pct"`
}

type BISLASummary struct {
	TotalRemitos        int     `json:"total_remitos"`
	RemitosActivos      int     `json:"remitos_activos"`
	RemitosConciliados  int     `json:"remitos_conciliados"`
	RemitosConDiferencia int    `json:"remitos_con_diferencia"`
	ExactitudPct        float64 `json:"exactitud_pct"`
	LeadTimePromedioHs  float64 `json:"lead_time_promedio_hs"`
	CumplimientoSLAPct  float64 `json:"cumplimiento_sla_pct"`
	CiclosMedidos       int     `json:"ciclos_medidos"`
}

type BIExecutiveKPIs struct {
	FacturacionBruta   float64 `json:"facturacion_bruta"`
	CostoTotal         float64 `json:"costo_total"`
	MargenNeto         float64 `json:"margen_neto"`
	MargenPct          float64 `json:"margen_pct"`
	PrendasTotales     int     `json:"prendas_totales"`
	PrendasFacturables int     `json:"prendas_facturables"`
	PrendasRelavado    int     `json:"prendas_relavado"`
	PrendasRotas       int     `json:"prendas_rotas"`
	TasaRelavadoPct    float64 `json:"tasa_relavado_pct"`
	TasaRoturaPct      float64 `json:"tasa_rotura_pct"`
	KilosEstimados     float64 `json:"kilos_estimados"`
	HotelesActivos     int     `json:"hoteles_activos"`
	HotelesCartera     int     `json:"hoteles_cartera"`
	DiasConActividad   int     `json:"dias_con_actividad"`
	PromedioDiarioPrendas float64 `json:"promedio_diario_prendas"`
	UtilizacionPlantaPct float64 `json:"utilizacion_planta_pct"`
}

type BIExecutiveResponse struct {
	FechaDesde      string               `json:"fecha_desde"`
	FechaHasta      string               `json:"fecha_hasta"`
	AnteriorDesde   string               `json:"anterior_desde"`
	AnteriorHasta   string               `json:"anterior_hasta"`
	CompareMode     string               `json:"compare_mode"`
	Granularidad    string               `json:"granularidad"`
	KPIs            BIExecutiveKPIs      `json:"kpis"`
	KPIsAnterior    BIExecutiveKPIs      `json:"kpis_anterior"`
	Deltas          map[string]*float64  `json:"deltas"`
	Sparklines      map[string][]float64 `json:"sparklines"`
	SLA             BISLASummary         `json:"sla"`
	Tendencia       []BITrendPoint       `json:"tendencia"`
	TopHoteles      []BIHotelSummaryRow  `json:"top_hoteles"`
	Sectores        []BISectorSummary    `json:"sectores"`
	TopItems        []BIItemSummaryRow   `json:"top_items"`
	Insights        []BIExecutiveInsight `json:"insights"`
	Config          BIConfigMetas        `json:"config"`
}

// ── Rentabilidad & Unit Economics ───────────────────────────────────────

type BIWaterfallStep struct {
	Label  string  `json:"label"`
	Amount float64 `json:"amount"`
	Type   string  `json:"type"` // revenue, cost, margin
}

type BIRentabilidadHotel struct {
	HotelID           int     `json:"hotel_id"`
	Hotel             string  `json:"hotel"`
	Zona              string  `json:"zona"`
	Segmento          string  `json:"segmento"`
	PrendasTotales    int     `json:"prendas_totales"`
	PrendasRelavado   int     `json:"prendas_relavado"`
	KilosEstimados    float64 `json:"kilos_estimados"`
	Facturacion       float64 `json:"facturacion"`
	CostoQuimico      float64 `json:"costo_quimico"`
	CostoEnergia      float64 `json:"costo_energia"`
	CostoManoObra     float64 `json:"costo_mano_obra"`
	CostoRelavadoExtra float64 `json:"costo_relavado_extra"`
	CostoTotal        float64 `json:"costo_total"`
	MargenNeto        float64 `json:"margen_neto"`
	MargenPct         float64 `json:"margen_pct"`
	TasaRelavadoPct   float64 `json:"tasa_relavado_pct"`
	Cuadrante         string  `json:"cuadrante"` // Estrella, Vaca Lechera, En Riesgo, A Revisar
}

type BIRentabilidadResponse struct {
	FechaDesde       string                `json:"fecha_desde"`
	FechaHasta       string                `json:"fecha_hasta"`
	FacturacionTotal float64               `json:"facturacion_total"`
	CostoQuimico     float64               `json:"costo_quimico"`
	CostoEnergia     float64               `json:"costo_energia"`
	CostoManoObra    float64               `json:"costo_mano_obra"`
	CostoRelavadoExtra float64             `json:"costo_relavado_extra"`
	CostoTotal       float64               `json:"costo_total"`
	MargenNeto       float64               `json:"margen_neto"`
	MargenPct        float64               `json:"margen_pct"`
	Waterfall        []BIWaterfallStep     `json:"waterfall"`
	Hoteles          []BIRentabilidadHotel `json:"hoteles"`
	Items            []BIItemSummaryRow    `json:"items"`
	Sectores         []BISectorSummary     `json:"sectores"`
	MetaMargenPct    float64               `json:"meta_margen_pct"`
}

// ── Calidad, Auditoría & SLA ────────────────────────────────────────────

type BICalidadHotelRow struct {
	HotelID             int     `json:"hotel_id"`
	Hotel               string  `json:"hotel"`
	PrendasTotales      int     `json:"prendas_totales"`
	PrendasRelavado     int     `json:"prendas_relavado"`
	PrendasRotas        int     `json:"prendas_rotas"`
	TasaRelavadoPct     float64 `json:"tasa_relavado_pct"`
	TasaRoturaPct       float64 `json:"tasa_rotura_pct"`
	CostoRelavadoExtra  float64 `json:"costo_relavado_extra"`
	TotalRemitos        int     `json:"total_remitos"`
	RemitosConDiferencia int    `json:"remitos_con_diferencia"`
	DiferenciaAcumulada int     `json:"diferencia_acumulada"`
}

type BICalidadItemRow struct {
	ItemID          int     `json:"item_id"`
	Item            string  `json:"item"`
	Sector          string  `json:"sector"`
	PrendasTotales  int     `json:"prendas_totales"`
	PrendasRelavado int     `json:"prendas_relavado"`
	PrendasRotas    int     `json:"prendas_rotas"`
	TasaRelavadoPct float64 `json:"tasa_relavado_pct"`
	TasaRoturaPct   float64 `json:"tasa_rotura_pct"`
}

type BICicloSLARow struct {
	EnvioID            int      `json:"envio_id"`
	Fecha              string   `json:"fecha"`
	Hotel              string   `json:"hotel"`
	CodigoQR           string   `json:"codigo_qr"`
	NumeroRemito       *string  `json:"numero_remito,omitempty"`
	EstadoEnvio        string   `json:"estado_envio"`
	EstadoConciliacion string   `json:"estado_conciliacion"`
	TotalDeclarado     int      `json:"total_declarado"`
	TotalProcesado     int      `json:"total_procesado"`
	DiferenciaPrendas  int      `json:"diferencia_prendas"`
	HorasHastaRetiro   *float64 `json:"horas_hasta_retiro,omitempty"`
	HorasEnPlanta      *float64 `json:"horas_en_planta,omitempty"`
	HorasCicloTotal    *float64 `json:"horas_ciclo_total,omitempty"`
	CumpleSLA          *bool    `json:"cumple_sla,omitempty"`
}

type BICalidadSLAResponse struct {
	FechaDesde         string              `json:"fecha_desde"`
	FechaHasta         string              `json:"fecha_hasta"`
	TotalPrendas       int                 `json:"total_prendas"`
	TotalRelavado      int                 `json:"total_relavado"`
	TotalRotas         int                 `json:"total_rotas"`
	TasaRelavadoPct    float64             `json:"tasa_relavado_pct"`
	TasaRoturaPct      float64             `json:"tasa_rotura_pct"`
	CostoRelavadoExtra float64             `json:"costo_relavado_extra"`
	UmbralRelavadoPct  float64             `json:"umbral_relavado_pct"`
	UmbralRoturaPct    float64             `json:"umbral_rotura_pct"`
	SLAObjetivoHoras   float64             `json:"sla_objetivo_horas"`
	SLA                BISLASummary        `json:"sla"`
	TendenciaCalidad   []BITrendPoint      `json:"tendencia_calidad"`
	PorHotel           []BICalidadHotelRow `json:"por_hotel"`
	PorItem            []BICalidadItemRow  `json:"por_item"`
	CiclosRecientes    []BICicloSLARow     `json:"ciclos_recientes"`
}

// ── Clientes, Pareto ABC & Retención (Churn) ────────────────────────────

type BIParetoHotelRow struct {
	Pos             int     `json:"pos"`
	HotelID         int     `json:"hotel_id"`
	Hotel           string  `json:"hotel"`
	Zona            string  `json:"zona"`
	Segmento        string  `json:"segmento"`
	Facturacion     float64 `json:"facturacion"`
	MargenNeto      float64 `json:"margen_neto"`
	PrendasTotales  int     `json:"prendas_totales"`
	ParticipacionPct float64 `json:"participacion_pct"`
	AcumuladoPct    float64 `json:"acumulado_pct"`
	ClaseABC        string  `json:"clase_abc"` // A, B, C
}

type BIChurnHotelRow struct {
	HotelID             int      `json:"hotel_id"`
	Hotel               string   `json:"hotel"`
	Zona                string   `json:"zona"`
	Segmento            string   `json:"segmento"`
	FacturacionActual   float64  `json:"facturacion_actual"`
	FacturacionAnterior float64  `json:"facturacion_anterior"`
	PrendasActual       int      `json:"prendas_actual"`
	PrendasAnterior     int      `json:"prendas_anterior"`
	DeltaFactPct        *float64 `json:"delta_fact_pct"`
	UltimaActividad     *string  `json:"ultima_actividad"`
	DiasInactivo        *int     `json:"dias_inactivo"`
	EstadoSalud         string   `json:"estado_salud"` // Creciendo, Estable, En caída, En riesgo, Sin actividad
}

type BIClientesRetencionResponse struct {
	FechaDesde         string             `json:"fecha_desde"`
	FechaHasta         string             `json:"fecha_hasta"`
	TotalActivosCartera int               `json:"total_activos_cartera"`
	ConMovimiento      int                `json:"con_movimiento"`
	SinMovimiento      int                `json:"sin_movimiento"`
	ConcentracionTop3Pct float64          `json:"concentracion_top3_pct"`
	ClientesClaseA     int                `json:"clientes_clase_a"`
	ClientesEnRiesgo   int                `json:"clientes_en_riesgo"`
	Pareto             []BIParetoHotelRow `json:"pareto"`
	RadarRetencion     []BIChurnHotelRow  `json:"radar_retencion"`
}

// ── Capacidad de Planta & Demanda Predictiva ────────────────────────────

type BIHeatmapDay struct {
	Dow                int     `json:"dow"`
	Dia                string  `json:"dia"`
	MuestrasDias       int     `json:"muestras_dias"`
	PromPlanchado      float64 `json:"prom_planchado"`
	PromSecadora       float64 `json:"prom_secadora"`
	PromTotalPrendas   float64 `json:"prom_total_prendas"`
	PromKilos          float64 `json:"prom_kilos"`
	UtilPlanchadoPct   float64 `json:"util_planchado_pct"`
	UtilSecadoraPct    float64 `json:"util_secadora_pct"`
	UtilKilosPct       float64 `json:"util_kilos_pct"`
}

type BIForecastDay struct {
	Fecha              string  `json:"fecha"`
	Dia                string  `json:"dia"`
	EsFinDeSemana      bool    `json:"es_fin_de_semana"`
	PrendasEstimadas   int     `json:"prendas_estimadas"`
	KilosEstimados     float64 `json:"kilos_estimados"`
	HorasHombre        float64 `json:"horas_hombre"`
	OperariosSugeridos int     `json:"operarios_sugeridos"`
	UtilizacionPct     float64 `json:"utilizacion_pct"`
}

type BICapacidadForecastResponse struct {
	FechaDesde             string           `json:"fecha_desde"`
	FechaHasta             string           `json:"fecha_hasta"`
	HorizonteDias          int              `json:"horizonte_dias"`
	FactorEstacional       float64          `json:"factor_estacional"`
	Temporada              string           `json:"temporada"`
	TieneHistorial         bool             `json:"tiene_historial"`
	CapacidadPlanchado     int              `json:"capacidad_planchado"`
	CapacidadSecadora      int              `json:"capacidad_secadora"`
	CapacidadKilos         float64          `json:"capacidad_kilos"`
	RendimientoPrendasHora int              `json:"rendimiento_prendas_hora"`
	Heatmap                []BIHeatmapDay   `json:"heatmap"`
	Forecast               []BIForecastDay  `json:"forecast"`
	TotalPrendasProy       int              `json:"total_prendas_proy"`
	TotalKilosProy         float64          `json:"total_kilos_proy"`
	LitrosDetergente       float64          `json:"litros_detergente"`
	LitrosBlanqueador      float64          `json:"litros_blanqueador"`
	LitrosSuavizante       float64          `json:"litros_suavizante"`
	PicoOperarios          int              `json:"pico_operarios"`
	DiasSobrecarga         int              `json:"dias_sobrecarga"`
}
