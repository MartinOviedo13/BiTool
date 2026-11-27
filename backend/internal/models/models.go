package models

import (
	"time"
)

type Hotel struct {
	ID               int     `json:"id"`
	Nombre           string  `json:"nombre"`
	Activo           bool    `json:"activo"`
	TelefonoWhatsApp *string `json:"telefono_whatsapp,omitempty"`
	WhatsAppActivo   bool    `json:"whatsapp_activo"`
	Zona             string  `json:"zona,omitempty"`
	Segmento         string  `json:"segmento,omitempty"`
	Estrellas        *int    `json:"estrellas,omitempty"`
	Habitaciones     *int    `json:"habitaciones,omitempty"`
}

type Item struct {
	ID             int      `json:"id"`
	Nombre         string   `json:"nombre"`
	PrecioUnitario *float64 `json:"precio_unitario"`
	CostoQuimico   *float64 `json:"costo_quimico,omitempty"`
	CostoEnergia   *float64 `json:"costo_energia,omitempty"`
	CostoManoObra  *float64 `json:"costo_mano_obra,omitempty"`
	SeFactura      bool     `json:"se_factura"`
	Sector         string   `json:"sector"`
	Categoria      string   `json:"categoria,omitempty"`
	PesoKg         *float64 `json:"peso_kg,omitempty"`
	Activo         bool     `json:"activo"`
}

type Registro struct {
	ID               int       `json:"id"`
	Fecha            time.Time `json:"fecha"`
	HotelID          int       `json:"hotel_id"`
	ItemID           int       `json:"item_id"`
	Cantidad         int       `json:"cantidad"`
	CantidadRelavado int       `json:"cantidad_relavado"`
	CantidadRota     int       `json:"cantidad_rota"`
	ImportID         *int      `json:"import_id"`
	Hotel            Hotel     `json:"hotel"`
	Item             Item      `json:"item"`
}

type ResumenGeneral struct {
	FechaDesde          *time.Time `json:"fecha_desde"`
	FechaHasta          *time.Time `json:"fecha_hasta"`
	CantidadTotal       int        `json:"cantidad_total"`
	CantidadFacturable  int        `json:"cantidad_facturable"`
	CantidadRelavado    int        `json:"cantidad_relavado"`
	CantidadRotas       int        `json:"cantidad_rotas"`
	KilosEstimados      float64    `json:"kilos_estimados"`
	FacturacionEstimada float64    `json:"facturacion_estimada"`
	CostoTotal          float64    `json:"costo_total"`
	MargenNeto          float64    `json:"margen_neto"`
	MargenPct           float64    `json:"margen_pct"`
}

type RankingHotel struct {
	HotelID       int     `json:"hotel_id"`
	Hotel         string  `json:"hotel"`
	CantidadTotal int     `json:"cantidad_total"`
	Facturacion   float64 `json:"facturacion"`
}

type MetricasResumenResponse struct {
	FechaDesde          *time.Time       `json:"fecha_desde"`
	FechaHasta          *time.Time       `json:"fecha_hasta"`
	FacturacionTotal    float64          `json:"facturacion_total"`
	DeltaFacturacion    *float64         `json:"delta_facturacion"`
	TicketPromedio      float64          `json:"ticket_promedio"`
	DeltaTicketPromedio *float64         `json:"delta_ticket_promedio"`
	TotalRemitos        int              `json:"total_remitos"`
	RemitosActivos      int              `json:"remitos_activos"`
	TiempoMedioHoras    float64          `json:"tiempo_medio_horas"`
	PrendasTotales      int              `json:"prendas_totales"`
	DeltaPrendasTotales *float64         `json:"delta_prendas_totales"`
	PrendasEstrella     []PrendaEstrella `json:"prendas_estrella"`
}

type PrendaEstrella struct {
	ItemID      int     `json:"item_id"`
	Nombre      string  `json:"nombre"`
	Cantidad    int     `json:"cantidad"`
	Facturacion float64 `json:"facturacion"`
	Porcentaje  float64 `json:"porcentaje"`
}

