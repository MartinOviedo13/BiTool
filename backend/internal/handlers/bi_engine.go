package handlers

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sort"
	"strconv"
	"strings"
	"time"

	"lavadero-bi/backend/internal/models"
)

type biDimDef struct {
	ID         string
	Label      string
	Group      string
	SelectExpr string
	GroupExpr  string
	OrderExpr  string
}

type biMetricDef struct {
	ID     string
	Label  string
	Format string
	Group  string
	SQLExpr string
}

var biDimensions = []biDimDef{
	{ID: "fecha_dia", Label: "Fecha (Día)", Group: "Tiempo", SelectExpr: "to_char(fecha, 'YYYY-MM-DD')", GroupExpr: "to_char(fecha, 'YYYY-MM-DD')", OrderExpr: "to_char(fecha, 'YYYY-MM-DD')"},
	{ID: "fecha_semana", Label: "Semana", Group: "Tiempo", SelectExpr: "semana", GroupExpr: "semana", OrderExpr: "semana"},
	{ID: "fecha_mes", Label: "Mes", Group: "Tiempo", SelectExpr: "mes", GroupExpr: "mes", OrderExpr: "mes"},
	{ID: "dia_semana", Label: "Día de Semana", Group: "Tiempo", SelectExpr: "CASE dia_semana WHEN 0 THEN '0-Dom' WHEN 1 THEN '1-Lun' WHEN 2 THEN '2-Mar' WHEN 3 THEN '3-Mié' WHEN 4 THEN '4-Jue' WHEN 5 THEN '5-Vie' ELSE '6-Sáb' END", GroupExpr: "dia_semana", OrderExpr: "dia_semana"},
	{ID: "hotel", Label: "Hotel / Cliente", Group: "Cliente", SelectExpr: "hotel_nombre", GroupExpr: "hotel_nombre", OrderExpr: "hotel_nombre"},
	{ID: "zona", Label: "Zona", Group: "Cliente", SelectExpr: "hotel_zona", GroupExpr: "hotel_zona", OrderExpr: "hotel_zona"},
	{ID: "segmento", Label: "Segmento", Group: "Cliente", SelectExpr: "hotel_segmento", GroupExpr: "hotel_segmento", OrderExpr: "hotel_segmento"},
	{ID: "item", Label: "Prenda / Ítem", Group: "Producto", SelectExpr: "item_nombre", GroupExpr: "item_nombre", OrderExpr: "item_nombre"},
	{ID: "sector", Label: "Sector de Planta", Group: "Producto", SelectExpr: "CASE WHEN item_sector = 'secadora' THEN 'Secadora' ELSE 'Planchado' END", GroupExpr: "item_sector", OrderExpr: "item_sector"},
	{ID: "categoria", Label: "Categoría Prenda", Group: "Producto", SelectExpr: "item_categoria", GroupExpr: "item_categoria", OrderExpr: "item_categoria"},
}

var biMetrics = []biMetricDef{
	{ID: "facturacion_bruta", Label: "Facturación Bruta ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(facturacion_bruta), 0)::float8"},
	{ID: "costo_total", Label: "Costo Operativo ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(costo_total), 0)::float8"},
	{ID: "margen_neto", Label: "Margen Neto ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(margen_neto), 0)::float8"},
	{ID: "margen_pct", Label: "Margen Neto (%)", Format: "percent", Group: "Financiero", SQLExpr: "CASE WHEN COALESCE(SUM(facturacion_bruta), 0) > 0 THEN (COALESCE(SUM(margen_neto), 0) / SUM(facturacion_bruta)) * 100.0 ELSE 0 END::float8"},
	{ID: "costo_quimico", Label: "Costo Químicos ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(costo_quimico), 0)::float8"},
	{ID: "costo_energia", Label: "Costo Energía ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(costo_energia), 0)::float8"},
	{ID: "costo_mano_obra", Label: "Costo Mano Obra ($)", Format: "currency", Group: "Financiero", SQLExpr: "COALESCE(SUM(costo_mano_obra), 0)::float8"},
	{ID: "costo_relavado_extra", Label: "Sobrecosto Relavado ($)", Format: "currency", Group: "Calidad", SQLExpr: "COALESCE(SUM(costo_relavado_extra), 0)::float8"},
	{ID: "prendas_totales", Label: "Prendas Totales", Format: "number", Group: "Operación", SQLExpr: "COALESCE(SUM(cantidad_total), 0)::float8"},
	{ID: "prendas_limpias", Label: "Prendas Facturables", Format: "number", Group: "Operación", SQLExpr: "COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::float8"},
	{ID: "prendas_relavado", Label: "Prendas Relavadas", Format: "number", Group: "Calidad", SQLExpr: "COALESCE(SUM(cantidad_relavado), 0)::float8"},
	{ID: "prendas_rotas", Label: "Prendas Rotas / Baja", Format: "number", Group: "Calidad", SQLExpr: "COALESCE(SUM(cantidad_rota), 0)::float8"},
	{ID: "tasa_relavado_pct", Label: "Tasa Relavado (%)", Format: "percent", Group: "Calidad", SQLExpr: "CASE WHEN COALESCE(SUM(cantidad_total), 0) > 0 THEN (COALESCE(SUM(cantidad_relavado), 0)::float8 / SUM(cantidad_total)::float8) * 100.0 ELSE 0 END::float8"},
	{ID: "tasa_rotura_pct", Label: "Tasa Roturas (%)", Format: "percent", Group: "Calidad", SQLExpr: "CASE WHEN COALESCE(SUM(cantidad_total), 0) > 0 THEN (COALESCE(SUM(cantidad_rota), 0)::float8 / SUM(cantidad_total)::float8) * 100.0 ELSE 0 END::float8"},
	{ID: "kilos_estimados", Label: "Kilos Estimados (kg)", Format: "kg", Group: "Operación", SQLExpr: "COALESCE(SUM(kilos_estimados), 0)::float8"},
	{ID: "ingreso_por_kilo", Label: "Ingreso por Kilo ($/kg)", Format: "currency", Group: "Financiero", SQLExpr: "CASE WHEN COALESCE(SUM(kilos_estimados), 0) > 0 THEN (COALESCE(SUM(facturacion_bruta), 0) / SUM(kilos_estimados)) ELSE 0 END::float8"},
}

func findDimDef(id string) (biDimDef, bool) {
	for _, d := range biDimensions {
		if d.ID == id {
			return d, true
		}
	}
	return biDimDef{}, false
}

func findMetricDef(id string) (biMetricDef, bool) {
	for _, m := range biMetrics {
		if m.ID == id {
			return m, true
		}
	}
	return biMetricDef{}, false
}

