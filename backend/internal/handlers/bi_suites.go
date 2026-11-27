package handlers

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"lavadero-bi/backend/internal/models"
)

// ── GET /api/bi/rentabilidad ────────────────────────────────────────────
func (a *App) biRentabilidad(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	filters := parseBIFiltersFromQuery(r)
	desde, hasta, _, _, _, err := a.resolveBIDateWindow(ctx, q.Get("fecha_desde"), q.Get("fecha_hasta"), "none")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	cfg := a.loadBIConfig(ctx)
	whereSQL, args := buildBIWhereClause(&desde, &hasta, filters)

	resp := models.BIRentabilidadResponse{
		FechaDesde:    desde.Format("2006-01-02"),
		FechaHasta:    hasta.Format("2006-01-02"),
		Hoteles:       []models.BIRentabilidadHotel{},
		Items:         []models.BIItemSummaryRow{},
		Sectores:      []models.BISectorSummary{},
		MetaMargenPct: cfg.MetaMargenPct,
	}

	// 1. Por Hotel (Unit Economics + Cuadrante BCG)
	rows, err := a.db.Query(ctx, `
		SELECT
			hotel_id, hotel_nombre, hotel_zona, hotel_segmento,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(costo_quimico), 0)::float8,
			COALESCE(SUM(costo_energia), 0)::float8,
			COALESCE(SUM(costo_mano_obra), 0)::float8,
			COALESCE(SUM(costo_relavado_extra), 0)::float8,
			COALESCE(SUM(costo_total), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL+`
		GROUP BY hotel_id, hotel_nombre, hotel_zona, hotel_segmento
		ORDER BY SUM(facturacion_bruta) DESC, SUM(cantidad_total) DESC
	`, args...)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Error calculando rentabilidad por hotel.")
		return
	}
	defer rows.Close()

	var totalPrendas int
	for rows.Next() {
		var h models.BIRentabilidadHotel
		if err := rows.Scan(
			&h.HotelID, &h.Hotel, &h.Zona, &h.Segmento,
			&h.PrendasTotales, &h.PrendasRelavado, &h.KilosEstimados,
			&h.Facturacion, &h.CostoQuimico, &h.CostoEnergia, &h.CostoManoObra,
			&h.CostoRelavadoExtra, &h.CostoTotal, &h.MargenNeto,
		); err == nil {
			h.KilosEstimados = round1(h.KilosEstimados)
			h.Facturacion = round2(h.Facturacion)
			h.CostoQuimico = round2(h.CostoQuimico)
			h.CostoEnergia = round2(h.CostoEnergia)
			h.CostoManoObra = round2(h.CostoManoObra)
			h.CostoRelavadoExtra = round2(h.CostoRelavadoExtra)
			h.CostoTotal = round2(h.CostoTotal)
			h.MargenNeto = round2(h.MargenNeto)

			if h.Facturacion > 0 {
				h.MargenPct = round1((h.MargenNeto / h.Facturacion) * 100.0)
			}
			if h.PrendasTotales > 0 {
				h.TasaRelavadoPct = round1((float64(h.PrendasRelavado) / float64(h.PrendasTotales)) * 100.0)
			}

			if h.MargenPct >= cfg.MetaMargenPct && h.TasaRelavadoPct <= cfg.UmbralRelavadoPct {
				h.Cuadrante = "Estrella"
			} else if h.MargenPct >= (cfg.MetaMargenPct - 10) {
				h.Cuadrante = "Vaca Lechera"
			} else if h.TasaRelavadoPct > cfg.UmbralRelavadoPct {
				h.Cuadrante = "En Riesgo"
			} else {
				h.Cuadrante = "A Revisar"
			}

			resp.FacturacionTotal += h.Facturacion
			resp.CostoQuimico += h.CostoQuimico
			resp.CostoEnergia += h.CostoEnergia
			resp.CostoManoObra += h.CostoManoObra
			resp.CostoRelavadoExtra += h.CostoRelavadoExtra
			resp.CostoTotal += h.CostoTotal
			resp.MargenNeto += h.MargenNeto
			totalPrendas += h.PrendasTotales
			resp.Hoteles = append(resp.Hoteles, h)
		}
	}

	resp.FacturacionTotal = round2(resp.FacturacionTotal)
	resp.CostoQuimico = round2(resp.CostoQuimico)
	resp.CostoEnergia = round2(resp.CostoEnergia)
	resp.CostoManoObra = round2(resp.CostoManoObra)
	resp.CostoRelavadoExtra = round2(resp.CostoRelavadoExtra)
	resp.CostoTotal = round2(resp.CostoTotal)
	resp.MargenNeto = round2(resp.MargenNeto)
	if resp.FacturacionTotal > 0 {
		resp.MargenPct = round1((resp.MargenNeto / resp.FacturacionTotal) * 100.0)
	}

	resp.Waterfall = []models.BIWaterfallStep{
		{Label: "Facturación Bruta", Amount: resp.FacturacionTotal, Type: "revenue"},
		{Label: "Químicos", Amount: -resp.CostoQuimico, Type: "cost"},
		{Label: "Energía & Gas", Amount: -resp.CostoEnergia, Type: "cost"},
		{Label: "Mano de Obra", Amount: -resp.CostoManoObra, Type: "cost"},
		{Label: "Margen Neto", Amount: resp.MargenNeto, Type: "margin"},
	}

	// 2. Rentabilidad por Prenda
	if iRows, err := a.db.Query(ctx, `
		SELECT
			item_id, item_nombre, item_sector, item_categoria,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(costo_total), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL+`
		GROUP BY item_id, item_nombre, item_sector, item_categoria
		ORDER BY SUM(margen_neto) DESC, SUM(cantidad_total) DESC
	`, args...); err == nil {
		defer iRows.Close()
		for iRows.Next() {
			var it models.BIItemSummaryRow
			if err := iRows.Scan(&it.ItemID, &it.Nombre, &it.Sector, &it.Categoria, &it.PrendasTotales, &it.PrendasRelavado, &it.KilosEstimados, &it.Facturacion, &it.CostoTotal, &it.MargenNeto); err == nil {
				it.KilosEstimados = round1(it.KilosEstimados)
				it.Facturacion = round2(it.Facturacion)
				it.CostoTotal = round2(it.CostoTotal)
				it.MargenNeto = round2(it.MargenNeto)
				if it.Facturacion > 0 {
					it.MargenPct = round1((it.MargenNeto / it.Facturacion) * 100.0)
				}
				if totalPrendas > 0 {
					it.ParticipacionPct = round1((float64(it.PrendasTotales) / float64(totalPrendas)) * 100.0)
				}
				resp.Items = append(resp.Items, it)
			}
		}
	}

	// 3. Rentabilidad por Sector
	if sRows, err := a.db.Query(ctx, `
		SELECT
			item_sector,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL+`
		GROUP BY item_sector
		ORDER BY SUM(facturacion_bruta) DESC
	`, args...); err == nil {
		defer sRows.Close()
		for sRows.Next() {
			var sr models.BISectorSummary
			if err := sRows.Scan(&sr.Sector, &sr.PrendasTotales, &sr.KilosEstimados, &sr.Facturacion, &sr.MargenNeto); err == nil {
				sr.KilosEstimados = round1(sr.KilosEstimados)
				sr.Facturacion = round2(sr.Facturacion)
				sr.MargenNeto = round2(sr.MargenNeto)
				if sr.Facturacion > 0 {
					sr.MargenPct = round1((sr.MargenNeto / sr.Facturacion) * 100.0)
				}
				if totalPrendas > 0 {
					sr.ParticipacionPct = round1((float64(sr.PrendasTotales) / float64(totalPrendas)) * 100.0)
				}
				resp.Sectores = append(resp.Sectores, sr)
			}
		}
	}

	writeJSON(w, http.StatusOK, resp)
}

// ── GET /api/bi/calidad-sla ─────────────────────────────────────────────
func (a *App) biCalidadSLA(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	filters := parseBIFiltersFromQuery(r)
	desde, hasta, _, _, _, err := a.resolveBIDateWindow(ctx, q.Get("fecha_desde"), q.Get("fecha_hasta"), "none")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	cfg := a.loadBIConfig(ctx)
	whereSQL, args := buildBIWhereClause(&desde, &hasta, filters)

	resp := models.BICalidadSLAResponse{
		FechaDesde:        desde.Format("2006-01-02"),
		FechaHasta:        hasta.Format("2006-01-02"),
		UmbralRelavadoPct: cfg.UmbralRelavadoPct,
		UmbralRoturaPct:   cfg.UmbralRoturaPct,
		SLAObjetivoHoras:  cfg.SLAObjetivoHoras,
		SLA:               a.querySLASummary(ctx, desde, hasta, filters.HotelIDs, cfg.SLAObjetivoHoras),
		TendenciaCalidad:  []models.BITrendPoint{},
		PorHotel:          []models.BICalidadHotelRow{},
		PorItem:           []models.BICalidadItemRow{},
		CiclosRecientes:   []models.BICicloSLARow{},
	}

	_ = a.db.QueryRow(ctx, `
		SELECT
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int,
			COALESCE(SUM(costo_relavado_extra), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL, args...).Scan(&resp.TotalPrendas, &resp.TotalRelavado, &resp.TotalRotas, &resp.CostoRelavadoExtra)
	resp.CostoRelavadoExtra = round2(resp.CostoRelavadoExtra)
	if resp.TotalPrendas > 0 {
		resp.TasaRelavadoPct = round1((float64(resp.TotalRelavado) / float64(resp.TotalPrendas)) * 100.0)
		resp.TasaRoturaPct = round1((float64(resp.TotalRotas) / float64(resp.TotalPrendas)) * 100.0)
	}

	// Tendencia de calidad por día
	if tRows, err := a.db.Query(ctx, `
		SELECT
			to_char(fecha, 'YYYY-MM-DD') AS bucket,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL+`
		GROUP BY bucket
		ORDER BY bucket ASC
	`, args...); err == nil {
		defer tRows.Close()
		for tRows.Next() {
			var p models.BITrendPoint
			if err := tRows.Scan(&p.Bucket, &p.PrendasTotales, &p.PrendasRelavado, &p.PrendasRotas); err == nil {
				p.Label = p.Bucket
				resp.TendenciaCalidad = append(resp.TendenciaCalidad, p)
			}
		}
	}

	// Calidad + Discrepancias por hotel
	if hRows, err := a.db.Query(ctx, `
		WITH prod AS (
			SELECT
				hotel_id, hotel_nombre,
				COALESCE(SUM(cantidad_total), 0)::int AS total,
				COALESCE(SUM(cantidad_relavado), 0)::int AS relavado,
				COALESCE(SUM(cantidad_rota), 0)::int AS rotas,
				COALESCE(SUM(costo_relavado_extra), 0)::float8 AS costo_rel
			FROM vw_bi_produccion_diaria
			WHERE `+whereSQL+`
			GROUP BY hotel_id, hotel_nombre
		),
		rem AS (
			SELECT
				hotel_id,
				COUNT(*)::int AS total_rem,
				COUNT(*) FILTER (WHERE estado_conciliacion = 'validado_con_diferencia' OR diferencia_prendas <> 0)::int AS rem_dif,
				COALESCE(SUM(diferencia_prendas), 0)::int AS dif_acum
			FROM vw_bi_logistica_sla
			WHERE fecha >= $1::date AND fecha <= $2::date
			GROUP BY hotel_id
		)
		SELECT
			p.hotel_id, p.hotel_nombre, p.total, p.relavado, p.rotas, p.costo_rel,
			COALESCE(r.total_rem, 0)::int, COALESCE(r.rem_dif, 0)::int, COALESCE(r.dif_acum, 0)::int
		FROM prod p
		LEFT JOIN rem r ON r.hotel_id = p.hotel_id
		ORDER BY p.relavado DESC, p.rotas DESC, p.total DESC
	`, args...); err == nil {
		defer hRows.Close()
		for hRows.Next() {
			var hr models.BICalidadHotelRow
			if err := hRows.Scan(&hr.HotelID, &hr.Hotel, &hr.PrendasTotales, &hr.PrendasRelavado, &hr.PrendasRotas, &hr.CostoRelavadoExtra, &hr.TotalRemitos, &hr.RemitosConDiferencia, &hr.DiferenciaAcumulada); err == nil {
				hr.CostoRelavadoExtra = round2(hr.CostoRelavadoExtra)
				if hr.PrendasTotales > 0 {
					hr.TasaRelavadoPct = round1((float64(hr.PrendasRelavado) / float64(hr.PrendasTotales)) * 100.0)
					hr.TasaRoturaPct = round1((float64(hr.PrendasRotas) / float64(hr.PrendasTotales)) * 100.0)
				}
				resp.PorHotel = append(resp.PorHotel, hr)
			}
		}
	}

	// Calidad por prenda
	if iRows, err := a.db.Query(ctx, `
		SELECT
			item_id, item_nombre, item_sector,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int
		FROM vw_bi_produccion_diaria
		WHERE `+whereSQL+`
		GROUP BY item_id, item_nombre, item_sector
		ORDER BY SUM(cantidad_relavado) DESC, SUM(cantidad_rota) DESC, SUM(cantidad_total) DESC
	`, args...); err == nil {
		defer iRows.Close()
		for iRows.Next() {
			var ir models.BICalidadItemRow
			if err := iRows.Scan(&ir.ItemID, &ir.Item, &ir.Sector, &ir.PrendasTotales, &ir.PrendasRelavado, &ir.PrendasRotas); err == nil {
				if ir.PrendasTotales > 0 {
					ir.TasaRelavadoPct = round1((float64(ir.PrendasRelavado) / float64(ir.PrendasTotales)) * 100.0)
					ir.TasaRoturaPct = round1((float64(ir.PrendasRotas) / float64(ir.PrendasTotales)) * 100.0)
				}
				resp.PorItem = append(resp.PorItem, ir)
			}
		}
	}

	// Ciclos recientes de remitos y SLA
	slaArgs := []any{desde.Format("2006-01-02"), hasta.Format("2006-01-02")}
	slaHotelClause := ""
	if len(filters.HotelIDs) > 0 {
		slaHotelClause = " AND hotel_id = ANY($3)"
		slaArgs = append(slaArgs, filters.HotelIDs)
	}
	if cRows, err := a.db.Query(ctx, `
		SELECT
			envio_id, to_char(fecha, 'YYYY-MM-DD'), hotel_nombre, codigo_qr, numero_remito,
			estado_envio, estado_conciliacion, total_declarado, total_procesado, diferencia_prendas,
			horas_hasta_retiro, horas_en_planta, horas_ciclo_total
		FROM vw_bi_logistica_sla
		WHERE fecha >= $1::date AND fecha <= $2::date`+slaHotelClause+`
		ORDER BY fecha DESC, envio_id DESC
		LIMIT 40
	`, slaArgs...); err == nil {
		defer cRows.Close()
		for cRows.Next() {
			var c models.BICicloSLARow
			if err := cRows.Scan(
				&c.EnvioID, &c.Fecha, &c.Hotel, &c.CodigoQR, &c.NumeroRemito,
				&c.EstadoEnvio, &c.EstadoConciliacion, &c.TotalDeclarado, &c.TotalProcesado, &c.DiferenciaPrendas,
				&c.HorasHastaRetiro, &c.HorasEnPlanta, &c.HorasCicloTotal,
			); err == nil {
				if c.HorasHastaRetiro != nil {
					v := round1(*c.HorasHastaRetiro)
					c.HorasHastaRetiro = &v
				}
				if c.HorasEnPlanta != nil {
					v := round1(*c.HorasEnPlanta)
					c.HorasEnPlanta = &v
				}
				if c.HorasCicloTotal != nil {
					v := round1(*c.HorasCicloTotal)
					c.HorasCicloTotal = &v
					ok := v <= cfg.SLAObjetivoHoras
					c.CumpleSLA = &ok
				}
				resp.CiclosRecientes = append(resp.CiclosRecientes, c)
			}
		}
	}

	writeJSON(w, http.StatusOK, resp)
}

// ── GET /api/bi/clientes-retencion (Pareto ABC + Radar Churn) ───────────
func classifyABC(acumPct float64, idx int) string {
	if idx == 0 || acumPct <= 80.0 {
		return "A"
	}
	if acumPct <= 95.0 {
		return "B"
	}
	return "C"
}

func (a *App) biClientesRetencion(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	filters := parseBIFiltersFromQuery(r)
	desde, hasta, antDesde, antHasta, _, err := a.resolveBIDateWindow(ctx, q.Get("fecha_desde"), q.Get("fecha_hasta"), "previous_period")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	resp := models.BIClientesRetencionResponse{
		FechaDesde:     desde.Format("2006-01-02"),
		FechaHasta:     hasta.Format("2006-01-02"),
		Pareto:         []models.BIParetoHotelRow{},
		RadarRetencion: []models.BIChurnHotelRow{},
	}

	// 1. Pareto ABC sobre período actual
	whereAct, argsAct := buildBIWhereClause(&desde, &hasta, filters)
	pRows, err := a.db.Query(ctx, `
		SELECT
			hotel_id, hotel_nombre, hotel_zona, hotel_segmento,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8,
			COALESCE(SUM(cantidad_total), 0)::int
		FROM vw_bi_produccion_diaria
		WHERE `+whereAct+`
		GROUP BY hotel_id, hotel_nombre, hotel_zona, hotel_segmento
		ORDER BY SUM(facturacion_bruta) DESC, SUM(cantidad_total) DESC
	`, argsAct...)
	if err == nil {
		defer pRows.Close()
		var totalFact float64
		tmp := []models.BIParetoHotelRow{}
		for pRows.Next() {
			var pr models.BIParetoHotelRow
			if err := pRows.Scan(&pr.HotelID, &pr.Hotel, &pr.Zona, &pr.Segmento, &pr.Facturacion, &pr.MargenNeto, &pr.PrendasTotales); err == nil {
				pr.Facturacion = round2(pr.Facturacion)
				pr.MargenNeto = round2(pr.MargenNeto)
				totalFact += pr.Facturacion
				tmp = append(tmp, pr)
			}
		}
		acum := 0.0
		for i := range tmp {
			tmp[i].Pos = i + 1
			if totalFact > 0 {
				tmp[i].ParticipacionPct = round1((tmp[i].Facturacion / totalFact) * 100.0)
				acum += (tmp[i].Facturacion / totalFact) * 100.0
			}
			tmp[i].AcumuladoPct = round1(math.Min(100.0, acum))
			tmp[i].ClaseABC = classifyABC(tmp[i].AcumuladoPct, i)
			if tmp[i].ClaseABC == "A" {
				resp.ClientesClaseA++
			}
			if i < 3 {
				resp.ConcentracionTop3Pct = round1(resp.ConcentracionTop3Pct + tmp[i].ParticipacionPct)
			}
		}
		resp.Pareto = tmp
	}

	// 2. Radar de Retención / Churn para toda la cartera activa
	rRows, err := a.db.Query(ctx, `
		WITH actual AS (
			SELECT hotel_id, COALESCE(SUM(facturacion_bruta), 0)::float8 AS fact, COALESCE(SUM(cantidad_total), 0)::int AS prendas
			FROM vw_bi_produccion_diaria
			WHERE fecha >= $1::date AND fecha <= $2::date
			GROUP BY hotel_id
		),
		anterior AS (
			SELECT hotel_id, COALESCE(SUM(facturacion_bruta), 0)::float8 AS fact, COALESCE(SUM(cantidad_total), 0)::int AS prendas
			FROM vw_bi_produccion_diaria
			WHERE fecha >= $3::date AND fecha <= $4::date
			GROUP BY hotel_id
		),
		ultima AS (
			SELECT hotel_id, MAX(fecha) AS ultima_fecha
			FROM registros
			GROUP BY hotel_id
		)
		SELECT
			h.id, h.nombre, COALESCE(NULLIF(h.zona, ''), 'Sin zona'), COALESCE(NULLIF(h.segmento, ''), 'Hotel'),
			COALESCE(a.fact, 0)::float8, COALESCE(p.fact, 0)::float8,
			COALESCE(a.prendas, 0)::int, COALESCE(p.prendas, 0)::int,
			u.ultima_fecha
		FROM hoteles h
		LEFT JOIN actual a ON a.hotel_id = h.id
		LEFT JOIN anterior p ON p.hotel_id = h.id
		LEFT JOIN ultima u ON u.hotel_id = h.id
		WHERE h.activo = true
		ORDER BY COALESCE(a.fact, 0) DESC, COALESCE(p.fact, 0) DESC, h.nombre ASC
	`, desde.Format("2006-01-02"), hasta.Format("2006-01-02"), antDesde.Format("2006-01-02"), antHasta.Format("2006-01-02"))
	if err == nil {
		defer rRows.Close()
		refDate := hasta
		for rRows.Next() {
			var cr models.BIChurnHotelRow
			var ultFecha *time.Time
			if err := rRows.Scan(
				&cr.HotelID, &cr.Hotel, &cr.Zona, &cr.Segmento,
				&cr.FacturacionActual, &cr.FacturacionAnterior,
				&cr.PrendasActual, &cr.PrendasAnterior,
				&ultFecha,
			); err == nil {
				cr.FacturacionActual = round2(cr.FacturacionActual)
				cr.FacturacionAnterior = round2(cr.FacturacionAnterior)
				cr.DeltaFactPct = calcDeltaPtr(cr.FacturacionActual, cr.FacturacionAnterior)
				resp.TotalActivosCartera++
				if cr.PrendasActual > 0 {
					resp.ConMovimiento++
				} else {
					resp.SinMovimiento++
				}

				if ultFecha != nil {
					s := ultFecha.Format("2006-01-02")
					cr.UltimaActividad = &s
					dias := int(refDate.Sub(*ultFecha).Hours() / 24)
					if dias < 0 {
						dias = 0
					}
					cr.DiasInactivo = &dias
				}

				switch {
				case cr.PrendasActual == 0 && cr.PrendasAnterior > 0:
					cr.EstadoSalud = "En riesgo"
					resp.ClientesEnRiesgo++
				case cr.PrendasActual == 0:
					cr.EstadoSalud = "Sin actividad"
				case cr.DeltaFactPct != nil && *cr.DeltaFactPct <= -25.0:
					cr.EstadoSalud = "En caída"
					resp.ClientesEnRiesgo++
				case cr.DeltaFactPct != nil && *cr.DeltaFactPct >= 10.0:
					cr.EstadoSalud = "Creciendo"
				case cr.PrendasActual > 0 && cr.PrendasAnterior == 0:
					cr.EstadoSalud = "Nuevo / Reactivado"
				default:
					cr.EstadoSalud = "Estable"
				}

				resp.RadarRetencion = append(resp.RadarRetencion, cr)
			}
		}
	}

	writeJSON(w, http.StatusOK, resp)
}

// ── GET /api/bi/capacidad-forecast ──────────────────────────────────────
func (a *App) biCapacidadForecast(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	filters := parseBIFiltersFromQuery(r)
	desde, hasta, _, _, _, err := a.resolveBIDateWindow(ctx, q.Get("fecha_desde"), q.Get("fecha_hasta"), "none")
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	dias := 15
	if h, err := strconv.Atoi(q.Get("horizonte")); err == nil && (h == 7 || h == 15 || h == 30) {
		dias = h
	}
	temporada := strings.ToLower(strings.TrimSpace(q.Get("temporada")))
	if temporada == "" {
		temporada = "auto"
	}
	factor := 1.0
	switch temporada {
	case "alta":
		factor = 1.30
	case "baja":
		factor = 0.85
	case "media":
		factor = 1.0
	default:
		m := time.Now().Month()
		if m == time.January || m == time.February || m == time.July || m == time.December {
			factor = 1.25
		} else {
			factor = 1.0
		}
	}

	cfg := a.loadBIConfig(ctx)
	whereSQL, args := buildBIWhereClause(&desde, &hasta, filters)

	// 1. Heatmap real por Día de Semana × Sector (promedio por jornada real con actividad)
	type dowStat struct {
		muestras  int
		planchado float64
		secadora  float64
		kilos     float64
	}
	stats := map[int]dowStat{}
	rows, err := a.db.Query(ctx, `
		SELECT
			dia_semana,
			COUNT(*)::int AS muestras,
			AVG(planchado)::float8,
			AVG(secadora)::float8,
			AVG(kilos)::float8
		FROM (
			SELECT
				fecha,
				dia_semana,
				COALESCE(SUM(CASE WHEN item_sector <> 'secadora' THEN cantidad_total ELSE 0 END), 0)::float8 AS planchado,
				COALESCE(SUM(CASE WHEN item_sector = 'secadora' THEN cantidad_total ELSE 0 END), 0)::float8 AS secadora,
				COALESCE(SUM(kilos_estimados), 0)::float8 AS kilos
			FROM vw_bi_produccion_diaria
			WHERE `+whereSQL+`
			GROUP BY fecha, dia_semana
		) daily
		GROUP BY dia_semana
	`, args...)
	var sumP, sumK float64
	var totalDays int
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var dow, m int
			var pl, sc, kg float64
			if err := rows.Scan(&dow, &m, &pl, &sc, &kg); err == nil {
				stats[dow] = dowStat{muestras: m, planchado: pl, secadora: sc, kilos: kg}
				sumP += (pl + sc) * float64(m)
				sumK += kg * float64(m)
				totalDays += m
			}
		}
	}

	// Si el rango filtrado no tiene días, usar historial completo como base para forecast
	if totalDays == 0 {
		hRows, err := a.db.Query(ctx, `
			SELECT
				dia_semana,
				COUNT(*)::int,
				AVG(planchado)::float8,
				AVG(secadora)::float8,
				AVG(kilos)::float8
			FROM (
				SELECT
					fecha,
					dia_semana,
					COALESCE(SUM(CASE WHEN item_sector <> 'secadora' THEN cantidad_total ELSE 0 END), 0)::float8 AS planchado,
					COALESCE(SUM(CASE WHEN item_sector = 'secadora' THEN cantidad_total ELSE 0 END), 0)::float8 AS secadora,
					COALESCE(SUM(kilos_estimados), 0)::float8 AS kilos
				FROM vw_bi_produccion_diaria
				GROUP BY fecha, dia_semana
			) daily
			GROUP BY dia_semana
		`)
		if err == nil {
			defer hRows.Close()
			for hRows.Next() {
				var dow, m int
				var pl, sc, kg float64
				if err := hRows.Scan(&dow, &m, &pl, &sc, &kg); err == nil {
					stats[dow] = dowStat{muestras: m, planchado: pl, secadora: sc, kilos: kg}
					sumP += (pl + sc) * float64(m)
					sumK += kg * float64(m)
					totalDays += m
				}
			}
		}
	}

	avgGlobalP := 0.0
	avgGlobalK := 0.0
	if totalDays > 0 {
		avgGlobalP = sumP / float64(totalDays)
		avgGlobalK = sumK / float64(totalDays)
	}

	nombresDia := []string{"Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"}
	abrevDia := []string{"Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"}
	heatmap := make([]models.BIHeatmapDay, 0, 7)
	// Ordenar Lunes..Domingo
	orderDow := []int{1, 2, 3, 4, 5, 6, 0}
	for _, d := range orderDow {
		st := stats[d]
		tot := st.planchado + st.secadora
		utilPl := 0.0
		if cfg.CapacidadDiariaPlanchado > 0 {
			utilPl = round1((st.planchado / float64(cfg.CapacidadDiariaPlanchado)) * 100.0)
		}
		utilSc := 0.0
		if cfg.CapacidadDiariaSecadora > 0 {
			utilSc = round1((st.secadora / float64(cfg.CapacidadDiariaSecadora)) * 100.0)
		}
		utilKg := 0.0
		if cfg.CapacidadDiariaKilos > 0 {
			utilKg = round1((st.kilos / cfg.CapacidadDiariaKilos) * 100.0)
		}
		heatmap = append(heatmap, models.BIHeatmapDay{
			Dow:              d,
			Dia:              nombresDia[d],
			MuestrasDias:     st.muestras,
			PromPlanchado:    round1(st.planchado),
			PromSecadora:     round1(st.secadora),
			PromTotalPrendas: round1(tot),
			PromKilos:        round1(st.kilos),
			UtilPlanchadoPct: utilPl,
			UtilSecadoraPct:  utilSc,
			UtilKilosPct:     utilKg,
		})
	}

	// 2. Proyección de Demanda a N días desde el historial real
	forecast := make([]models.BIForecastDay, 0, dias)
	startDate := time.Now().AddDate(0, 0, 1)
	totalPrendasProy := 0
	totalKilosProy := 0.0
	picoOp := 0
	diasSobrecarga := 0
	capTotal := float64(cfg.CapacidadDiariaPlanchado + cfg.CapacidadDiariaSecadora)

	for i := 0; i < dias; i++ {
		f := startDate.AddDate(0, 0, i)
		dow := int(f.Weekday())
		st := stats[dow]
		baseP := st.planchado + st.secadora
		baseK := st.kilos
		if baseP <= 0 {
			baseP = avgGlobalP
			baseK = avgGlobalK
		}
		esFinde := dow == 5 || dow == 6 || dow == 0
		pEst := int(math.Round(baseP * factor))
		kEst := round1(baseK * factor)
		hs := 0.0
		op := 0
		if cfg.RendimientoPrendasHora > 0 && pEst > 0 {
			hs = round1(float64(pEst) / float64(cfg.RendimientoPrendasHora))
			op = int(math.Ceil(hs / 8.0))
			if op < 1 {
				op = 1
			}
		}
		utilPct := 0.0
		if capTotal > 0 {
			utilPct = round1((float64(pEst) / capTotal) * 100.0)
		}
		if utilPct > 90.0 {
			diasSobrecarga++
		}
		if op > picoOp {
			picoOp = op
		}
		totalPrendasProy += pEst
		totalKilosProy += kEst

		forecast = append(forecast, models.BIForecastDay{
			Fecha:              f.Format("2006-01-02"),
			Dia:                fmt.Sprintf("%s %02d/%02d", abrevDia[dow], f.Day(), f.Month()),
			EsFinDeSemana:      esFinde,
			PrendasEstimadas:   pEst,
			KilosEstimados:     kEst,
			HorasHombre:        hs,
			OperariosSugeridos: op,
			UtilizacionPct:     utilPct,
		})
	}

	writeJSON(w, http.StatusOK, models.BICapacidadForecastResponse{
		FechaDesde:             desde.Format("2006-01-02"),
		FechaHasta:             hasta.Format("2006-01-02"),
		HorizonteDias:          dias,
		FactorEstacional:       factor,
		Temporada:              temporada,
		TieneHistorial:         totalDays > 0,
		CapacidadPlanchado:     cfg.CapacidadDiariaPlanchado,
		CapacidadSecadora:      cfg.CapacidadDiariaSecadora,
		CapacidadKilos:         cfg.CapacidadDiariaKilos,
		RendimientoPrendasHora: cfg.RendimientoPrendasHora,
		Heatmap:                heatmap,
		Forecast:               forecast,
		TotalPrendasProy:       totalPrendasProy,
		TotalKilosProy:         round1(totalKilosProy),
		LitrosDetergente:       round1(totalKilosProy * 0.015),
		LitrosBlanqueador:      round1(totalKilosProy * 0.010),
		LitrosSuavizante:       round1(totalKilosProy * 0.008),
		PicoOperarios:          picoOp,
		DiasSobrecarga:         diasSobrecarga,
	})
}

// ── CRUD Vistas Guardadas & Widgets Anclados (/api/bi/views) ────────────
type biSaveViewPayload struct {
	Nombre          string          `json:"nombre"`
	Descripcion     string          `json:"descripcion"`
	Tipo            string          `json:"tipo"`
	Config          json.RawMessage `json:"config"`
	PinnedDashboard *bool           `json:"pinned_dashboard"`
}

func (a *App) biListViews(w http.ResponseWriter, r *http.Request) {
	onlyPinned := r.URL.Query().Get("pinned") == "true"
	rows, err := a.db.Query(r.Context(), `
		SELECT id, nombre, descripcion, tipo, config, pinned_dashboard, created_by, created_at, updated_at
		FROM bi_saved_views
		WHERE ($1::bool = false OR pinned_dashboard = true)
		ORDER BY pinned_dashboard DESC, updated_at DESC
		LIMIT 100
	`, onlyPinned)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Error listando vistas guardadas.")
		return
	}
	defer rows.Close()

	views := []models.BISavedView{}
	for rows.Next() {
		var v models.BISavedView
		if err := rows.Scan(&v.ID, &v.Nombre, &v.Descripcion, &v.Tipo, &v.Config, &v.PinnedDashboard, &v.CreatedBy, &v.CreatedAt, &v.UpdatedAt); err == nil {
			views = append(views, v)
		}
	}
	writeJSON(w, http.StatusOK, views)
}

func (a *App) biCreateView(w http.ResponseWriter, r *http.Request) {
	claims, _ := r.Context().Value(claimsKey).(*jwtClaims)
	var req biSaveViewPayload
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido.")
		return
	}
	req.Nombre = strings.TrimSpace(req.Nombre)
	if req.Nombre == "" {
		writeError(w, http.StatusBadRequest, "El nombre de la vista es obligatorio.")
		return
	}
	if req.Tipo != "ai_artifact" {
		req.Tipo = "explorer"
	}
	if len(req.Config) == 0 {
		writeError(w, http.StatusBadRequest, "El campo config es obligatorio.")
		return
	}
	pinned := false
	if req.PinnedDashboard != nil {
		pinned = *req.PinnedDashboard
	}
	var createdBy *int
	if claims != nil && claims.UserID > 0 {
		id := claims.UserID
		createdBy = &id
	}

	var v models.BISavedView
	err := a.db.QueryRow(r.Context(), `
		INSERT INTO bi_saved_views (nombre, descripcion, tipo, config, pinned_dashboard, created_by)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, nombre, descripcion, tipo, config, pinned_dashboard, created_by, created_at, updated_at
	`, req.Nombre, strings.TrimSpace(req.Descripcion), req.Tipo, req.Config, pinned, createdBy).Scan(
		&v.ID, &v.Nombre, &v.Descripcion, &v.Tipo, &v.Config, &v.PinnedDashboard, &v.CreatedBy, &v.CreatedAt, &v.UpdatedAt,
	)
	if err != nil {
		writeDBError(w, err, "No se pudo guardar la vista.")
		return
	}
	writeJSON(w, http.StatusCreated, v)
}

func (a *App) biUpdateView(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "ID inválido.")
		return
	}
	var req biSaveViewPayload
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido.")
		return
	}
	var nombre *string
	if strings.TrimSpace(req.Nombre) != "" {
		n := strings.TrimSpace(req.Nombre)
		nombre = &n
	}
	var desc *string
	if req.Descripcion != "" {
		d := strings.TrimSpace(req.Descripcion)
		desc = &d
	}
	var cfgBytes []byte
	if len(req.Config) > 0 {
		cfgBytes = req.Config
	}

	var v models.BISavedView
	err = a.db.QueryRow(r.Context(), `
		UPDATE bi_saved_views
		SET
			nombre = COALESCE($2, nombre),
			descripcion = COALESCE($3, descripcion),
			config = COALESCE($4::jsonb, config),
			pinned_dashboard = COALESCE($5, pinned_dashboard),
			updated_at = NOW()
		WHERE id = $1
		RETURNING id, nombre, descripcion, tipo, config, pinned_dashboard, created_by, created_at, updated_at
	`, id, nombre, desc, cfgBytes, req.PinnedDashboard).Scan(
		&v.ID, &v.Nombre, &v.Descripcion, &v.Tipo, &v.Config, &v.PinnedDashboard, &v.CreatedBy, &v.CreatedAt, &v.UpdatedAt,
	)
	if err != nil {
		writeDBError(w, err, "Vista no encontrada.")
		return
	}
	writeJSON(w, http.StatusOK, v)
}

func (a *App) biDeleteView(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "ID inválido.")
		return
	}
	tag, err := a.db.Exec(r.Context(), "DELETE FROM bi_saved_views WHERE id = $1", id)
	if err != nil {
		writeDBError(w, err, "Error eliminando vista.")
		return
	}
	if tag.RowsAffected() == 0 {
		writeError(w, http.StatusNotFound, "Vista no encontrada.")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}
