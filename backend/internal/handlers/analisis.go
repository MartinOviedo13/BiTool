package handlers

import (
	"bytes"
	"context"
	"encoding/csv"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"lavadero-bi/backend/internal/models"
)

// resumenGeneral devuelve los KPIs consolidados reales desde la vista semántica SSOT,
// opcionalmente filtrados por hotel y/o item.
func (a *App) resumenGeneral(w http.ResponseWriter, r *http.Request) {
	fechaDesde, fechaHasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hotelID, err := optionalIntQuery(r, "hotel_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	itemID, err := optionalIntQuery(r, "item_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var resumen models.ResumenGeneral
	resumen.FechaDesde = fechaDesde
	resumen.FechaHasta = fechaHasta

	err = a.db.QueryRow(r.Context(), `
		SELECT
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(costo_total), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE ($1::date IS NULL OR fecha >= $1)
			AND ($2::date IS NULL OR fecha <= $2)
			AND ($3::int IS NULL OR hotel_id = $3)
			AND ($4::int IS NULL OR item_id = $4)
	`, fechaDesde, fechaHasta, hotelID, itemID).Scan(
		&resumen.CantidadTotal,
		&resumen.CantidadFacturable,
		&resumen.CantidadRelavado,
		&resumen.CantidadRotas,
		&resumen.KilosEstimados,
		&resumen.FacturacionEstimada,
		&resumen.CostoTotal,
		&resumen.MargenNeto,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo calcular el resumen.")
		return
	}
	if resumen.FacturacionEstimada > 0 {
		resumen.MargenPct = math.Round((resumen.MargenNeto/resumen.FacturacionEstimada)*1000) / 10
	}

	writeJSON(w, http.StatusOK, resumen)
}

// rankingHoteles devuelve el ranking de hoteles por volumen (o facturacion si
// `orden=facturacion`), con filtros opcionales de fecha e item.
func (a *App) rankingHoteles(w http.ResponseWriter, r *http.Request) {
	fechaDesde, fechaHasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	limit := 10
	if rawLimit := r.URL.Query().Get("limit"); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 1 || parsed > 50 {
			writeError(w, http.StatusBadRequest, "limit debe ser un numero entre 1 y 50.")
			return
		}
		limit = parsed
	}

	orden := r.URL.Query().Get("orden")
	if orden == "" {
		orden = "cantidad"
	}

	selectFacturacion := orden == "facturacion"

	itemID, err := optionalIntQuery(r, "item_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	ranking, err := a.rankingData(r.Context(), fechaDesde, fechaHasta, itemID, limit, selectFacturacion)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo calcular el ranking.")
		return
	}

	writeJSON(w, http.StatusOK, ranking)
}

