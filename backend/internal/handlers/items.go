package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"lavadero-bi/backend/internal/models"
)

type itemPayload struct {
	Nombre         *string  `json:"nombre"`
	PrecioUnitario *float64 `json:"precio_unitario"`
	CostoQuimico   *float64 `json:"costo_quimico"`
	CostoEnergia   *float64 `json:"costo_energia"`
	CostoManoObra  *float64 `json:"costo_mano_obra"`
	SeFactura      *bool    `json:"se_factura"`
	Sector         *string  `json:"sector"`
	Categoria      *string  `json:"categoria"`
	PesoKg         *float64 `json:"peso_kg"`
	Activo         *bool    `json:"activo"`
	VigenteDesde   *string  `json:"vigente_desde"`
}

func (a *App) listItems(w http.ResponseWriter, r *http.Request) {
	all := r.URL.Query().Get("all") == "true"
	query := `
		SELECT
			id, nombre, precio_unitario,
			COALESCE(costo_quimico, 0)::float8,
			COALESCE(costo_energia, 0)::float8,
			COALESCE(costo_mano_obra, 0)::float8,
			se_factura, sector,
			COALESCE(NULLIF(categoria, ''), 'General'),
			COALESCE(peso_kg, 0.650)::float8,
			activo
		FROM items
		WHERE ($1::bool = true OR activo = true)
		ORDER BY CASE WHEN sector = 'planchado' THEN 1 ELSE 2 END, id
	`
	rows, err := a.db.Query(r.Context(), query, all)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "No se pudieron listar los items.")
		return
	}
	defer rows.Close()

	items := []models.Item{}
	for rows.Next() {
		var item models.Item
		var cq, ce, cm, pk float64
		if err := rows.Scan(
			&item.ID, &item.Nombre, &item.PrecioUnitario,
			&cq, &ce, &cm,
			&item.SeFactura, &item.Sector,
			&item.Categoria, &pk, &item.Activo,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "No se pudo leer un item.")
			return
		}
		item.CostoQuimico = &cq
		item.CostoEnergia = &ce
		item.CostoManoObra = &cm
		item.PesoKg = &pk
		items = append(items, item)
	}

	writeJSON(w, http.StatusOK, items)
}

func (a *App) createItem(w http.ResponseWriter, r *http.Request) {
	var payload itemPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "JSON invalido.")
		return
	}

	nombre := cleanRequiredString(payload.Nombre)
	if nombre == "" {
		writeError(w, http.StatusBadRequest, "El nombre es obligatorio.")
		return
	}
	if payload.PrecioUnitario != nil && *payload.PrecioUnitario < 0 {
		writeError(w, http.StatusBadRequest, "El precio no puede ser negativo.")
		return
	}
	if (payload.CostoQuimico != nil && *payload.CostoQuimico < 0) ||
		(payload.CostoEnergia != nil && *payload.CostoEnergia < 0) ||
		(payload.CostoManoObra != nil && *payload.CostoManoObra < 0) ||
		(payload.PesoKg != nil && *payload.PesoKg < 0) {
		writeError(w, http.StatusBadRequest, "Costos y peso no pueden ser negativos.")
		return
	}

	seFactura := true
	if payload.SeFactura != nil {
		seFactura = *payload.SeFactura
	}

	sector := "planchado"
	if payload.Sector != nil && (*payload.Sector == "planchado" || *payload.Sector == "secadora") {
		sector = *payload.Sector
	}

	categoria := "General"
	if payload.Categoria != nil && strings.TrimSpace(*payload.Categoria) != "" {
		categoria = strings.TrimSpace(*payload.Categoria)
	}

	pesoKg := 0.650
	if payload.PesoKg != nil {
		pesoKg = *payload.PesoKg
	}

	costoQ, costoE, costoM := 0.0, 0.0, 0.0
	if payload.CostoQuimico != nil {
		costoQ = *payload.CostoQuimico
	}
	if payload.CostoEnergia != nil {
		costoE = *payload.CostoEnergia
	}
	if payload.CostoManoObra != nil {
		costoM = *payload.CostoManoObra
	}

	activo := true
	if payload.Activo != nil {
		activo = *payload.Activo
	}

	var item models.Item
	var cq, ce, cm, pk float64
	err := a.db.QueryRow(r.Context(), `
		INSERT INTO items (nombre, precio_unitario, costo_quimico, costo_energia, costo_mano_obra, se_factura, sector, categoria, peso_kg, activo)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		RETURNING id, nombre, precio_unitario, costo_quimico::float8, costo_energia::float8, costo_mano_obra::float8, se_factura, sector, categoria, peso_kg::float8, activo
	`, nombre, payload.PrecioUnitario, costoQ, costoE, costoM, seFactura, sector, categoria, pesoKg, activo).Scan(
		&item.ID,
		&item.Nombre,
		&item.PrecioUnitario,
		&cq, &ce, &cm,
		&item.SeFactura,
		&item.Sector,
		&item.Categoria,
		&pk,
		&item.Activo,
	)
	if err != nil {
		writeDBError(w, err, "Item no encontrado.")
		return
	}
	item.CostoQuimico = &cq
	item.CostoEnergia = &ce
	item.CostoManoObra = &cm
	item.PesoKg = &pk

	// Registrar snapshot inicial en historial de tarifas
	_, _ = a.db.Exec(r.Context(), `
		INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
		VALUES ($1, DATE '2020-01-01', $2, $3, $4, $5)
		ON CONFLICT (item_id, vigente_desde) DO UPDATE
		SET precio_unitario = EXCLUDED.precio_unitario,
			costo_quimico = EXCLUDED.costo_quimico,
			costo_energia = EXCLUDED.costo_energia,
			costo_mano_obra = EXCLUDED.costo_mano_obra
	`, item.ID, item.PrecioUnitario, cq, ce, cm)

	writeJSON(w, http.StatusCreated, item)
}

