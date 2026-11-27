package handlers

import (
	"fmt"
	"net/http"
	"strconv"
)

// Alerta representa una señal automática detectada sobre los datos del negocio.
type Alerta struct {
	ID        string `json:"id"`
	Nivel     string `json:"nivel"` // info, warning, danger
	Categoria string `json:"categoria"`
	Titulo    string `json:"titulo"`
	Detalle   string `json:"detalle"`
	Accion    string `json:"accion,omitempty"`
}

// AlertaInput agrupa las métricas agregadas para evaluar umbrales de alertas de negocio.
type AlertaInput struct {
	Total               int
	Facturable          int
	Relavado            int
	Rotas               int
	Facturacion         float64
	SinPrecio           int
	Concentracion       float64
	Inactivos           []string
	UmbralRelavadoPct   float64
	UmbralRoturaPct     float64
	UmbralConcentracion float64
}

// evaluarAlertas ejecuta las reglas deterministas de umbrales de relavado, roturas,
// tarifario, facturación, concentración de demanda y hoteles inactivos.
func evaluarAlertas(in AlertaInput) []Alerta {
	alertas := []Alerta{}

	umbralRel := in.UmbralRelavadoPct
	if umbralRel <= 0 {
		umbralRel = 5.0
	}
	umbralRot := in.UmbralRoturaPct
	if umbralRot <= 0 {
		umbralRot = 2.0
	}
	umbralConc := in.UmbralConcentracion
	if umbralConc <= 0 {
		umbralConc = 50.0
	}

	if in.Total > 0 {
		ratioRelavadoPct := (float64(in.Relavado) / float64(in.Total)) * 100.0
		if ratioRelavadoPct > umbralRel {
			alertas = append(alertas, Alerta{
				ID:        "relavado-alto",
				Nivel:     "warning",
				Categoria: "Control de calidad",
				Titulo:    "Tasa de relavado elevada",
				Detalle:   fmt.Sprintf("El reproceso alcanza el %.1f%% del volumen, por encima del umbral óptimo del %.1f%%.", ratioRelavadoPct, umbralRel),
				Accion:    "Auditar el proceso de lavado y dosificación química.",
			})
		}

		ratioRoturasPct := (float64(in.Rotas) / float64(in.Total)) * 100.0
		if ratioRoturasPct > umbralRot {
			alertas = append(alertas, Alerta{
				ID:        "roturas-altas",
				Nivel:     "danger",
				Categoria: "Control de calidad",
				Titulo:    "Tasa de roturas elevada",
				Detalle:   fmt.Sprintf("Las prendas rotas o dadas de baja representan el %.1f%% del volumen (umbral máximo %.1f%%).", ratioRoturasPct, umbralRot),
				Accion:    "Revisar dosificación química y estado de centrífugas.",
			})
		}
	}

	// Tarifario incompleto
	if in.SinPrecio > 0 {
		alertas = append(alertas, Alerta{
			ID:        "sin-precio",
			Nivel:     "warning",
			Categoria: "Tarifario",
			Titulo:    "Prendas facturables sin precio",
			Detalle:   fmt.Sprintf("Hay %d prenda(s) activa(s) facturable(s) sin precio asignado, lo que subestima la facturación.", in.SinPrecio),
			Accion:    "Completar precios en Catálogos.",
		})
	}

	// Facturación nula con volumen
	if in.Total > 0 && in.Facturacion <= 0 {
		alertas = append(alertas, Alerta{
			ID:        "facturacion-cero",
			Nivel:     "danger",
			Categoria: "Facturación",
			Titulo:    "Facturación estimada en cero",
			Detalle:   "Hay volumen registrado pero no se pudo estimar facturación. Revisar precios y/o prendas facturables.",
			Accion:    "Verificar catálogo de precios.",
		})
	}

	// Concentración de demanda
	if in.Concentracion >= umbralConc {
		alertas = append(alertas, Alerta{
			ID:        "dependencia-fuerte",
			Nivel:     "info",
			Categoria: "Concentración de demanda",
			Titulo:    "Dependencia elevada del principal cliente",
			Detalle:   fmt.Sprintf("El hotel líder concentra el %.1f%% del volumen (umbral %.0f%%). Un riesgo si reduce pedidos.", in.Concentracion, umbralConc),
			Accion:    "Diversificar la cartera de clientes.",
		})
	}

	// Hoteles inactivos (acotado para no saturar el panel).
	inactivos := in.Inactivos
	limiteInactivos := 5
	if len(inactivos) > limiteInactivos {
		inactivos = inactivos[:limiteInactivos]
	}
	for i, nombre := range inactivos {
		alertas = append(alertas, Alerta{
			ID:        "hotel-inactivo-" + strconv.Itoa(i),
			Nivel:     "info",
			Categoria: "Actividad",
			Titulo:    "Hotel sin movimiento en el período",
			Detalle:   nombre + " no registró prendas en el período analizado.",
			Accion:    "Contactar al cliente o revisar la carga de datos.",
		})
	}

	return alertas
}