func (a *App) loadBIConfig(ctx context.Context) models.BIConfigMetas {
	cfg := models.BIConfigMetas{
		CapacidadDiariaPlanchado: 2500,
		CapacidadDiariaSecadora:  1800,
		CapacidadDiariaKilos:     3000,
		MetaFacturacionMensual:   2500000,
		MetaMargenPct:            50,
		UmbralRelavadoPct:        5,
		UmbralRoturaPct:          2,
		UmbralConcentracionPct:   50,
		SLAObjetivoHoras:         24,
		RendimientoPrendasHora:   85,
	}
	_ = a.db.QueryRow(ctx, `
		SELECT
			capacidad_diaria_planchado,
			capacidad_diaria_secadora,
			capacidad_diaria_kilos::float8,
			meta_facturacion_mensual::float8,
			meta_margen_pct::float8,
			umbral_relavado_pct::float8,
			umbral_rotura_pct::float8,
			umbral_concentracion_pct::float8,
			sla_objetivo_horas::float8,
			rendimiento_prendas_hora,
			updated_at
		FROM bi_config_metas
		WHERE id = 1
	`).Scan(
		&cfg.CapacidadDiariaPlanchado,
		&cfg.CapacidadDiariaSecadora,
		&cfg.CapacidadDiariaKilos,
		&cfg.MetaFacturacionMensual,
		&cfg.MetaMargenPct,
		&cfg.UmbralRelavadoPct,
		&cfg.UmbralRoturaPct,
		&cfg.UmbralConcentracionPct,
		&cfg.SLAObjetivoHoras,
		&cfg.RendimientoPrendasHora,
		&cfg.UpdatedAt,
	)
	return cfg
}

// resolveBIDateWindow determina las fechas efectivas del período actual y período de comparación.
// Si no se especifican fechas, usa el mes más reciente con actividad en DB (o mes actual si está vacía).
func (a *App) resolveBIDateWindow(ctx context.Context, desdeStr, hastaStr, compareMode string) (time.Time, time.Time, time.Time, time.Time, string, error) {
	var desde, hasta time.Time
	var err error

	if strings.TrimSpace(desdeStr) != "" {
		desde, err = time.Parse("2006-01-02", strings.TrimSpace(desdeStr))
		if err != nil {
			return time.Time{}, time.Time{}, time.Time{}, time.Time{}, "", fmt.Errorf("fecha_desde inválida (use YYYY-MM-DD)")
		}
	}
	if strings.TrimSpace(hastaStr) != "" {
		hasta, err = time.Parse("2006-01-02", strings.TrimSpace(hastaStr))
		if err != nil {
			return time.Time{}, time.Time{}, time.Time{}, time.Time{}, "", fmt.Errorf("fecha_hasta inválida (use YYYY-MM-DD)")
		}
	}

	if desde.IsZero() && hasta.IsZero() {
		var maxFecha *time.Time
		_ = a.db.QueryRow(ctx, "SELECT MAX(fecha) FROM registros").Scan(&maxFecha)
		ref := time.Now()
		if maxFecha != nil {
			ref = *maxFecha
		}
		desde = time.Date(ref.Year(), ref.Month(), 1, 0, 0, 0, 0, time.UTC)
		hasta = time.Date(ref.Year(), ref.Month()+1, 0, 0, 0, 0, 0, time.UTC)
	} else if desde.IsZero() {
		desde = time.Date(hasta.Year(), hasta.Month(), 1, 0, 0, 0, 0, time.UTC)
	} else if hasta.IsZero() {
		hasta = time.Now().UTC().Truncate(24 * time.Hour)
		if hasta.Before(desde) {
			hasta = desde
		}
	}

	if desde.After(hasta) {
		return time.Time{}, time.Time{}, time.Time{}, time.Time{}, "", fmt.Errorf("fecha_desde no puede ser posterior a fecha_hasta")
	}

	mode := strings.ToLower(strings.TrimSpace(compareMode))
	if mode == "" {
		mode = "previous_period"
	}

	var antDesde, antHasta time.Time
	switch mode {
	case "year_over_year", "yoy":
		mode = "year_over_year"
		antDesde = desde.AddDate(-1, 0, 0)
		antHasta = hasta.AddDate(-1, 0, 0)
	case "none":
		mode = "none"
	default:
		mode = "previous_period"
		days := int(hasta.Sub(desde).Hours()/24) + 1
		antDesde = desde.AddDate(0, 0, -days)
		antHasta = desde.AddDate(0, 0, -1)
	}

	return desde, hasta, antDesde, antHasta, mode, nil
}

// buildBIWhereClause construye un WHERE seguro y 100% parametrizado sobre vw_bi_produccion_diaria.
func buildBIWhereClause(desde, hasta *time.Time, filters models.BIQueryFilters) (string, []any) {
	clauses := []string{"1=1"}
	args := []any{}
	argIdx := 1

	if desde != nil {
		clauses = append(clauses, fmt.Sprintf("fecha >= $%d::date", argIdx))
		args = append(args, desde.Format("2006-01-02"))
		argIdx++
	}
	if hasta != nil {
		clauses = append(clauses, fmt.Sprintf("fecha <= $%d::date", argIdx))
		args = append(args, hasta.Format("2006-01-02"))
		argIdx++
	}
	if len(filters.HotelIDs) > 0 {
		clauses = append(clauses, fmt.Sprintf("hotel_id = ANY($%d)", argIdx))
		args = append(args, filters.HotelIDs)
		argIdx++
	}
	if len(filters.ItemIDs) > 0 {
		clauses = append(clauses, fmt.Sprintf("item_id = ANY($%d)", argIdx))
		args = append(args, filters.ItemIDs)
		argIdx++
	}
	if len(filters.Sectores) > 0 {
		norm := make([]string, 0, len(filters.Sectores))
		for _, s := range filters.Sectores {
			s = strings.ToLower(strings.TrimSpace(s))
			if s == "planchado" || s == "secadora" {
				norm = append(norm, s)
			}
		}
		if len(norm) > 0 {
			clauses = append(clauses, fmt.Sprintf("item_sector = ANY($%d)", argIdx))
			args = append(args, norm)
			argIdx++
		}
	}
	if len(filters.Categorias) > 0 {
		clauses = append(clauses, fmt.Sprintf("item_categoria = ANY($%d)", argIdx))
		args = append(args, filters.Categorias)
		argIdx++
	}
	if len(filters.Zonas) > 0 {
		clauses = append(clauses, fmt.Sprintf("hotel_zona = ANY($%d)", argIdx))
		args = append(args, filters.Zonas)
		argIdx++
	}
	if len(filters.Segmentos) > 0 {
		clauses = append(clauses, fmt.Sprintf("hotel_segmento = ANY($%d)", argIdx))
		args = append(args, filters.Segmentos)
		argIdx++
	}

	return strings.Join(clauses, " AND "), args
}