func (a *App) updateItem(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "ID invalido.")
		return
	}

	var payload itemPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "JSON invalido.")
		return
	}
	if payload.PrecioUnitario != nil && *payload.PrecioUnitario < 0 {
		writeError(w, http.StatusBadRequest, "El precio no puede ser negativo.")
		return
	}
	if (payload.CostoQuimico != nil && *payload.CostoQuimico < 0) ||
		(payload.CostoEnergia != nil && *payload.CostoEnergia < 0) ||
		(payload.CostoManoObra != nil && *payload.CostoManoObra < 0) ||
		(payload.PesoKg != nil && *payload.PesoKg < 0) {
		writeError(w, http.StatusBadRequest, "Costos y peso no pueden ser negativos.")
		return
	}

	var nombre *string
	if payload.Nombre != nil {
		clean := cleanRequiredString(payload.Nombre)
		if clean == "" {
			writeError(w, http.StatusBadRequest, "El nombre no puede estar vacio.")
			return
		}
		nombre = &clean
	}

	var sector *string
	if payload.Sector != nil && (*payload.Sector == "planchado" || *payload.Sector == "secadora") {
		sector = payload.Sector
	}

	var categoria *string
	if payload.Categoria != nil && strings.TrimSpace(*payload.Categoria) != "" {
		c := strings.TrimSpace(*payload.Categoria)
		categoria = &c
	}

	var item models.Item
	var cq, ce, cm, pk float64
	err = a.db.QueryRow(r.Context(), `
		UPDATE items
		SET
			nombre = COALESCE($2, nombre),
			precio_unitario = COALESCE($3, precio_unitario),
			costo_quimico = COALESCE($4, costo_quimico),
			costo_energia = COALESCE($5, costo_energia),
			costo_mano_obra = COALESCE($6, costo_mano_obra),
			se_factura = COALESCE($7, se_factura),
			sector = COALESCE($8, sector),
			categoria = COALESCE($9, categoria),
			peso_kg = COALESCE($10, peso_kg),
			activo = COALESCE($11, activo),
			updated_at = now()
		WHERE id = $1
		RETURNING id, nombre, precio_unitario, costo_quimico::float8, costo_energia::float8, costo_mano_obra::float8, se_factura, sector, categoria, peso_kg::float8, activo
	`, id, nombre, payload.PrecioUnitario, payload.CostoQuimico, payload.CostoEnergia, payload.CostoManoObra,
		payload.SeFactura, sector, categoria, payload.PesoKg, payload.Activo).Scan(
		&item.ID,
		&item.Nombre,
		&item.PrecioUnitario,
		&cq, &ce, &cm,
		&item.SeFactura,
		&item.Sector,
		&item.Categoria,
		&pk,
		&item.Activo,
	)
	if err != nil {
		writeDBError(w, err, "Item no encontrado.")
		return
	}
	item.CostoQuimico = &cq
	item.CostoEnergia = &ce
	item.CostoManoObra = &cm
	item.PesoKg = &pk

	// Si se modificaron precio o costos, guardar snapshot versionado para preservar la historia BI
	if payload.PrecioUnitario != nil || payload.CostoQuimico != nil || payload.CostoEnergia != nil || payload.CostoManoObra != nil {
		if payload.VigenteDesde != nil && strings.TrimSpace(*payload.VigenteDesde) != "" {
			_, _ = a.db.Exec(r.Context(), `
				INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
				VALUES ($1, $2::date, $3, $4, $5, $6)
				ON CONFLICT (item_id, vigente_desde) DO UPDATE
				SET precio_unitario = EXCLUDED.precio_unitario,
					costo_quimico = EXCLUDED.costo_quimico,
					costo_energia = EXCLUDED.costo_energia,
					costo_mano_obra = EXCLUDED.costo_mano_obra
			`, item.ID, strings.TrimSpace(*payload.VigenteDesde), item.PrecioUnitario, cq, ce, cm)
		} else {
			// Si el historial base aún no tenía precio (ej. ítem recién tarifado por primera vez), actualizar también el base 2020-01-01
			_, _ = a.db.Exec(r.Context(), `
				UPDATE item_tarifas_historial
				SET precio_unitario = COALESCE(precio_unitario, $2),
					costo_quimico = CASE WHEN costo_quimico = 0 THEN $3 ELSE costo_quimico END,
					costo_energia = CASE WHEN costo_energia = 0 THEN $4 ELSE costo_energia END,
					costo_mano_obra = CASE WHEN costo_mano_obra = 0 THEN $5 ELSE costo_mano_obra END
				WHERE item_id = $1 AND vigente_desde = DATE '2020-01-01'
			`, item.ID, item.PrecioUnitario, cq, ce, cm)

			_, _ = a.db.Exec(r.Context(), `
				INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
				VALUES ($1, CURRENT_DATE, $2, $3, $4, $5)
				ON CONFLICT (item_id, vigente_desde) DO UPDATE
				SET precio_unitario = EXCLUDED.precio_unitario,
					costo_quimico = EXCLUDED.costo_quimico,
					costo_energia = EXCLUDED.costo_energia,
					costo_mano_obra = EXCLUDED.costo_mano_obra
			`, item.ID, item.PrecioUnitario, cq, ce, cm)
		}
	}

	writeJSON(w, http.StatusOK, item)
}
