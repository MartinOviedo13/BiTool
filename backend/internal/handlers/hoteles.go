package handlers

import (
	"encoding/json"
	"net/http"
	"strings"

	"lavadero-bi/backend/internal/models"
)

type hotelPayload struct {
	Nombre           *string `json:"nombre"`
	Activo           *bool   `json:"activo"`
	TelefonoWhatsApp *string `json:"telefono_whatsapp"`
	WhatsAppActivo   *bool   `json:"whatsapp_activo"`
	Zona             *string `json:"zona"`
	Segmento         *string `json:"segmento"`
	Estrellas        *int    `json:"estrellas"`
	Habitaciones     *int    `json:"habitaciones"`
}

func (a *App) listHoteles(w http.ResponseWriter, r *http.Request) {
	rows, err := a.db.Query(r.Context(), `
		SELECT
			id, nombre, activo, telefono_whatsapp, COALESCE(whatsapp_activo, true),
			COALESCE(NULLIF(zona, ''), 'Sin zona'),
			COALESCE(NULLIF(segmento, ''), 'Hotel'),
			estrellas, habitaciones
		FROM hoteles
		ORDER BY nombre
	`)
	if err != nil {
		writeDBError(w, err, "No se pudieron listar los hoteles.")
		return
	}
	defer rows.Close()

	hoteles := []models.Hotel{}
	for rows.Next() {
		var hotel models.Hotel
		if err := rows.Scan(
			&hotel.ID, &hotel.Nombre, &hotel.Activo, &hotel.TelefonoWhatsApp, &hotel.WhatsAppActivo,
			&hotel.Zona, &hotel.Segmento, &hotel.Estrellas, &hotel.Habitaciones,
		); err != nil {
			writeDBError(w, err, "No se pudo leer un hotel.")
			return
		}
		hoteles = append(hoteles, hotel)
	}

	writeJSON(w, http.StatusOK, hoteles)
}

func (a *App) createHotel(w http.ResponseWriter, r *http.Request) {
	var payload hotelPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "JSON invalido.")
		return
	}

	nombre := cleanRequiredString(payload.Nombre)
	if nombre == "" {
		writeError(w, http.StatusBadRequest, "El nombre es obligatorio.")
		return
	}

	activo := true
	if payload.Activo != nil {
		activo = *payload.Activo
	}

	whatsappActivo := true
	if payload.WhatsAppActivo != nil {
		whatsappActivo = *payload.WhatsAppActivo
	}

	var telefono *string
	if payload.TelefonoWhatsApp != nil {
		t := strings.TrimSpace(*payload.TelefonoWhatsApp)
		if t != "" {
			telefono = &t
		}
	}

	zona := "Sin zona"
	if payload.Zona != nil && strings.TrimSpace(*payload.Zona) != "" {
		zona = strings.TrimSpace(*payload.Zona)
	}
	segmento := "Hotel"
	if payload.Segmento != nil && strings.TrimSpace(*payload.Segmento) != "" {
		segmento = strings.TrimSpace(*payload.Segmento)
	}

	var hotel models.Hotel
	err := a.db.QueryRow(r.Context(), `
		INSERT INTO hoteles (nombre, activo, telefono_whatsapp, whatsapp_activo, zona, segmento, estrellas, habitaciones)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		RETURNING id, nombre, activo, telefono_whatsapp, whatsapp_activo, zona, segmento, estrellas, habitaciones
	`, nombre, activo, telefono, whatsappActivo, zona, segmento, payload.Estrellas, payload.Habitaciones).Scan(
		&hotel.ID, &hotel.Nombre, &hotel.Activo, &hotel.TelefonoWhatsApp, &hotel.WhatsAppActivo,
		&hotel.Zona, &hotel.Segmento, &hotel.Estrellas, &hotel.Habitaciones,
	)
	if err != nil {
		writeDBError(w, err, "Hotel no encontrado.")
		return
	}

	writeJSON(w, http.StatusCreated, hotel)
}

func (a *App) updateHotel(w http.ResponseWriter, r *http.Request) {
	id, err := parseID(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, "ID invalido.")
		return
	}

	var payload hotelPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeError(w, http.StatusBadRequest, "JSON invalido.")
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

	var telefono *string
	if payload.TelefonoWhatsApp != nil {
		t := strings.TrimSpace(*payload.TelefonoWhatsApp)
		telefono = &t
	}

	var zona *string
	if payload.Zona != nil && strings.TrimSpace(*payload.Zona) != "" {
		z := strings.TrimSpace(*payload.Zona)
		zona = &z
	}
	var segmento *string
	if payload.Segmento != nil && strings.TrimSpace(*payload.Segmento) != "" {
		s := strings.TrimSpace(*payload.Segmento)
		segmento = &s
	}

	var hotel models.Hotel
	err = a.db.QueryRow(r.Context(), `
		UPDATE hoteles
		SET
			nombre = COALESCE($2, nombre),
			activo = COALESCE($3, activo),
			telefono_whatsapp = CASE WHEN $4::boolean THEN $5 ELSE telefono_whatsapp END,
			whatsapp_activo = COALESCE($6, whatsapp_activo),
			zona = COALESCE($7, zona),
			segmento = COALESCE($8, segmento),
			estrellas = COALESCE($9, estrellas),
			habitaciones = COALESCE($10, habitaciones),
			updated_at = now()
		WHERE id = $1
		RETURNING id, nombre, activo, telefono_whatsapp, whatsapp_activo, zona, segmento, estrellas, habitaciones
	`, id, nombre, payload.Activo, payload.TelefonoWhatsApp != nil, telefono, payload.WhatsAppActivo,
		zona, segmento, payload.Estrellas, payload.Habitaciones).
		Scan(&hotel.ID, &hotel.Nombre, &hotel.Activo, &hotel.TelefonoWhatsApp, &hotel.WhatsAppActivo,
			&hotel.Zona, &hotel.Segmento, &hotel.Estrellas, &hotel.Habitaciones)
	if err != nil {
		writeDBError(w, err, "Hotel no encontrado.")
		return
	}

	writeJSON(w, http.StatusOK, hotel)
}

func cleanRequiredString(value *string) string {
	if value == nil {
		return ""
	}
	return strings.TrimSpace(*value)
}