func parseBIFiltersFromQuery(r *http.Request) models.BIQueryFilters {
	q := r.URL.Query()
	var f models.BIQueryFilters

	parseInts := func(raw string) []int {
		if strings.TrimSpace(raw) == "" {
			return nil
		}
		var out []int
		for _, p := range strings.Split(raw, ",") {
			if v, err := strconv.Atoi(strings.TrimSpace(p)); err == nil && v > 0 {
				out = append(out, v)
			}
		}
		return out
	}
	parseStrs := func(raw string) []string {
		if strings.TrimSpace(raw) == "" {
			return nil
		}
		var out []string
		for _, p := range strings.Split(raw, ",") {
			if s := strings.TrimSpace(p); s != "" {
				out = append(out, s)
			}
		}
		return out
	}

	if ids := parseInts(q.Get("hotel_ids")); len(ids) > 0 {
		f.HotelIDs = ids
	} else if single := parseInts(q.Get("hotel_id")); len(single) > 0 {
		f.HotelIDs = single
	}

	if ids := parseInts(q.Get("item_ids")); len(ids) > 0 {
		f.ItemIDs = ids
	} else if single := parseInts(q.Get("item_id")); len(single) > 0 {
		f.ItemIDs = single
	}

	f.Sectores = parseStrs(q.Get("sectores"))
	if len(f.Sectores) == 0 {
		f.Sectores = parseStrs(q.Get("sector"))
	}
	f.Categorias = parseStrs(q.Get("categorias"))
	f.Zonas = parseStrs(q.Get("zonas"))
	f.Segmentos = parseStrs(q.Get("segmentos"))
	return f
}

func calcDeltaPtr(curr, prev float64) *float64 {
	if prev == 0 {
		if curr == 0 {
			return nil
		}
		return nil
	}
	v := math.Round(((curr-prev)/math.Abs(prev))*1000) / 10
	return &v
}

func round1(v float64) float64 { return math.Round(v*10) / 10 }
func round2(v float64) float64 { return math.Round(v*100) / 100 }

// ── GET /api/bi/meta ────────────────────────────────────────────────────
func (a *App) biMeta(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	dims := make([]models.BIDimensionInfo, 0, len(biDimensions))
	for _, d := range biDimensions {
		dims = append(dims, models.BIDimensionInfo{ID: d.ID, Label: d.Label, Group: d.Group})
	}
	mets := make([]models.BIMetricInfo, 0, len(biMetrics))
	for _, m := range biMetrics {
		mets = append(mets, models.BIMetricInfo{ID: m.ID, Label: m.Label, Format: m.Format, Group: m.Group})
	}

	resp := models.BIMetaResponse{
		Dimensions: dims,
		Metrics:    mets,
		Zonas:      []string{},
		Segmentos:  []string{},
		Categorias: []string{},
		Sectores:   []string{"planchado", "secadora"},
		Config:     a.loadBIConfig(ctx),
	}

	var minF, maxF *time.Time
	_ = a.db.QueryRow(ctx, "SELECT MIN(fecha), MAX(fecha), COUNT(*)::int FROM registros").Scan(&minF, &maxF, &resp.TotalRegistros)
	if minF != nil {
		s := minF.Format("2006-01-02")
		resp.MinFecha = &s
	}
	if maxF != nil {
		s := maxF.Format("2006-01-02")
		resp.MaxFecha = &s
		d := time.Date(maxF.Year(), maxF.Month(), 1, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
		h := time.Date(maxF.Year(), maxF.Month()+1, 0, 0, 0, 0, 0, time.UTC).Format("2006-01-02")
		resp.UltimoMesDesde = &d
		resp.UltimoMesHasta = &h
	}

	loadDistinct := func(query string) []string {
		rows, err := a.db.Query(ctx, query)
		if err != nil {
			return []string{}
		}
		defer rows.Close()
		out := []string{}
		for rows.Next() {
			var v string
			if err := rows.Scan(&v); err == nil && strings.TrimSpace(v) != "" {
				out = append(out, v)
			}
		}
		return out
	}

	resp.Zonas = loadDistinct("SELECT DISTINCT COALESCE(NULLIF(zona, ''), 'Sin zona') FROM hoteles WHERE activo = true ORDER BY 1")
	resp.Segmentos = loadDistinct("SELECT DISTINCT COALESCE(NULLIF(segmento, ''), 'Hotel') FROM hoteles WHERE activo = true ORDER BY 1")
	resp.Categorias = loadDistinct("SELECT DISTINCT COALESCE(NULLIF(categoria, ''), 'General') FROM items WHERE activo = true ORDER BY 1")

	writeJSON(w, http.StatusOK, resp)
}

// ── GET / PUT /api/bi/config ────────────────────────────────────────────
func (a *App) biGetConfig(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, a.loadBIConfig(r.Context()))
}