// ComparacionPeriodo agrupa las metricas del periodo actual y el anterior para
// calcular variaciones en el frontend.
type ComparacionPeriodo struct {
	ActualAt                   *time.Time `json:"actual_desde"`
	ActualHasta                *time.Time `json:"actual_hasta"`
	AnteriorDesde              *time.Time `json:"anterior_desde"`
	AnteriorHasta              *time.Time `json:"anterior_hasta"`
	// Actual
	CantidadTotalActual        int     `json:"cantidad_total_actual"`
	CantidadFacturableActual   int     `json:"cantidad_facturable_actual"`
	CantidadRelavadoActual     int     `json:"cantidad_relavado_actual"`
	CantidadRotasActual        int     `json:"cantidad_rotas_actual"`
	FacturacionActual          float64 `json:"facturacion_actual"`
	MargenActual               float64 `json:"margen_actual"`
	// Anterior
	CantidadTotalAnterior      int     `json:"cantidad_total_anterior"`
	CantidadFacturableAnterior int     `json:"cantidad_facturable_anterior"`
	CantidadRelavadoAnterior   int     `json:"cantidad_relavado_anterior"`
	CantidadRotasAnterior      int     `json:"cantidad_rotas_anterior"`
	FacturacionAnterior        float64 `json:"facturacion_anterior"`
	MargenAnterior             float64 `json:"margen_anterior"`
}

// TendenciaRegistro es un punto de la serie temporal (por fecha).
type TendenciaRegistro struct {
	Fecha            string  `json:"fecha"`
	CantidadTotal    int     `json:"cantidad_total"`
	Facturacion      float64 `json:"facturacion"`
	CantidadFacturable int   `json:"cantidad_facturable"`
}

// Usuario representa un usuario del sistema con su rol.
type Usuario struct {
	ID               int     `json:"id"`
	Username         string  `json:"username"`
	Rol              string  `json:"rol"`
	HotelID          *int    `json:"hotel_id,omitempty"`
	HotelNombre      *string `json:"hotel_nombre,omitempty"`
	Activo           bool    `json:"activo"`
	TelefonoWhatsApp *string `json:"telefono_whatsapp,omitempty"`
}

// LoginRequest es el cuerpo del POST /auth/login.
type LoginRequest struct {
	Username string `json:"username"`
	Password string `json:"password"`
}

// LoginResponse es la respuesta exitosa del POST /auth/login.
type LoginResponse struct {
	ID          int     `json:"id"`
	Token       string  `json:"token"`
	Rol         string  `json:"rol"`
	Username    string  `json:"username"`
	HotelID     *int    `json:"hotel_id,omitempty"`
	HotelNombre *string `json:"hotel_nombre,omitempty"`
}

// Modelos para Portal B2B (Envios / Remitos)
type Envio struct {
	ID                  int            `json:"id"`
	HotelID             int            `json:"hotel_id"`
	Hotel               *Hotel         `json:"hotel,omitempty"`
	Fecha               time.Time      `json:"fecha"`
	CodigoQR            string         `json:"codigo_qr"`
	NumeroRemito        *string        `json:"numero_remito,omitempty"`
	Observaciones       *string        `json:"observaciones,omitempty"`
	TotalPrendas        int            `json:"total_prendas,omitempty"`
	Estado              string         `json:"estado"` // listo_para_retiro, retirado, en_planta, entregado
	RetiradoPorID       *int           `json:"retirado_por_id,omitempty"`
	RetiradoPorUsername *string        `json:"retirado_por_username,omitempty"`
	RetiradoEn          *time.Time     `json:"retirado_en,omitempty"`
	ObservacionRetiro   *string        `json:"observacion_retiro,omitempty"`
	CreadoEn            time.Time      `json:"creado_en"`
	Detalles            []EnvioDetalle `json:"detalles,omitempty"`
}