// rankingData calcula el ranking de hoteles desde la vista semántica SSOT.
func (a *App) rankingData(ctx context.Context, fechaDesde, fechaHasta *time.Time, itemID *int, limit int, selectFacturacion bool) ([]models.RankingHotel, error) {
	orderClause := "cantidad_total DESC"
	if selectFacturacion {
		orderClause = "facturacion DESC"
	}

	query := `
		SELECT hotel_id,
		       hotel_nombre,
		       COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int AS cantidad_total,
		       COALESCE(SUM(facturacion_bruta), 0)::float8 AS facturacion
		FROM vw_bi_produccion_diaria
		WHERE ($1::date IS NULL OR fecha >= $1)
			AND ($2::date IS NULL OR fecha <= $2)
			AND ($3::int IS NULL OR item_id = $3)
		GROUP BY hotel_id, hotel_nombre
		ORDER BY ` + orderClause + `
		LIMIT $4`

	rows, err := a.db.Query(ctx, query, fechaDesde, fechaHasta, itemID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	ranking := []models.RankingHotel{}
	for rows.Next() {
		var item models.RankingHotel
		if err := rows.Scan(&item.HotelID, &item.Hotel, &item.CantidadTotal, &item.Facturacion); err != nil {
			return nil, err
		}
		ranking = append(ranking, item)
	}
	return ranking, rows.Err()
}

// compararPeriodo compara las metricas reales del rango actual contra el periodo anterior.
func (a *App) compararPeriodo(w http.ResponseWriter, r *http.Request) {
	desde, hasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hotelID, _ := optionalIntQuery(r, "hotel_id")
	itemID, _ := optionalIntQuery(r, "item_id")

	now := time.Now()
	if desde == nil {
		d := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)
		desde = &d
	}
	if hasta == nil {
		h := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)
		hasta = &h
	}

	days := int(hasta.Sub(*desde).Hours()/24) + 1
	anteriorDesde := desde.AddDate(0, 0, -days)
	anteriorHasta := desde.AddDate(0, 0, -1)

	res := &models.ComparacionPeriodo{
		ActualAt:      desde,
		ActualHasta:   hasta,
		AnteriorDesde: &anteriorDesde,
		AnteriorHasta: &anteriorHasta,
	}

	query := `
		SELECT
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
			AND ($4::int IS NULL OR item_id = $4)
	`

	if err := a.db.QueryRow(r.Context(), query, *desde, *hasta, hotelID, itemID).Scan(
		&res.CantidadTotalActual,
		&res.CantidadFacturableActual,
		&res.CantidadRelavadoActual,
		&res.CantidadRotasActual,
		&res.FacturacionActual,
		&res.MargenActual,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo calcular el periodo actual.")
		return
	}
	if err := a.db.QueryRow(r.Context(), query, anteriorDesde, anteriorHasta, hotelID, itemID).Scan(
		&res.CantidadTotalAnterior,
		&res.CantidadFacturableAnterior,
		&res.CantidadRelavadoAnterior,
		&res.CantidadRotasAnterior,
		&res.FacturacionAnterior,
		&res.MargenAnterior,
	); err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo calcular el periodo anterior.")
		return
	}

	writeJSON(w, http.StatusOK, res)
}

// tendencia devuelve la serie temporal agregada por dia, semana o mes desde la capa semántica.
func (a *App) tendencia(w http.ResponseWriter, r *http.Request) {
	fechaDesde, fechaHasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hotelID, err := optionalIntQuery(r, "hotel_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	itemID, err := optionalIntQuery(r, "item_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	periodo := r.URL.Query().Get("periodo")
	grupo := "daily"
	switch periodo {
	case "diario", "daily", "", "dia":
		grupo = "daily"
	case "semanal", "weekly", "semana":
		grupo = "weekly"
	case "mensual", "monthly", "mes":
		grupo = "monthly"
	default:
		writeError(w, http.StatusBadRequest, "periodo debe ser diario, semanal o mensual.")
		return
	}

	bucket := "to_char(fecha, 'YYYY-MM-DD')"
	switch grupo {
	case "weekly":
		bucket = "semana"
	case "monthly":
		bucket = "mes"
	}

	query := `
		SELECT ` + bucket + `,
		       COALESCE(SUM(cantidad_total), 0)::int,
		       COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
		       COALESCE(SUM(facturacion_bruta), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE ($1::date IS NULL OR fecha >= $1)
			AND ($2::date IS NULL OR fecha <= $2)
			AND ($3::int IS NULL OR hotel_id = $3)
			AND ($4::int IS NULL OR item_id = $4)
		GROUP BY ` + bucket + `
		ORDER BY ` + bucket + ` ASC
	`

	rows, err := a.db.Query(r.Context(), query, fechaDesde, fechaHasta, hotelID, itemID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo calcular la tendencia.")
		return
	}
	defer rows.Close()

	tendencia := []models.TendenciaRegistro{}
	for rows.Next() {
		var t models.TendenciaRegistro
		if err := rows.Scan(&t.Fecha, &t.CantidadTotal, &t.CantidadFacturable, &t.Facturacion); err != nil {
			writeError(w, http.StatusInternalServerError, "No se pudo leer la tendencia.")
			return
		}
		tendencia = append(tendencia, t)
	}

	writeJSON(w, http.StatusOK, tendencia)
}

// exportarCSV genera un reporte descargable en formato CSV con el ranking de hoteles.
func (a *App) exportarCSV(w http.ResponseWriter, r *http.Request) {
	fechaDesde, fechaHasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	itemID, _ := optionalIntQuery(r, "item_id")

	orden := r.URL.Query().Get("orden")
	if orden == "" {
		orden = "cantidad"
	}
	selectFacturacion := orden == "facturacion"

	limit, err := strconv.Atoi(r.URL.Query().Get("limit"))
	if err != nil || limit <= 0 {
		limit = 50
	}
	if limit > 200 {
		limit = 200
	}

	ranking, err := a.rankingData(r.Context(), fechaDesde, fechaHasta, itemID, limit, selectFacturacion)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo generar el reporte.")
		return
	}

	var buf bytes.Buffer
	buf.WriteString("\xEF\xBB\xBF") // BOM UTF-8 para que Excel respete acentos
	csvW := csv.NewWriter(&buf)

	desdeStr, hastaStr := "-", "-"
	if fechaDesde != nil {
		desdeStr = fechaDesde.Format("2006-01-02")
	}
	if fechaHasta != nil {
		hastaStr = fechaHasta.Format("2006-01-02")
	}
	_ = csvW.Write([]string{"REPORTE LAVADERO BI - TRITÓN LAVADERO INDUSTRIAL SRL"})
	_ = csvW.Write([]string{"Periodo", desdeStr, "al", hastaStr})
	_ = csvW.Write([]string{})

	_ = csvW.Write([]string{"RANKING DE HOTELES", "", "", ""})
	_ = csvW.Write([]string{"#", "Hotel", "Prendas", "Facturacion Estimada"})
	for i, row := range ranking {
		precio := fmt.Sprintf("%.2f", row.Facturacion)
		_ = csvW.Write([]string{strconv.Itoa(i + 1), row.Hotel, strconv.Itoa(row.CantidadTotal), precio})
	}

	csvW.Flush()
	if err := csvW.Error(); err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudo generar el reporte.")
		return
	}

	filename := fmt.Sprintf("reporte_%s.csv", time.Now().Format("20060102_150405"))
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", "attachment; filename=\""+filename+"\"")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(buf.Bytes())
}