func (a *App) biUpdateConfig(w http.ResponseWriter, r *http.Request) {
	var req models.BIConfigMetas
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido.")
		return
	}
	if req.CapacidadDiariaPlanchado <= 0 {
		req.CapacidadDiariaPlanchado = 2500
	}
	if req.CapacidadDiariaSecadora <= 0 {
		req.CapacidadDiariaSecadora = 1800
	}
	if req.CapacidadDiariaKilos <= 0 {
		req.CapacidadDiariaKilos = 3000
	}
	if req.MetaFacturacionMensual < 0 {
		req.MetaFacturacionMensual = 0
	}
	if req.MetaMargenPct <= 0 || req.MetaMargenPct > 100 {
		req.MetaMargenPct = 50
	}
	if req.UmbralRelavadoPct <= 0 {
		req.UmbralRelavadoPct = 5
	}
	if req.UmbralRoturaPct <= 0 {
		req.UmbralRoturaPct = 2
	}
	if req.UmbralConcentracionPct <= 0 {
		req.UmbralConcentracionPct = 50
	}
	if req.SLAObjetivoHoras <= 0 {
		req.SLAObjetivoHoras = 24
	}
	if req.RendimientoPrendasHora < 20 {
		req.RendimientoPrendasHora = 85
	}

	_, err := a.db.Exec(r.Context(), `
		INSERT INTO bi_config_metas (
			id, capacidad_diaria_planchado, capacidad_diaria_secadora, capacidad_diaria_kilos,
			meta_facturacion_mensual, meta_margen_pct, umbral_relavado_pct, umbral_rotura_pct,
			umbral_concentracion_pct, sla_objetivo_horas, rendimiento_prendas_hora, updated_at
		) VALUES (1, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
		ON CONFLICT (id) DO UPDATE SET
			capacidad_diaria_planchado = EXCLUDED.capacidad_diaria_planchado,
			capacidad_diaria_secadora = EXCLUDED.capacidad_diaria_secadora,
			capacidad_diaria_kilos = EXCLUDED.capacidad_diaria_kilos,
			meta_facturacion_mensual = EXCLUDED.meta_facturacion_mensual,
			meta_margen_pct = EXCLUDED.meta_margen_pct,
			umbral_relavado_pct = EXCLUDED.umbral_relavado_pct,
			umbral_rotura_pct = EXCLUDED.umbral_rotura_pct,
			umbral_concentracion_pct = EXCLUDED.umbral_concentracion_pct,
			sla_objetivo_horas = EXCLUDED.sla_objetivo_horas,
			rendimiento_prendas_hora = EXCLUDED.rendimiento_prendas_hora,
			updated_at = NOW()
	`, req.CapacidadDiariaPlanchado, req.CapacidadDiariaSecadora, req.CapacidadDiariaKilos,
		req.MetaFacturacionMensual, req.MetaMargenPct, req.UmbralRelavadoPct, req.UmbralRoturaPct,
		req.UmbralConcentracionPct, req.SLAObjetivoHoras, req.RendimientoPrendasHora)
	if err != nil {
		writeDBError(w, err, "No se pudo guardar la configuración BI.")
		return
	}

	writeJSON(w, http.StatusOK, a.loadBIConfig(r.Context()))
}

// ── POST /api/bi/query — Motor Semántico Ad-Hoc & Pivot ─────────────────
func (a *App) executeBIQuery(ctx context.Context, req models.BIQueryRequest) (*models.BIQueryResponse, error) {
	// Validar dimensiones contra whitelist
	validDims := make([]biDimDef, 0, len(req.Dimensions)+1)
	seenDim := map[string]bool{}
	for _, dID := range req.Dimensions {
		def, ok := findDimDef(dID)
		if !ok {
			return nil, fmt.Errorf("dimensión no permitida: %s", dID)
		}
		if !seenDim[def.ID] {
			seenDim[def.ID] = true
			validDims = append(validDims, def)
		}
	}

	var pivotDef *biDimDef
	if strings.TrimSpace(req.PivotDimension) != "" {
		def, ok := findDimDef(strings.TrimSpace(req.PivotDimension))
		if !ok {
			return nil, fmt.Errorf("dimensión pivot no permitida: %s", req.PivotDimension)
		}
		pivotDef = &def
		if !seenDim[def.ID] {
			seenDim[def.ID] = true
			validDims = append(validDims, def)
		}
	}

	if len(validDims) > 4 {
		return nil, fmt.Errorf("se admiten hasta 4 dimensiones por consulta")
	}

	// Validar métricas contra whitelist
	if len(req.Metrics) == 0 {
		req.Metrics = []string{"facturacion_bruta", "margen_neto", "prendas_totales"}
	}
	validMets := make([]biMetricDef, 0, len(req.Metrics))
	seenMet := map[string]bool{}
	for _, mID := range req.Metrics {
		def, ok := findMetricDef(mID)
		if !ok {
			return nil, fmt.Errorf("métrica no permitida: %s", mID)
		}
		if !seenMet[def.ID] {
			seenMet[def.ID] = true
			validMets = append(validMets, def)
		}
	}

	desde, hasta, antDesde, antHasta, compareMode, err := a.resolveBIDateWindow(ctx, req.FechaDesde, req.FechaHasta, req.Compare)
	if err != nil {
		return nil, err
	}

	limit := req.Limit
	if limit <= 0 || limit > 500 {
		limit = 200
	}

	whereSQL, args := buildBIWhereClause(&desde, &hasta, req.Filters)

	// 1. Consulta principal agrupada
	selectParts := make([]string, 0, len(validDims)+len(validMets))
	groupParts := make([]string, 0, len(validDims))
	dimNames := make([]string, 0, len(validDims))
	metNames := make([]string, 0, len(validMets))

	for _, d := range validDims {
		selectParts = append(selectParts, fmt.Sprintf("%s AS %s", d.SelectExpr, d.ID))
		groupParts = append(groupParts, d.GroupExpr)
		dimNames = append(dimNames, d.ID)
	}
	for _, m := range validMets {
		selectParts = append(selectParts, fmt.Sprintf("%s AS %s", m.SQLExpr, m.ID))
		metNames = append(metNames, m.ID)
	}

	// Ordenamiento seguro contra whitelist
	sortDir := "DESC"
	if strings.EqualFold(req.SortDir, "ASC") {
		sortDir = "ASC"
	}
	orderBy := ""
	if req.SortBy != "" {
		if d, ok := findDimDef(req.SortBy); ok && seenDim[d.ID] {
			orderBy = fmt.Sprintf("%s %s", d.OrderExpr, sortDir)
		} else if m, ok := findMetricDef(req.SortBy); ok && seenMet[m.ID] {
			orderBy = fmt.Sprintf("%s %s", m.ID, sortDir)
		}
	}
	if orderBy == "" {
		if len(validDims) > 0 && validDims[0].Group == "Tiempo" {
			orderBy = validDims[0].OrderExpr + " ASC"
		} else if len(validMets) > 0 {
			orderBy = validMets[0].ID + " DESC"
		}
	}

	query := fmt.Sprintf("SELECT %s FROM vw_bi_produccion_diaria WHERE %s", strings.Join(selectParts, ", "), whereSQL)
	if len(groupParts) > 0 {
		query += " GROUP BY " + strings.Join(groupParts, ", ")
		// Si alguna expresión select de dimensión difiere del group (ej. dia_semana CASE), ya depende funcionalmente de dia_semana en PG
	}
	if orderBy != "" {
		query += " ORDER BY " + orderBy
	}
	query += fmt.Sprintf(" LIMIT %d", limit)

	rows, err := a.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	resultRows := make([]map[string]any, 0)
	for rows.Next() {
		vals, err := rows.Values()
		if err != nil {
			return nil, err
		}
		rowObj := make(map[string]any, len(vals))
		idx := 0
		for _, d := range validDims {
			if vals[idx] == nil {
				rowObj[d.ID] = ""
			} else {
				rowObj[d.ID] = fmt.Sprint(vals[idx])
			}
			idx++
		}
		for _, m := range validMets {
			rowObj[m.ID] = round2(toFloat64(vals[idx]))
			idx++
		}
		resultRows = append(resultRows, rowObj)
	}

	// 2. Totales globales del período actual (sin LIMIT)
	totals, err := a.queryBIMetricTotals(ctx, validMets, &desde, &hasta, req.Filters)
	if err != nil {
		return nil, err
	}

	resp := &models.BIQueryResponse{
		PeriodoActual: [2]string{desde.Format("2006-01-02"), hasta.Format("2006-01-02")},
		Dimensions:    dimNames,
		Metrics:       metNames,
		Rows:          resultRows,
		Totals:        totals,
		RowCount:      len(resultRows),
	}

	// 3. Período de comparación
	if compareMode != "none" {
		prevRange := [2]string{antDesde.Format("2006-01-02"), antHasta.Format("2006-01-02")}
		resp.PeriodoAnterior = &prevRange
		prevTotals, err := a.queryBIMetricTotals(ctx, validMets, &antDesde, &antHasta, req.Filters)
		if err == nil {
			resp.ComparisonTotals = prevTotals
			deltas := make(map[string]*float64, len(validMets))
			for _, m := range validMets {
				deltas[m.ID] = calcDeltaPtr(totals[m.ID], prevTotals[m.ID])
			}
			resp.Deltas = deltas
		}
	}

	// 4. Construcción de Matriz Pivot si se solicitó pivot_dimension + al menos 1 dimensión fila
	if pivotDef != nil && len(req.Dimensions) > 0 {
		rowDim := req.Dimensions[0]
		if rowDim != pivotDef.ID {
			metricKey := validMets[0].ID
			resp.Pivot = buildPivotMatrix(resultRows, rowDim, pivotDef.ID, metricKey)
		}
	}

	return resp, nil
}