type RetiroItemDTO struct {
	ItemNombre        string `json:"item_nombre"`
	CantidadDeclarada int    `json:"cantidad_declarada"`
}

type RetiroPendienteDTO struct {
	EnvioID             int             `json:"envio_id"`
	HotelID             int             `json:"hotel_id"`
	HotelNombre         string          `json:"hotel_nombre"`
	Fecha               string          `json:"fecha"`
	CodigoQR            string          `json:"codigo_qr"`
	Estado              string          `json:"estado"` // listo_para_retiro, retirado
	TotalPrendas        int             `json:"total_prendas"`
	CreadoEn            time.Time       `json:"creado_en"`
	RetiradoEn          *time.Time      `json:"retirado_en,omitempty"`
	RetiradoPorUsername *string         `json:"retirado_por_username,omitempty"`
	ObservacionRetiro   *string         `json:"observacion_retiro,omitempty"`
	Detalles            []RetiroItemDTO `json:"detalles"`
}

type ConfirmarRetiroRequest struct {
	Observacion string `json:"observacion"`
}

type EnvioDetalle struct {
	ID                int    `json:"id"`
	EnvioID           int    `json:"envio_id"`
	ItemID            int    `json:"item_id"`
	Item              *Item  `json:"item,omitempty"`
	CantidadDeclarada int    `json:"cantidad_declarada"`
}

type CreateEnvioRequest struct {
	HotelID       *int              `json:"hotel_id,omitempty"`
	Fecha         string            `json:"fecha"` // YYYY-MM-DD
	NumeroRemito  string            `json:"numero_remito,omitempty"`
	Observaciones string            `json:"observaciones,omitempty"`
	Detalles      []CreateEnvioItem `json:"detalles"`
}

type CreateEnvioItem struct {
	ItemID            int `json:"item_id"`
	CantidadDeclarada int `json:"cantidad_declarada"`
}

type AuditoriaItem struct {
	Fecha             string `json:"fecha"`
	HotelID           int    `json:"hotel_id"`
	HotelNombre       string `json:"hotel_nombre"`
	ItemID            int    `json:"item_id"`
	ItemNombre        string `json:"item_nombre"`
	CantidadDeclarada int    `json:"cantidad_declarada"`
	CantidadLimpia    int    `json:"cantidad_limpia"`
	CantidadRelavado  int    `json:"cantidad_relavado"`
	CantidadRota      int    `json:"cantidad_rota"`
	TotalContado      int    `json:"total_contado"`
	Diferencia        int    `json:"diferencia"`
	Estado            string `json:"estado"` // OK, FALTANTE, SOBRANTE, PENDIENTE_LAVADERO, SIN_REMITO
	NumerosRemito     string `json:"numeros_remito,omitempty"`
}

type ConteoRequest struct {
	Fecha            string `json:"fecha"` // YYYY-MM-DD
	HotelID          int    `json:"hotel_id"`
	ItemID           int    `json:"item_id"`
	CantidadLimpia   int    `json:"cantidad_limpia"`
	CantidadRelavado int    `json:"cantidad_relavado"`
	CantidadRota     int    `json:"cantidad_rota"`
}

type PortalHotelDashboard struct {
	HotelNombre        string               `json:"hotel_nombre"`
	TotalPrendasMes    int                  `json:"total_prendas_mes"`
	PrendasFacturables int                  `json:"prendas_facturables"`
	PrendasRelavadas   int                  `json:"prendas_relavadas"`
	PrendasRotas       int                  `json:"prendas_rotas"`
	TasaRelavado       float64              `json:"tasa_relavado"`
	TasaRotura         float64              `json:"tasa_rotura"`
	GastoEstimadoMes   float64              `json:"gasto_estimado_mes"`
	RopaEnLavadero     []PrendaEstadoHotel  `json:"ropa_en_lavadero"`
	EnviosRecientes    []Envio              `json:"envios_recientes"`
	ConsumoPorPrenda   []PrendaConsumoHotel `json:"consumo_por_prenda"`
}