// alertas evalúa heurísticas de negocio sobre la capa semántica SSOT y umbrales configurados.
func (a *App) alertas(w http.ResponseWriter, r *http.Request) {
	fechaDesde, fechaHasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// Umbrales configurables desde bi_config_metas
	umbralRel, umbralRot, umbralConc := 5.0, 2.0, 50.0
	_ = a.db.QueryRow(r.Context(), `
		SELECT umbral_relavado_pct::float8, umbral_rotura_pct::float8, umbral_concentracion_pct::float8
		FROM bi_config_metas WHERE id = 1
	`).Scan(&umbralRel, &umbralRot, &umbralConc)

	// 1) Resumen del período desde vw_bi_produccion_diaria (SSOT)
	var total, facturable, relavado, rotas int
	var facturacion float64
	err = a.db.QueryRow(r.Context(), `
		SELECT
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int,
			COALESCE(SUM(facturacion_bruta), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE ($1::date IS NULL OR fecha >= $1)
			AND ($2::date IS NULL OR fecha <= $2)`,
		fechaDesde, fechaHasta).Scan(&total, &facturable, &relavado, &rotas, &facturacion)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudieron evaluar las alertas.")
		return
	}

	// 2) Prendas ACTIVAS facturables sin precio
	var sinPrecio int
	err = a.db.QueryRow(r.Context(), `
		SELECT COUNT(*) FROM items
		WHERE activo = true AND se_factura = true AND (precio_unitario IS NULL OR precio_unitario <= 0)`).Scan(&sinPrecio)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudieron evaluar las alertas.")
		return
	}

	// 3) Hoteles activos sin movimientos en el período.
	rows, err := a.db.Query(r.Context(), `
		SELECT h.nombre
		FROM hoteles h
		WHERE h.activo = true AND NOT EXISTS (
			SELECT 1 FROM registros r
			WHERE r.hotel_id = h.id
				AND ($1::date IS NULL OR r.fecha >= $1)
				AND ($2::date IS NULL OR r.fecha <= $2)
		)
		ORDER BY h.nombre ASC`, fechaDesde, fechaHasta)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudieron evaluar las alertas.")
		return
	}
	inactivos := []string{}
	for rows.Next() {
		var nombre string
		if err := rows.Scan(&nombre); err != nil {
			rows.Close()
			writeError(w, http.StatusInternalServerError, "No se pudieron evaluar las alertas.")
			return
		}
		inactivos = append(inactivos, nombre)
	}
	rows.Close()

	// 4) Concentración de demanda (cuota del líder por volumen facturable).
	concentracion := 0.0
	if facturable > 0 {
		ranking, err := a.rankingData(r.Context(), fechaDesde, fechaHasta, nil, 1, false)
		if err == nil && len(ranking) > 0 {
			concentracion = float64(ranking[0].CantidadTotal) / float64(facturable) * 100
		}
	}

	alertas := evaluarAlertas(AlertaInput{
		Total:               total,
		Facturable:          facturable,
		Relavado:            relavado,
		Rotas:               rotas,
		Facturacion:         facturacion,
		SinPrecio:           sinPrecio,
		Concentracion:       concentracion,
		Inactivos:           inactivos,
		UmbralRelavadoPct:   umbralRel,
		UmbralRoturaPct:     umbralRot,
		UmbralConcentracion: umbralConc,
	})

	writeJSON(w, http.StatusOK, alertas)
}