func (a *App) queryBIMetricTotals(ctx context.Context, mets []biMetricDef, desde, hasta *time.Time, filters models.BIQueryFilters) (map[string]float64, error) {
	whereSQL, args := buildBIWhereClause(desde, hasta, filters)
	exprs := make([]string, len(mets))
	for i, m := range mets {
		exprs[i] = m.SQLExpr
	}
	q := fmt.Sprintf("SELECT %s FROM vw_bi_produccion_diaria WHERE %s", strings.Join(exprs, ", "), whereSQL)
	rows, err := a.db.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	totals := make(map[string]float64, len(mets))
	if rows.Next() {
		vals, err := rows.Values()
		if err != nil {
			return nil, err
		}
		for i, m := range mets {
			totals[m.ID] = round2(toFloat64(vals[i]))
		}
	}
	return totals, nil
}

func buildPivotMatrix(rows []map[string]any, rowDim, colDim, metricKey string) *models.BIPivotMatrix {
	rowSet := map[string]bool{}
	colSet := map[string]bool{}
	cells := map[string]map[string]float64{}
	rowTotals := map[string]float64{}
	colTotals := map[string]float64{}
	grandTotal := 0.0
	minVal := math.MaxFloat64
	maxVal := -math.MaxFloat64

	for _, r := range rows {
		rk := fmt.Sprint(r[rowDim])
		ck := fmt.Sprint(r[colDim])
		val := toFloat64(r[metricKey])

		rowSet[rk] = true
		colSet[ck] = true
		if cells[rk] == nil {
			cells[rk] = map[string]float64{}
		}
		cells[rk][ck] = round2(cells[rk][ck] + val)
		rowTotals[rk] = round2(rowTotals[rk] + val)
		colTotals[ck] = round2(colTotals[ck] + val)
		grandTotal = round2(grandTotal + val)
		if val < minVal {
			minVal = val
		}
		if val > maxVal {
			maxVal = val
		}
	}

	if minVal == math.MaxFloat64 {
		minVal = 0
		maxVal = 0
	}

	rowKeys := make([]string, 0, len(rowSet))
	for rk := range rowSet {
		rowKeys = append(rowKeys, rk)
	}
	sort.Slice(rowKeys, func(i, j int) bool {
		return rowTotals[rowKeys[i]] > rowTotals[rowKeys[j]]
	})

	colKeys := make([]string, 0, len(colSet))
	for ck := range colSet {
		colKeys = append(colKeys, ck)
	}
	sort.Strings(colKeys)

	return &models.BIPivotMatrix{
		RowDimension: rowDim,
		ColDimension: colDim,
		Metric:       metricKey,
		RowKeys:      rowKeys,
		ColKeys:      colKeys,
		Cells:        cells,
		RowTotals:    rowTotals,
		ColTotals:    colTotals,
		GrandTotal:   grandTotal,
		MinVal:       round2(minVal),
		MaxVal:       round2(maxVal),
	}
}

func toFloat64(v any) float64 {
	switch n := v.(type) {
	case float64:
		return n
	case float32:
		return float64(n)
	case int:
		return float64(n)
	case int32:
		return float64(n)
	case int64:
		return float64(n)
	default:
		if s, err := strconv.ParseFloat(fmt.Sprint(v), 64); err == nil {
			return s
		}
		return 0
	}
}

func (a *App) biQuery(w http.ResponseWriter, r *http.Request) {
	var req models.BIQueryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido para consulta BI.")
		return
	}

	resp, err := a.executeBIQuery(r.Context(), req)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, resp)
}