type PrendaEstadoHotel struct {
	ItemID           int    `json:"item_id"`
	ItemNombre       string `json:"item_nombre"`
	EnRelavado       int    `json:"en_relavado"`
	DadasDeBaja      int    `json:"dadas_de_baja"`
	LimpiasDevueltas int    `json:"limpias_devueltas"`
}

type PrendaConsumoHotel struct {
	ItemID     int     `json:"item_id"`
	ItemNombre string  `json:"item_nombre"`
	Cantidad   int     `json:"cantidad"`
	Subtotal   float64 `json:"subtotal"`
}

type FichaHotel360 struct {
	HotelID                   int                  `json:"hotel_id"`
	HotelNombre               string               `json:"hotel_nombre"`
	Activo                    bool                 `json:"activo"`
	Zona                      string               `json:"zona,omitempty"`
	Segmento                  string               `json:"segmento,omitempty"`
	Habitaciones              *int                 `json:"habitaciones,omitempty"`
	FechaDesde                string               `json:"fecha_desde"`
	FechaHasta                string               `json:"fecha_hasta"`
	TotalPrendas              int                  `json:"total_prendas"`
	PrendasFacturables        int                  `json:"prendas_facturables"`
	PrendasRelavadas          int                  `json:"prendas_relavadas"`
	PrendasRotas              int                  `json:"prendas_rotas"`
	KilosEstimados            float64              `json:"kilos_estimados"`
	FacturacionEstimada       float64              `json:"facturacion_estimada"`
	CostoTotal                float64              `json:"costo_total"`
	MargenNeto                float64              `json:"margen_neto"`
	MargenPct                 float64              `json:"margen_pct"`
	TasaRelavado              float64              `json:"tasa_relavado"`
	TasaRotura                float64              `json:"tasa_rotura"`
	TasaRelavadoPromedioTotal float64              `json:"tasa_relavado_promedio_total"`
	ConsumoPrendas            []ItemConsumoDetalle `json:"consumo_prendas"`
	TotalEnvios               int                  `json:"total_envios"`
	TotalPrendasDeclaradas    int                  `json:"total_prendas_declaradas"`
	TotalPrendasAuditadas     int                  `json:"total_prendas_auditadas"`
	DiferenciaTotal           int                  `json:"diferencia_total"`
	EvolucionMensual          []EvolucionMesHotel  `json:"evolucion_mensual"`
	RopaEnLavadero            []PrendaEstadoHotel  `json:"ropa_en_lavadero"`
	EnviosRecientes           []Envio              `json:"envios_recientes"`
}

type ItemConsumoDetalle struct {
	ItemID             int      `json:"item_id"`
	ItemNombre         string   `json:"item_nombre"`
	PrecioUnitario     *float64 `json:"precio_unitario"`
	SeFactura          bool     `json:"se_factura"`
	CantidadFacturable int      `json:"cantidad_facturable"`
	CantidadRelavado   int      `json:"cantidad_relavado"`
	CantidadRota       int      `json:"cantidad_rota"`
	Subtotal           float64  `json:"subtotal"`
}

type EvolucionMesHotel struct {
	Mes         string  `json:"mes"`
	Cantidad    int     `json:"cantidad"`
	Facturacion float64 `json:"facturacion"`
	Relavado    int     `json:"relavado"`
}


type Import struct {
	ID             int       `json:"id"`
	NombreArchivo  string    `json:"nombre_archivo"`
	Estado         string    `json:"estado"`
	FilasTotales   int       `json:"filas_totales"`
	FilasConError  int       `json:"filas_con_error"`
	Errores        any       `json:"errores"`
	CreadoEn       time.Time `json:"creado_en"`
}