// obtenerMetricasResumen calcula KPIs ejecutivos reales (cero constantes inventadas).
func (a *App) obtenerMetricasResumen(w http.ResponseWriter, r *http.Request) {
	desde, hasta, err := requiredDateRangeParams(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	hotelID, err := optionalIntQuery(r, "hotel_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	now := time.Now()
	if desde == nil {
		d := time.Date(now.Year(), now.Month(), 1, 0, 0, 0, 0, time.Local)
		desde = &d
	}
	if hasta == nil {
		h := time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, time.Local)
		hasta = &h
	}

	days := int(hasta.Sub(*desde).Hours()/24) + 1
	anteriorDesde := desde.AddDate(0, 0, -days)
	anteriorHasta := desde.AddDate(0, 0, -1)

	resp := models.MetricasResumenResponse{
		FechaDesde:      desde,
		FechaHasta:      hasta,
		PrendasEstrella: []models.PrendaEstrella{},
	}

	// 1. Métricas del período actual desde SSOT
	var facturacionActual float64
	var prendasActual int
	err = a.db.QueryRow(r.Context(), `
		SELECT
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(cantidad_total), 0)::int
		FROM vw_bi_produccion_diaria
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
	`, desde, hasta, hotelID).Scan(&facturacionActual, &prendasActual)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Error calculando métricas actuales.")
		return
	}
	resp.FacturacionTotal = facturacionActual
	resp.PrendasTotales = prendasActual

	// 2. Período anterior
	var facturacionAnterior float64
	var prendasAnterior int
	_ = a.db.QueryRow(r.Context(), `
		SELECT
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(cantidad_total), 0)::int
		FROM vw_bi_produccion_diaria
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
	`, anteriorDesde, anteriorHasta, hotelID).Scan(&facturacionAnterior, &prendasAnterior)

	if facturacionAnterior > 0 {
		delta := ((facturacionActual - facturacionAnterior) / facturacionAnterior) * 100
		resp.DeltaFacturacion = &delta
	}
	if prendasAnterior > 0 {
		delta := (float64(prendasActual-prendasAnterior) / float64(prendasAnterior)) * 100
		resp.DeltaPrendasTotales = &delta
	}

	// 3. Remitos totales en el período y Remitos activos reales en planta (sin fallback hardcodeado)
	var totalRemitos int
	_ = a.db.QueryRow(r.Context(), `
		SELECT COUNT(*)
		FROM envios
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
	`, desde, hasta, hotelID).Scan(&totalRemitos)

	if totalRemitos == 0 && prendasActual > 0 {
		_ = a.db.QueryRow(r.Context(), `
			SELECT COUNT(DISTINCT (fecha, hotel_id))
			FROM registros
			WHERE fecha >= $1 AND fecha <= $2
				AND ($3::int IS NULL OR hotel_id = $3)
		`, desde, hasta, hotelID).Scan(&totalRemitos)
	}
	resp.TotalRemitos = totalRemitos

	var remitosActivos int
	_ = a.db.QueryRow(r.Context(), `
		SELECT COUNT(*)
		FROM vw_bi_logistica_sla
		WHERE estado_conciliacion <> 'entregado'
			AND estado_envio <> 'entregado'
			AND ($1::int IS NULL OR hotel_id = $1)
	`, hotelID).Scan(&remitosActivos)
	resp.RemitosActivos = remitosActivos

	// 4. Ticket Promedio real
	if totalRemitos > 0 {
		resp.TicketPromedio = facturacionActual / float64(totalRemitos)
	}

	var totalRemitosAnt int
	_ = a.db.QueryRow(r.Context(), `
		SELECT COUNT(*)
		FROM envios
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
	`, anteriorDesde, anteriorHasta, hotelID).Scan(&totalRemitosAnt)
	if totalRemitosAnt == 0 && prendasAnterior > 0 {
		_ = a.db.QueryRow(r.Context(), `
			SELECT COUNT(DISTINCT (fecha, hotel_id))
			FROM registros
			WHERE fecha >= $1 AND fecha <= $2
				AND ($3::int IS NULL OR hotel_id = $3)
		`, anteriorDesde, anteriorHasta, hotelID).Scan(&totalRemitosAnt)
	}

	if totalRemitosAnt > 0 && facturacionAnterior > 0 {
		ticketAnt := facturacionAnterior / float64(totalRemitosAnt)
		if ticketAnt > 0 {
			deltaTicket := ((resp.TicketPromedio - ticketAnt) / ticketAnt) * 100
			resp.DeltaTicketPromedio = &deltaTicket
		}
	}

	// 5. Tiempo medio de ciclo REAL desde vw_bi_logistica_sla (0 si aún no hay ciclos cerrados)
	var avgHoras float64
	_ = a.db.QueryRow(r.Context(), `
		SELECT COALESCE(AVG(horas_ciclo_total), 0)::float8
		FROM vw_bi_logistica_sla
		WHERE horas_ciclo_total IS NOT NULL
			AND fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
	`, desde, hasta, hotelID).Scan(&avgHoras)
	resp.TiempoMedioHoras = math.Round(avgHoras*10) / 10

	// 6. Top 5 Prendas Estrella
	rows, err := a.db.Query(r.Context(), `
		SELECT
			item_id,
			item_nombre,
			COALESCE(SUM(cantidad_total), 0)::int AS cantidad,
			COALESCE(SUM(facturacion_bruta), 0)::float8 AS facturacion
		FROM vw_bi_produccion_diaria
		WHERE fecha >= $1 AND fecha <= $2
			AND ($3::int IS NULL OR hotel_id = $3)
		GROUP BY item_id, item_nombre
		ORDER BY facturacion DESC, cantidad DESC
		LIMIT 5
	`, desde, hasta, hotelID)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var pe models.PrendaEstrella
			if err := rows.Scan(&pe.ItemID, &pe.Nombre, &pe.Cantidad, &pe.Facturacion); err == nil {
				if prendasActual > 0 {
					pe.Porcentaje = (float64(pe.Cantidad) / float64(prendasActual)) * 100
				}
				resp.PrendasEstrella = append(resp.PrendasEstrella, pe)
			}
		}
	}

	writeJSON(w, http.StatusOK, resp)
}