// ── GET /api/bi/executive — Tablero Ejecutivo Unificado (100% Datos Reales) ──
func (a *App) biExecutive(w http.ResponseWriter, r *http.Request) {
	ctx := r.Context()
	q := r.URL.Query()
	filters := parseBIFiltersFromQuery(r)
	desde, hasta, antDesde, antHasta, compareMode, err := a.resolveBIDateWindow(ctx, q.Get("fecha_desde"), q.Get("fecha_hasta"), q.Get("compare"))
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	granularidad := strings.ToLower(strings.TrimSpace(q.Get("periodo")))
	switch granularidad {
	case "semanal", "weekly":
		granularidad = "semanal"
	case "mensual", "monthly":
		granularidad = "mensual"
	default:
		granularidad = "diario"
	}

	cfg := a.loadBIConfig(ctx)

	queryExecKPIs := func(d, h time.Time) (models.BIExecutiveKPIs, error) {
		var k models.BIExecutiveKPIs
		whereSQL, args := buildBIWhereClause(&d, &h, filters)
		err := a.db.QueryRow(ctx, `
			SELECT
				COALESCE(SUM(facturacion_bruta), 0)::float8,
				COALESCE(SUM(costo_total), 0)::float8,
				COALESCE(SUM(margen_neto), 0)::float8,
				COALESCE(SUM(cantidad_total), 0)::int,
				COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
				COALESCE(SUM(cantidad_relavado), 0)::int,
				COALESCE(SUM(cantidad_rota), 0)::int,
				COALESCE(SUM(kilos_estimados), 0)::float8,
				COUNT(DISTINCT hotel_id)::int,
				COUNT(DISTINCT fecha)::int
			FROM vw_bi_produccion_diaria
			WHERE `+whereSQL, args...).Scan(
			&k.FacturacionBruta,
			&k.CostoTotal,
			&k.MargenNeto,
			&k.PrendasTotales,
			&k.PrendasFacturables,
			&k.PrendasRelavado,
			&k.PrendasRotas,
			&k.KilosEstimados,
			&k.HotelesActivos,
			&k.DiasConActividad,
		)
		if err != nil {
			return k, err
		}
		if k.FacturacionBruta > 0 {
			k.MargenPct = round1((k.MargenNeto / k.FacturacionBruta) * 100.0)
		}
		if k.PrendasTotales > 0 {
			k.TasaRelavadoPct = round1((float64(k.PrendasRelavado) / float64(k.PrendasTotales)) * 100.0)
			k.TasaRoturaPct = round1((float64(k.PrendasRotas) / float64(k.PrendasTotales)) * 100.0)
		}
		k.KilosEstimados = round1(k.KilosEstimados)
		k.FacturacionBruta = round2(k.FacturacionBruta)
		k.CostoTotal = round2(k.CostoTotal)
		k.MargenNeto = round2(k.MargenNeto)

		if k.DiasConActividad > 0 {
			k.PromedioDiarioPrendas = round1(float64(k.PrendasTotales) / float64(k.DiasConActividad))
			capTotal := float64(cfg.CapacidadDiariaPlanchado + cfg.CapacidadDiariaSecadora)
			if capTotal > 0 {
				k.UtilizacionPlantaPct = round1((k.PromedioDiarioPrendas / capTotal) * 100.0)
			}
		}
		return k, nil
	}

	kpisActual, err := queryExecKPIs(desde, hasta)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "Error calculando KPIs ejecutivos.")
		return
	}
	_ = a.db.QueryRow(ctx, "SELECT COUNT(*)::int FROM hoteles WHERE activo = true").Scan(&kpisActual.HotelesCartera)

	var kpisPrev models.BIExecutiveKPIs
	if compareMode != "none" {
		kpisPrev, _ = queryExecKPIs(antDesde, antHasta)
		kpisPrev.HotelesCartera = kpisActual.HotelesCartera
	}

	deltas := map[string]*float64{
		"facturacion_bruta": calcDeltaPtr(kpisActual.FacturacionBruta, kpisPrev.FacturacionBruta),
		"margen_neto":       calcDeltaPtr(kpisActual.MargenNeto, kpisPrev.MargenNeto),
		"prendas_totales":   calcDeltaPtr(float64(kpisActual.PrendasTotales), float64(kpisPrev.PrendasTotales)),
		"kilos_estimados":   calcDeltaPtr(kpisActual.KilosEstimados, kpisPrev.KilosEstimados),
		"tasa_relavado_pct": calcDeltaPtr(kpisActual.TasaRelavadoPct, kpisPrev.TasaRelavadoPct),
		"tasa_rotura_pct":   calcDeltaPtr(kpisActual.TasaRoturaPct, kpisPrev.TasaRoturaPct),
	}

	// Serie temporal actual + período anterior superpuesto por índice de bucket
	bucketExpr := "to_char(fecha, 'YYYY-MM-DD')"
	if granularidad == "semanal" {
		bucketExpr = "semana"
	} else if granularidad == "mensual" {
		bucketExpr = "mes"
	}

	loadTrend := func(d, h time.Time) []models.BITrendPoint {
		whereSQL, args := buildBIWhereClause(&d, &h, filters)
		rows, err := a.db.Query(ctx, fmt.Sprintf(`
			SELECT
				%s AS bucket,
				COALESCE(SUM(facturacion_bruta), 0)::float8,
				COALESCE(SUM(margen_neto), 0)::float8,
				COALESCE(SUM(cantidad_total), 0)::int,
				COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
				COALESCE(SUM(cantidad_relavado), 0)::int,
				COALESCE(SUM(cantidad_rota), 0)::int,
				COALESCE(SUM(kilos_estimados), 0)::float8
			FROM vw_bi_produccion_diaria
			WHERE %s
			GROUP BY bucket
			ORDER BY bucket ASC
		`, bucketExpr, whereSQL), args...)
		if err != nil {
			return []models.BITrendPoint{}
		}
		defer rows.Close()
		out := []models.BITrendPoint{}
		for rows.Next() {
			var p models.BITrendPoint
			if err := rows.Scan(&p.Bucket, &p.Facturacion, &p.MargenNeto, &p.PrendasTotales, &p.PrendasLimpias, &p.PrendasRelavado, &p.PrendasRotas, &p.KilosEstimados); err == nil {
				p.Label = p.Bucket
				p.Facturacion = round2(p.Facturacion)
				p.MargenNeto = round2(p.MargenNeto)
				p.KilosEstimados = round1(p.KilosEstimados)
				out = append(out, p)
			}
		}
		return out
	}

	tendencia := loadTrend(desde, hasta)
	if compareMode != "none" {
		prevTrend := loadTrend(antDesde, antHasta)
		for i := range tendencia {
			if i < len(prevTrend) {
				tendencia[i].FacturacionPrev = prevTrend[i].Facturacion
				tendencia[i].MargenNetoPrev = prevTrend[i].MargenNeto
				tendencia[i].PrendasTotalesPrev = prevTrend[i].PrendasTotales
			}
		}
	}

	// Sparklines REALES derivados de la serie temporal del período
	sparkFact := make([]float64, 0, len(tendencia))
	sparkMargen := make([]float64, 0, len(tendencia))
	sparkPrendas := make([]float64, 0, len(tendencia))
	sparkRelav := make([]float64, 0, len(tendencia))
	for _, p := range tendencia {
		sparkFact = append(sparkFact, p.Facturacion)
		sparkMargen = append(sparkMargen, p.MargenNeto)
		sparkPrendas = append(sparkPrendas, float64(p.PrendasTotales))
		sparkRelav = append(sparkRelav, float64(p.PrendasRelavado))
	}

	// Top Hoteles (con rentabilidad y relavado)
	whereAct, argsAct := buildBIWhereClause(&desde, &hasta, filters)
	topHoteles := []models.BIHotelSummaryRow{}
	if hRows, err := a.db.Query(ctx, `
		SELECT
			hotel_id, hotel_nombre, hotel_zona, hotel_segmento,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(CASE WHEN se_factura THEN cantidad_limpia ELSE 0 END), 0)::int,
			COALESCE(SUM(cantidad_relavado), 0)::int,
			COALESCE(SUM(cantidad_rota), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(costo_total), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereAct+`
		GROUP BY hotel_id, hotel_nombre, hotel_zona, hotel_segmento
		ORDER BY SUM(facturacion_bruta) DESC, SUM(cantidad_total) DESC
		LIMIT 25
	`, argsAct...); err == nil {
		defer hRows.Close()
		for hRows.Next() {
			var hr models.BIHotelSummaryRow
			if err := hRows.Scan(&hr.HotelID, &hr.Hotel, &hr.Zona, &hr.Segmento, &hr.PrendasTotales, &hr.PrendasLimpias, &hr.PrendasRelavado, &hr.PrendasRotas, &hr.KilosEstimados, &hr.Facturacion, &hr.CostoTotal, &hr.MargenNeto); err == nil {
				hr.KilosEstimados = round1(hr.KilosEstimados)
				hr.Facturacion = round2(hr.Facturacion)
				hr.CostoTotal = round2(hr.CostoTotal)
				hr.MargenNeto = round2(hr.MargenNeto)
				if hr.Facturacion > 0 {
					hr.MargenPct = round1((hr.MargenNeto / hr.Facturacion) * 100.0)
				}
				if hr.PrendasTotales > 0 {
					hr.TasaRelavadoPct = round1((float64(hr.PrendasRelavado) / float64(hr.PrendasTotales)) * 100.0)
				}
				if kpisActual.FacturacionBruta > 0 {
					hr.CuotaFactPct = round1((hr.Facturacion / kpisActual.FacturacionBruta) * 100.0)
				}
				topHoteles = append(topHoteles, hr)
			}
		}
	}

	// Mix por Sector de Planta
	sectores := []models.BISectorSummary{}
	if sRows, err := a.db.Query(ctx, `
		SELECT
			item_sector,
			COALESCE(SUM(cantidad_total), 0)::int,
			COALESCE(SUM(kilos_estimados), 0)::float8,
			COALESCE(SUM(facturacion_bruta), 0)::float8,
			COALESCE(SUM(margen_neto), 0)::float8
		FROM vw_bi_produccion_diaria
		WHERE `+whereAct+`
		GROUP BY item_sector
		ORDER BY SUM(cantidad_total) DESC
	`, argsAct...); err == nil {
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
				if kpisActual.PrendasTotales > 0 {
					sr.ParticipacionPct = round1((float64(sr.PrendasTotales) / float64(kpisActual.PrendasTotales)) * 100.0)
				}
				sectores = append(sectores, sr)
			}
		}
	}

	// Top Prendas (en SQL, eliminando la descarga de registros crudos en frontend)
	topItems := []models.BIItemSummaryRow{}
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
		WHERE `+whereAct+`
		GROUP BY item_id, item_nombre, item_sector, item_categoria
		ORDER BY SUM(facturacion_bruta) DESC, SUM(cantidad_total) DESC
		LIMIT 12
	`, argsAct...); err == nil {
		defer iRows.Close()
		for iRows.Next() {
			var ir models.BIItemSummaryRow
			if err := iRows.Scan(&ir.ItemID, &ir.Nombre, &ir.Sector, &ir.Categoria, &ir.PrendasTotales, &ir.PrendasRelavado, &ir.KilosEstimados, &ir.Facturacion, &ir.CostoTotal, &ir.MargenNeto); err == nil {
				ir.KilosEstimados = round1(ir.KilosEstimados)
				ir.Facturacion = round2(ir.Facturacion)
				ir.CostoTotal = round2(ir.CostoTotal)
				ir.MargenNeto = round2(ir.MargenNeto)
				if ir.Facturacion > 0 {
					ir.MargenPct = round1((ir.MargenNeto / ir.Facturacion) * 100.0)
				}
				if kpisActual.PrendasTotales > 0 {
					ir.ParticipacionPct = round1((float64(ir.PrendasTotales) / float64(kpisActual.PrendasTotales)) * 100.0)
				}
				topItems = append(topItems, ir)
			}
		}
	}

	// Resumen Real de SLA y Logística (sin constantes hardcodeadas)
	sla := a.querySLASummary(ctx, desde, hasta, filters.HotelIDs, cfg.SLAObjetivoHoras)

	// Insights Ejecutivos Reales (deterministas sobre los datos reales del período)
	insights := a.buildRealExecutiveInsights(ctx, kpisActual, kpisPrev, deltas, topHoteles, topItems, sla, cfg)

	writeJSON(w, http.StatusOK, models.BIExecutiveResponse{
		FechaDesde:    desde.Format("2006-01-02"),
		FechaHasta:    hasta.Format("2006-01-02"),
		AnteriorDesde: antDesde.Format("2006-01-02"),
		AnteriorHasta: antHasta.Format("2006-01-02"),
		CompareMode:   compareMode,
		Granularidad:  granularidad,
		KPIs:          kpisActual,
		KPIsAnterior:  kpisPrev,
		Deltas:        deltas,
		Sparklines: map[string][]float64{
			"facturacion": sparkFact,
			"margen":      sparkMargen,
			"prendas":     sparkPrendas,
			"relavado":    sparkRelav,
		},
		SLA:        sla,
		Tendencia:  tendencia,
		TopHoteles: topHoteles,
		Sectores:   sectores,
		TopItems:   topItems,
		Insights:   insights,
		Config:     cfg,
	})
}