type StagingRegistro struct {
	ID        int       `json:"id"`
	ImportID  int       `json:"import_id"`
	Fecha     time.Time `json:"fecha"`
	HotelID   int       `json:"hotel_id"`
	ItemID    int       `json:"item_id"`
	Cantidad  int       `json:"cantidad"`
}

// Modelos para Circuito Operativo de Conciliacion y Notificaciones
type MuestraItemConciliacion struct {
	ItemID               int     `json:"item_id"`
	ItemNombre           string  `json:"item_nombre"`
	CantRemito           int     `json:"cant_remito"`
	CantProcesadaPrendas int     `json:"cant_procesada_prendas"`
	CantProcesadaKilos   float64 `json:"cant_procesada_kilos"`
	Diferencia           int     `json:"diferencia"`
}

type DespachoConciliacion struct {
	ID                    int                       `json:"id"`
	HotelID               int                       `json:"hotel_id"`
	HotelNombre           string                    `json:"hotel_nombre"`
	RemitoID              *int                      `json:"remito_id"`
	CodigoQR              *string                   `json:"codigo_qr,omitempty"`
	NumeroRemito          *string                   `json:"numero_remito,omitempty"`
	FechaRemito           *string                   `json:"fecha_remito,omitempty"`
	Fecha                 string                    `json:"fecha"`
	Estado                string                    `json:"estado"` // pendiente, validado_ok, validado_con_diferencia, entregado
	TotalRemitoPrendas    int                       `json:"total_remito_prendas"`
	TotalProcesadoPrendas int                       `json:"total_procesado_prendas"`
	TotalProcesadoKilos   float64                   `json:"total_procesado_kilos"`
	DiferenciaPrendas     int                       `json:"diferencia_prendas"`
	MuestraProcesado      []MuestraItemConciliacion `json:"muestra_procesado"`
	ValidadoPorID         *int                      `json:"validado_por_id"`
	ValidadoPorUsername   *string                   `json:"validado_por_username,omitempty"`
	ValidadoEn            *time.Time                `json:"validado_en"`
	EntregadoPorID        *int                      `json:"entregado_por_id"`
	EntregadoPorUsername  *string                   `json:"entregado_por_username,omitempty"`
	EntregadoEn           *time.Time                `json:"entregado_en"`
	ObservacionEntrega    *string                   `json:"observacion_entrega"`
}

type ValidarConciliacionRequest struct {
	HotelID  int    `json:"hotel_id"`
	Fecha    string `json:"fecha"` // YYYY-MM-DD
	RemitoID *int   `json:"remito_id,omitempty"`
}

// ItemAuditoriaRemito representa un item comparado en la auditoría directa de un remito.
type ItemAuditoriaRemito struct {
	ItemID            int    `json:"item_id"`
	ItemNombre        string `json:"item_nombre"`
	Sector            string `json:"sector"`
	CantidadDeclarada int    `json:"cantidad_declarada"`
	CantidadLimpia    int    `json:"cantidad_limpia"`
	CantidadRelavado  int    `json:"cantidad_relavado"`
	CantidadRota      int    `json:"cantidad_rota"`
	TotalContado      int    `json:"total_contado"`
	Diferencia        int    `json:"diferencia"`
	Estado            string `json:"estado"` // OK, FALTANTE, SOBRANTE, PENDIENTE_LAVADERO
}

// AuditoriaRemitoResponse es la estructura devuelta por GET /api/remitos/{id}/auditar.
type AuditoriaRemitoResponse struct {
	RemitoID          int                   `json:"remito_id"`
	HotelID           int                   `json:"hotel_id"`
	HotelNombre       string                `json:"hotel_nombre"`
	NumeroRemito      string                `json:"numero_remito"`
	FechaRemito       string                `json:"fecha_remito"`
	FechaConteo       string                `json:"fecha_conteo"`
	Observaciones     string                `json:"observaciones,omitempty"`
	Items             []ItemAuditoriaRemito `json:"items"`
	TotalDeclaradas   int                   `json:"total_declaradas"`
	TotalLimpias      int                   `json:"total_limpias"`
	TotalRelavado     int                   `json:"total_relavado"`
	TotalRotas        int                   `json:"total_rotas"`
	TotalContado      int                   `json:"total_contado"`
	DiferenciaTotal   int                   `json:"diferencia_total"`
	EstadoConciliacion string               `json:"estado_conciliacion"` // OK, DIFERENCIA, PENDIENTE
}

// ItemConteoAuditoria es la entrada de conteo para guardar en un remito auditado.
type ItemConteoAuditoria struct {
	ItemID           int `json:"item_id"`
	CantidadLimpia   int `json:"cantidad_limpia"`
	CantidadRelavado int `json:"cantidad_relavado"`
	CantidadRota     int `json:"cantidad_rota"`
}

// GuardarAuditoriaRemitoRequest es el payload para POST /api/remitos/{id}/auditar.
type GuardarAuditoriaRemitoRequest struct {
	FechaConteo string                `json:"fecha_conteo"` // YYYY-MM-DD
	Conteo      []ItemConteoAuditoria `json:"conteo"`
}

type EntregarDespachoRequest struct {
	ObservacionEntrega string `json:"observacion_entrega"`
}

type NotificacionOperativa struct {
	ID           int                       `json:"id"`
	RolDestino   string                    `json:"rol_destino"`
	HotelID      int                       `json:"hotel_id"`
	HotelNombre  string                    `json:"hotel_nombre"`
	DespachoID   *int                      `json:"despacho_id,omitempty"`
	Tipo         string                    `json:"tipo"`      // ALERTA_DIFERENCIA_REMITO, CARGA_LISTA_REPARTO, PEDIDO_ENTREGADO
	Severidad    string                    `json:"severidad"` // info, warning, success
	Titulo       string                    `json:"titulo"`
	Mensaje      string                    `json:"mensaje"`
	MuestraDatos []MuestraItemConciliacion `json:"muestra_datos"`
	Leida        bool                      `json:"leida"`
	LeidaEn      *time.Time                `json:"leida_en"`
	CreatedAt    time.Time                 `json:"created_at"`
}

// ── Modelos para Remitos con Análisis de IA (Fase 1) ─────────────────

type RemitoBorrador struct {
	ID                   int                  `json:"id"`
	LoteID               *string              `json:"lote_id,omitempty"`
	HotelID              *int                 `json:"hotel_id,omitempty"`
	HotelNombreDetectado *string              `json:"hotel_nombre_detectado,omitempty"`
	Hotel                *Hotel               `json:"hotel,omitempty"`
	Fecha                *string              `json:"fecha,omitempty"` // YYYY-MM-DD
	NumeroRemito         *string              `json:"numero_remito,omitempty"`
	Observaciones        *string              `json:"observaciones,omitempty"`
	Estado               string               `json:"estado"` // procesando, pendiente_revision, confirmado, descartado, error
	ConfianzaPromedio    float64              `json:"confianza_promedio"`
	ImagenPath           *string              `json:"imagen_path,omitempty"`
	ImagenMime           *string              `json:"imagen_mime,omitempty"`
	GeminiRawJSON        *string              `json:"gemini_raw_json,omitempty"`
	ErrorMensaje         *string              `json:"error_mensaje,omitempty"`
	EnvioID              *int                 `json:"envio_id,omitempty"`
	CreadoPorID          *int                 `json:"creado_por_id,omitempty"`
	CreadoEn             time.Time            `json:"creado_en"`
	ActualizadoEn        time.Time            `json:"actualizado_en"`
	Items                []RemitoBorradorItem `json:"items"`
}