func (a *App) querySLASummary(ctx context.Context, desde, hasta time.Time, hotelIDs []int, slaObjetivo float64) models.BISLASummary {
	var s models.BISLASummary
	args := []any{desde.Format("2006-01-02"), hasta.Format("2006-01-02"), slaObjetivo}
	hotelFilter := ""
	if len(hotelIDs) > 0 {
		hotelFilter = " AND hotel_id = ANY($4)"
		args = append(args, hotelIDs)
	}

	var dentroSLA int
	_ = a.db.QueryRow(ctx, `
		SELECT
			COUNT(*)::int,
			COUNT(*) FILTER (WHERE estado_conciliacion <> 'entregado' AND estado_envio <> 'entregado')::int,
			COUNT(*) FILTER (WHERE estado_conciliacion IN ('validado_ok', 'validado_con_diferencia', 'entregado'))::int,
			COUNT(*) FILTER (WHERE estado_conciliacion = 'validado_con_diferencia' OR diferencia_prendas <> 0)::int,
			COALESCE(AVG(horas_ciclo_total) FILTER (WHERE horas_ciclo_total IS NOT NULL), 0)::float8,
			COUNT(*) FILTER (WHERE horas_ciclo_total IS NOT NULL)::int,
			COUNT(*) FILTER (WHERE horas_ciclo_total IS NOT NULL AND horas_ciclo_total <= $3)::int
		FROM vw_bi_logistica_sla
		WHERE fecha >= $1::date AND fecha <= $2::date`+hotelFilter, args...).Scan(
		&s.TotalRemitos,
		&s.RemitosActivos,
		&s.RemitosConciliados,
		&s.RemitosConDiferencia,
		&s.LeadTimePromedioHs,
		&s.CiclosMedidos,
		&dentroSLA,
	)

	s.LeadTimePromedioHs = round1(s.LeadTimePromedioHs)
	if s.RemitosConciliados > 0 {
		s.ExactitudPct = round1((float64(s.RemitosConciliados-s.RemitosConDiferencia) / float64(s.RemitosConciliados)) * 100.0)
	}
	if s.CiclosMedidos > 0 {
		s.CumplimientoSLAPct = round1((float64(dentroSLA) / float64(s.CiclosMedidos)) * 100.0)
	}
	return s
}