type RemitoBorradorItem struct {
	ID                  int     `json:"id"`
	BorradorID          int     `json:"borrador_id"`
	ItemID              *int    `json:"item_id,omitempty"`
	ItemNombreDetectado string  `json:"item_nombre_detectado"`
	Item                *Item   `json:"item,omitempty"`
	Cantidad            int     `json:"cantidad"`
	CantidadRelavado    int     `json:"cantidad_relavado"`
	CantidadRota        int     `json:"cantidad_rota"`
	Confianza           float64 `json:"confianza"` // 0.0 - 1.0
	Dudoso              bool    `json:"dudoso"`
	Nota                *string `json:"nota,omitempty"`
}

// ExtractedRemitoIA representa la salida directa de Gemini Structured Outputs
type ExtractedRemitoIA struct {
	HotelDetectado   string                  `json:"hotel_detectado"`
	HotelID          int                     `json:"hotel_id"`
	Fecha            string                  `json:"fecha"`
	NumeroRemito     string                  `json:"numero_remito"`
	Observaciones    string                  `json:"observaciones"`
	ConfianzaGeneral float64                 `json:"confianza_general"`
	Items            []ExtractedRemitoItemIA `json:"items"`
}

type ExtractedRemitoItemIA struct {
	ItemNombreDetectado string  `json:"item_nombre_detectado"`
	ItemID              int     `json:"item_id"`
	Cantidad            int     `json:"cantidad"`
	CantidadRelavado    int     `json:"cantidad_relavado"`
	CantidadRota        int     `json:"cantidad_rota"`
	Confianza           float64 `json:"confianza"`
	Dudoso              bool    `json:"dudoso"`
	Nota                string  `json:"nota"`
}

type UpdateRemitoBorradorRequest struct {
	HotelID       *int                          `json:"hotel_id"`
	Fecha         *string                       `json:"fecha"`
	NumeroRemito  *string                       `json:"numero_remito"`
	Observaciones *string                       `json:"observaciones"`
	Items         []UpdateRemitoBorradorItemDTO `json:"items"`
}

type UpdateRemitoBorradorItemDTO struct {
	ID                  *int    `json:"id,omitempty"`
	ItemID              *int    `json:"item_id"`
	ItemNombreDetectado string  `json:"item_nombre_detectado"`
	Cantidad            int     `json:"cantidad"`
	CantidadRelavado    int     `json:"cantidad_relavado"`
	CantidadRota        int     `json:"cantidad_rota"`
	Confianza           float64 `json:"confianza"`
	Dudoso              bool    `json:"dudoso"`
	Nota                *string `json:"nota,omitempty"`
}

// Modelos para procesamiento de lotes masivos (Fase 2)
type LoteProcesamientoResponse struct {
	LoteID     string           `json:"lote_id"`
	Total      int              `json:"total"`
	Procesados int              `json:"procesados"`
	Pendientes int              `json:"pendientes"`
	ConError   int              `json:"con_error"`
	Completado bool             `json:"completado"`
	Borradores []RemitoBorrador `json:"borradores"`
}

type ConfirmarLoteOKResponse struct {
	LoteID      string `json:"lote_id"`
	Confirmados int    `json:"confirmados"`
	Omitidos    int    `json:"omitidos"` // Aquellos que requieren revisión manual
	Mensaje     string `json:"mensaje"`
}

// WhatsAppMensajeLog registra cada notificación y mensaje entrante/saliente de WhatsApp.
type WhatsAppMensajeLog struct {
	ID           int       `json:"id"`
	Direccion    string    `json:"direccion"` // saliente, entrante
	Telefono     string    `json:"telefono"`
	HotelID      *int      `json:"hotel_id,omitempty"`
	HotelNombre  *string   `json:"hotel_nombre,omitempty"`
	UsuarioID    *int      `json:"usuario_id,omitempty"`
	TipoEvento   string    `json:"tipo_evento"`
	Mensaje      string    `json:"mensaje"`
	Estado       string    `json:"estado"` // pendiente, enviado, fallido, recibido
	ErrorDetalle *string   `json:"error_detalle,omitempty"`
	CreatedAt    time.Time `json:"created_at"`
}