func (a *App) buildRealExecutiveInsights(
	ctx context.Context,
	curr, prev models.BIExecutiveKPIs,
	deltas map[string]*float64,
	topHoteles []models.BIHotelSummaryRow,
	topItems []models.BIItemSummaryRow,
	sla models.BISLASummary,
	cfg models.BIConfigMetas,
) []models.BIExecutiveInsight {
	insights := []models.BIExecutiveInsight{}

	if curr.PrendasTotales == 0 {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "sin-datos-periodo",
			Severity: "info",
			Category: "Cobertura",
			Title:    "Sin actividad registrada en el rango seleccionado",
			Detail:   "No hay registros de producción cargados para estas fechas. Usá el botón 'Último mes con datos' o 'Histórico' para explorar períodos activos.",
		})
		return insights
	}

	// 1. Insight de variación de facturación vs período anterior
	if dFact := deltas["facturacion_bruta"]; dFact != nil {
		sev := "positive"
		verb := "creció"
		if *dFact < 0 {
			sev = "warning"
			verb = "cayó"
		}
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "delta-facturacion",
			Severity: sev,
			Category: "Crecimiento",
			Title:    fmt.Sprintf("La facturación %s %+.1f%% frente al período anterior", verb, *dFact),
			Detail:   fmt.Sprintf("Se registraron $ %.0f ARS con un margen neto promedio de %.1f%% (objetivo: %.0f%%).", curr.FacturacionBruta, curr.MargenPct, cfg.MetaMargenPct),
			Metric:   fmt.Sprintf("%+.1f%%", *dFact),
		})
	}

	// 2. Insight de concentración comercial
	if len(topHoteles) > 0 && topHoteles[0].CuotaFactPct >= cfg.UmbralConcentracionPct {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "concentracion-lider",
			Severity: "warning",
			Category: "Riesgo Comercial",
			Title:    fmt.Sprintf("%s concentra el %.1f%% de la facturación", topHoteles[0].Hotel, topHoteles[0].CuotaFactPct),
			Detail:   fmt.Sprintf("Supera el umbral configurado de %.0f%%. Conviene expandir volumen en clientes de clase B/C para reducir dependencia.", cfg.UmbralConcentracionPct),
			Metric:   fmt.Sprintf("%.1f%%", topHoteles[0].CuotaFactPct),
		})
	}

	// 3. Insight de calidad (relavado o roturas)
	if curr.TasaRelavadoPct > cfg.UmbralRelavadoPct {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "calidad-relavado",
			Severity: "danger",
			Category: "Calidad",
			Title:    fmt.Sprintf("Tasa de relavado en %.1f%% (umbral %.1f%%)", curr.TasaRelavadoPct, cfg.UmbralRelavadoPct),
			Detail:   fmt.Sprintf("Se reprocesaron %d prendas en el período, erosionando el margen directo por doble consumo de químicos y energía.", curr.PrendasRelavado),
			Metric:   fmt.Sprintf("%.1f%%", curr.TasaRelavadoPct),
		})
	} else if curr.PrendasRelavado > 0 || curr.PrendasRotas > 0 {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "calidad-ok",
			Severity: "positive",
			Category: "Calidad",
			Title:    fmt.Sprintf("Calidad bajo control: %.1f%% relavado y %.1f%% roturas", curr.TasaRelavadoPct, curr.TasaRoturaPct),
			Detail:   fmt.Sprintf("Total reprocesado: %d prendas relavadas y %d bajas sobre %d prendas totales.", curr.PrendasRelavado, curr.PrendasRotas, curr.PrendasTotales),
			Metric:   fmt.Sprintf("%.1f%%", curr.TasaRelavadoPct),
		})
	}

	// 4. Prendas activas sin tarifa
	var sinPrecio int
	_ = a.db.QueryRow(ctx, "SELECT COUNT(*)::int FROM items WHERE activo = true AND se_factura = true AND (precio_unitario IS NULL OR precio_unitario <= 0)").Scan(&sinPrecio)
	if sinPrecio > 0 {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "tarifario-incompleto",
			Severity: "warning",
			Category: "Tarifario",
			Title:    fmt.Sprintf("%d prenda(s) activa(s) facturable(s) sin precio", sinPrecio),
			Detail:   "Las unidades cargadas de estas prendas no suman a la facturación ni al margen. Completá sus tarifas y costos en Catálogos.",
			Metric:   fmt.Sprintf("%d ítems", sinPrecio),
		})
	}

	// 5. Prenda estrella por margen
	if len(topItems) > 0 && topItems[0].Facturacion > 0 {
		insights = append(insights, models.BIExecutiveInsight{
			ID:       "prenda-estrella",
			Severity: "info",
			Category: "Mix de Producto",
			Title:    fmt.Sprintf("%s lidera ingresos con %.1f%% del volumen", topItems[0].Nombre, topItems[0].ParticipacionPct),
			Detail:   fmt.Sprintf("Generó $ %.0f ARS con un margen neto de %.1f%% (sector %s).", topItems[0].Facturacion, topItems[0].MargenPct, topItems[0].Sector),
			Metric:   fmt.Sprintf("%.1f%% mg", topItems[0].MargenPct),
		})
	}

	_ = prev
	_ = sla
	return insights
}
