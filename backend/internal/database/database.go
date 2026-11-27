package database

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func Open(ctx context.Context, databaseURL string) (*pgxpool.Pool, error) {
	config, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, err
	}

	config.MaxConns = 10
	config.MinConns = 1
	config.MaxConnLifetime = time.Hour
	config.MaxConnIdleTime = 30 * time.Minute

	db, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		return nil, err
	}

	if err := db.Ping(ctx); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureConciliacionSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureSectoresSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureCostosSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureRemitosManualesSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureRemitosIABorradoresSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureWhatsAppSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	if err := ensureBISemanticSchema(ctx, db); err != nil {
		db.Close()
		return nil, err
	}

	return db, nil
}

func ensureConciliacionSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS despachos_conciliacion (
			id SERIAL PRIMARY KEY,
			hotel_id INT NOT NULL REFERENCES hoteles(id) ON DELETE CASCADE,
			remito_id INT REFERENCES envios(id) ON DELETE SET NULL,
			fecha DATE NOT NULL,
			estado VARCHAR(30) NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'validado_ok', 'validado_con_diferencia', 'entregado')),
			total_remito_prendas INT NOT NULL DEFAULT 0,
			total_procesado_prendas INT NOT NULL DEFAULT 0,
			total_procesado_kilos NUMERIC(10,2) NOT NULL DEFAULT 0,
			diferencia_prendas INT NOT NULL DEFAULT 0,
			muestra_procesado JSONB NOT NULL DEFAULT '[]'::jsonb,
			validado_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
			validado_en TIMESTAMPTZ,
			entregado_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
			entregado_en TIMESTAMPTZ,
			observacion_entrega TEXT,
			CONSTRAINT uq_despachos_conciliacion_hotel_fecha UNIQUE (hotel_id, fecha)
		);

		CREATE TABLE IF NOT EXISTS notificaciones_operativas (
			id SERIAL PRIMARY KEY,
			rol_destino VARCHAR(20) NOT NULL,
			hotel_id INT NOT NULL REFERENCES hoteles(id) ON DELETE CASCADE,
			despacho_id INT NOT NULL REFERENCES despachos_conciliacion(id) ON DELETE CASCADE,
			tipo VARCHAR(40) NOT NULL,
			severidad VARCHAR(15) NOT NULL DEFAULT 'info',
			titulo TEXT NOT NULL,
			mensaje TEXT NOT NULL,
			muestra_datos JSONB NOT NULL DEFAULT '[]'::jsonb,
			leida BOOLEAN NOT NULL DEFAULT FALSE,
			leida_en TIMESTAMPTZ,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		CREATE INDEX IF NOT EXISTS idx_despachos_conciliacion_fecha_estado ON despachos_conciliacion(fecha, estado);
		CREATE INDEX IF NOT EXISTS idx_notificaciones_operativas_rol_leida_created ON notificaciones_operativas(rol_destino, leida, created_at DESC);

		ALTER TABLE envios ADD COLUMN IF NOT EXISTS estado VARCHAR(30) NOT NULL DEFAULT 'listo_para_retiro';
		ALTER TABLE envios ADD COLUMN IF NOT EXISTS retirado_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL;
		ALTER TABLE envios ADD COLUMN IF NOT EXISTS retirado_en TIMESTAMPTZ;
		ALTER TABLE envios ADD COLUMN IF NOT EXISTS observacion_retiro TEXT;
		ALTER TABLE notificaciones_operativas ALTER COLUMN despacho_id DROP NOT NULL;
		CREATE INDEX IF NOT EXISTS idx_envios_fecha_estado ON envios(fecha, estado);
	`)
	return err
}

func ensureSectoresSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		ALTER TABLE items ADD COLUMN IF NOT EXISTS sector VARCHAR(20) NOT NULL DEFAULT 'planchado' CHECK (sector IN ('planchado', 'secadora'));
		ALTER TABLE items ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true;

		UPDATE items SET sector = 'planchado' WHERE nombre IN ('1 PZ', '2 PZ', 'Fundas', 'Fundon', 'Cubrecamas', 'Mant.', 'Cb Mant.', 'Serv.');
		UPDATE items SET sector = 'secadora' WHERE nombre IN ('Toallones', 'Toallas', 'Alfombras', 'Toallon Pileta', 'Batas');

		INSERT INTO items (nombre, se_factura, sector, activo) VALUES
			('Acolchados', true, 'secadora', true),
			('Pillow', true, 'secadora', true),
			('Almohada', true, 'secadora', true)
		ON CONFLICT (nombre) DO UPDATE SET sector = 'secadora', activo = true;

		UPDATE items SET activo = false WHERE nombre IN ('Relav.', 'Otras prendas');
	`)
	return err
}

func ensureCostosSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		ALTER TABLE items ADD COLUMN IF NOT EXISTS costo_quimico NUMERIC(10, 2) NOT NULL DEFAULT 0;
		ALTER TABLE items ADD COLUMN IF NOT EXISTS costo_energia NUMERIC(10, 2) NOT NULL DEFAULT 0;
		ALTER TABLE items ADD COLUMN IF NOT EXISTS costo_mano_obra NUMERIC(10, 2) NOT NULL DEFAULT 0;

		-- Si los costos unitarios no están configurados, aplicar ratios industriales de referencia
		UPDATE items SET
			costo_quimico = CASE
				WHEN costo_quimico > 0 THEN costo_quimico
				WHEN sector = 'secadora' THEN ROUND(COALESCE(precio_unitario, 1200) * 0.12, 2)
				ELSE ROUND(COALESCE(precio_unitario, 950) * 0.09, 2)
			END,
			costo_energia = CASE
				WHEN costo_energia > 0 THEN costo_energia
				WHEN sector = 'secadora' THEN ROUND(COALESCE(precio_unitario, 1200) * 0.16, 2)
				ELSE ROUND(COALESCE(precio_unitario, 950) * 0.11, 2)
			END,
			costo_mano_obra = CASE
				WHEN costo_mano_obra > 0 THEN costo_mano_obra
				WHEN sector = 'secadora' THEN ROUND(COALESCE(precio_unitario, 1200) * 0.14, 2)
				ELSE ROUND(COALESCE(precio_unitario, 950) * 0.18, 2)
			END
		WHERE precio_unitario IS NOT NULL AND precio_unitario > 0
		  AND (costo_quimico = 0 OR costo_energia = 0 OR costo_mano_obra = 0);
	`)
	return err
}

func ensureRemitosManualesSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		ALTER TABLE envios ADD COLUMN IF NOT EXISTS numero_remito VARCHAR(100);
		ALTER TABLE envios ADD COLUMN IF NOT EXISTS observaciones TEXT;
		ALTER TABLE envios DROP CONSTRAINT IF EXISTS envios_hotel_id_fecha_key;
		ALTER TABLE envios DROP CONSTRAINT IF EXISTS uq_envios_hotel_fecha;
		CREATE INDEX IF NOT EXISTS idx_envios_numero_remito ON envios(numero_remito);
		CREATE INDEX IF NOT EXISTS idx_envios_hotel_fecha ON envios(hotel_id, fecha);
		CREATE UNIQUE INDEX IF NOT EXISTS uq_envios_hotel_numero_remito
			ON envios(hotel_id, numero_remito)
			WHERE numero_remito IS NOT NULL AND numero_remito <> '';
	`)
	return err
}

func ensureRemitosIABorradoresSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		CREATE TABLE IF NOT EXISTS remito_borrador (
			id SERIAL PRIMARY KEY,
			lote_id VARCHAR(64),
			hotel_id INT REFERENCES hoteles(id) ON DELETE SET NULL,
			hotel_nombre_detectado VARCHAR(255),
			fecha DATE,
			numero_remito VARCHAR(100),
			observaciones TEXT,
			estado VARCHAR(50) NOT NULL DEFAULT 'pendiente_revision',
			confianza_promedio NUMERIC(4,3) NOT NULL DEFAULT 1.000,
			imagen_path VARCHAR(512),
			imagen_mime VARCHAR(100),
			gemini_raw_json JSONB,
			error_mensaje TEXT,
			envio_id INT REFERENCES envios(id) ON DELETE SET NULL,
			creado_por_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
			creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			actualizado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		CREATE TABLE IF NOT EXISTS remito_borrador_item (
			id SERIAL PRIMARY KEY,
			borrador_id INT NOT NULL REFERENCES remito_borrador(id) ON DELETE CASCADE,
			item_id INT REFERENCES items(id) ON DELETE SET NULL,
			item_nombre_detectado VARCHAR(255) NOT NULL,
			cantidad INT NOT NULL DEFAULT 0,
			cantidad_relavado INT NOT NULL DEFAULT 0,
			cantidad_rota INT NOT NULL DEFAULT 0,
			confianza NUMERIC(4,3) NOT NULL DEFAULT 1.000,
			dudoso BOOLEAN NOT NULL DEFAULT FALSE,
			nota VARCHAR(255)
		);

		CREATE INDEX IF NOT EXISTS idx_remito_borrador_lote ON remito_borrador(lote_id);
		CREATE INDEX IF NOT EXISTS idx_remito_borrador_estado ON remito_borrador(estado);
		CREATE INDEX IF NOT EXISTS idx_remito_borrador_hotel_fecha ON remito_borrador(hotel_id, fecha);
		CREATE INDEX IF NOT EXISTS idx_remito_borrador_creado_en ON remito_borrador(creado_en DESC);
		CREATE INDEX IF NOT EXISTS idx_remito_borrador_item_borrador ON remito_borrador_item(borrador_id);
	`)
	return err
}

func ensureWhatsAppSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		ALTER TABLE hoteles
			ADD COLUMN IF NOT EXISTS telefono_whatsapp VARCHAR(30),
			ADD COLUMN IF NOT EXISTS whatsapp_activo BOOLEAN NOT NULL DEFAULT true;

		ALTER TABLE usuarios
			ADD COLUMN IF NOT EXISTS telefono_whatsapp VARCHAR(30);

		CREATE TABLE IF NOT EXISTS whatsapp_mensajes_log (
			id SERIAL PRIMARY KEY,
			direccion VARCHAR(10) NOT NULL CHECK (direccion IN ('saliente', 'entrante')),
			telefono VARCHAR(30) NOT NULL,
			hotel_id INT REFERENCES hoteles(id) ON DELETE SET NULL,
			usuario_id INT REFERENCES usuarios(id) ON DELETE SET NULL,
			tipo_evento VARCHAR(50) NOT NULL,
			mensaje TEXT NOT NULL,
			estado VARCHAR(20) NOT NULL DEFAULT 'enviado',
			error_detalle TEXT,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		ALTER TABLE whatsapp_mensajes_log DROP CONSTRAINT IF EXISTS whatsapp_mensajes_log_estado_check;
		ALTER TABLE whatsapp_mensajes_log ADD CONSTRAINT whatsapp_mensajes_log_estado_check 
			CHECK (estado IN ('pendiente', 'enviado', 'fallido', 'recibido', 'simulado'));

		CREATE INDEX IF NOT EXISTS idx_whatsapp_log_telefono_created ON whatsapp_mensajes_log(telefono, created_at DESC);
		CREATE INDEX IF NOT EXISTS idx_whatsapp_log_hotel_created ON whatsapp_mensajes_log(hotel_id, created_at DESC);
	`)
	return err
}

func ensureBISemanticSchema(ctx context.Context, db *pgxpool.Pool) error {
	_, err := db.Exec(ctx, `
		ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS zona VARCHAR(80) NOT NULL DEFAULT 'Sin zona';
		ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS segmento VARCHAR(60) NOT NULL DEFAULT 'Hotel';
		ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS estrellas SMALLINT CHECK (estrellas IS NULL OR (estrellas >= 1 AND estrellas <= 5));
		ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS habitaciones INT CHECK (habitaciones IS NULL OR habitaciones >= 0);

		ALTER TABLE items ADD COLUMN IF NOT EXISTS categoria VARCHAR(60) NOT NULL DEFAULT 'General';
		ALTER TABLE items ADD COLUMN IF NOT EXISTS peso_kg NUMERIC(6, 3) NOT NULL DEFAULT 0.650 CHECK (peso_kg >= 0);

		UPDATE items SET categoria = 'Blanquería Cama' WHERE nombre IN ('1 PZ', '2 PZ', 'Fundas', 'Fundon', 'Cubrecamas', 'Acolchados', 'Pillow', 'Almohada') AND categoria = 'General';
		UPDATE items SET categoria = 'Toallería' WHERE nombre IN ('Toallones', 'Toallas', 'Alfombras', 'Toallon Pileta', 'Batas') AND categoria = 'General';
		UPDATE items SET categoria = 'Mantelería' WHERE nombre IN ('Mant.', 'Cb Mant.', 'Serv.') AND categoria = 'General';

		UPDATE items SET peso_kg = CASE nombre
			WHEN '1 PZ' THEN 0.550
			WHEN '2 PZ' THEN 0.800
			WHEN 'Fundas' THEN 0.180
			WHEN 'Fundon' THEN 1.100
			WHEN 'Cubrecamas' THEN 1.400
			WHEN 'Mant.' THEN 0.650
			WHEN 'Cb Mant.' THEN 0.350
			WHEN 'Serv.' THEN 0.080
			WHEN 'Toallones' THEN 0.600
			WHEN 'Toallas' THEN 0.280
			WHEN 'Alfombras' THEN 0.350
			WHEN 'Toallon Pileta' THEN 0.750
			WHEN 'Batas' THEN 0.950
			WHEN 'Acolchados' THEN 2.200
			WHEN 'Pillow' THEN 1.600
			WHEN 'Almohada' THEN 0.850
			ELSE peso_kg
		END
		WHERE peso_kg = 0.650;

		CREATE TABLE IF NOT EXISTS item_tarifas_historial (
			id SERIAL PRIMARY KEY,
			item_id INT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
			vigente_desde DATE NOT NULL,
			precio_unitario NUMERIC(10, 2),
			costo_quimico NUMERIC(10, 2) NOT NULL DEFAULT 0,
			costo_energia NUMERIC(10, 2) NOT NULL DEFAULT 0,
			costo_mano_obra NUMERIC(10, 2) NOT NULL DEFAULT 0,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			CONSTRAINT uq_item_tarifas_historial_item_fecha UNIQUE (item_id, vigente_desde)
		);

		CREATE INDEX IF NOT EXISTS idx_item_tarifas_hist_lookup ON item_tarifas_historial(item_id, vigente_desde DESC);

		INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
		SELECT i.id, DATE '2020-01-01', i.precio_unitario, COALESCE(i.costo_quimico, 0), COALESCE(i.costo_energia, 0), COALESCE(i.costo_mano_obra, 0)
		FROM items i
		WHERE NOT EXISTS (
			SELECT 1 FROM item_tarifas_historial h WHERE h.item_id = i.id
		);

		CREATE TABLE IF NOT EXISTS bi_config_metas (
			id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
			capacidad_diaria_planchado INT NOT NULL DEFAULT 2500,
			capacidad_diaria_secadora INT NOT NULL DEFAULT 1800,
			capacidad_diaria_kilos NUMERIC(10, 2) NOT NULL DEFAULT 3000.00,
			meta_facturacion_mensual NUMERIC(14, 2) NOT NULL DEFAULT 2500000.00,
			meta_margen_pct NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
			umbral_relavado_pct NUMERIC(5, 2) NOT NULL DEFAULT 5.00,
			umbral_rotura_pct NUMERIC(5, 2) NOT NULL DEFAULT 2.00,
			umbral_concentracion_pct NUMERIC(5, 2) NOT NULL DEFAULT 50.00,
			sla_objetivo_horas NUMERIC(6, 2) NOT NULL DEFAULT 24.00,
			rendimiento_prendas_hora INT NOT NULL DEFAULT 85,
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		INSERT INTO bi_config_metas (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

		CREATE TABLE IF NOT EXISTS bi_saved_views (
			id SERIAL PRIMARY KEY,
			nombre VARCHAR(140) NOT NULL,
			descripcion TEXT NOT NULL DEFAULT '',
			tipo VARCHAR(30) NOT NULL DEFAULT 'explorer' CHECK (tipo IN ('explorer', 'ai_artifact')),
			config JSONB NOT NULL,
			pinned_dashboard BOOLEAN NOT NULL DEFAULT FALSE,
			created_by INT REFERENCES usuarios(id) ON DELETE SET NULL,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
			updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);

		CREATE INDEX IF NOT EXISTS idx_bi_saved_views_pinned ON bi_saved_views(pinned_dashboard, updated_at DESC);
		CREATE INDEX IF NOT EXISTS idx_registros_fecha_hotel ON registros(fecha, hotel_id);
		CREATE INDEX IF NOT EXISTS idx_registros_fecha_item ON registros(fecha, item_id);

		CREATE OR REPLACE VIEW vw_bi_produccion_diaria AS
		SELECT
			r.id AS registro_id,
			r.fecha,
			EXTRACT(YEAR FROM r.fecha)::int AS anio,
			to_char(date_trunc('month', r.fecha), 'YYYY-MM') AS mes,
			to_char(date_trunc('week', r.fecha), 'YYYY-MM-DD') AS semana,
			EXTRACT(DOW FROM r.fecha)::int AS dia_semana,
			h.id AS hotel_id,
			h.nombre AS hotel_nombre,
			COALESCE(NULLIF(h.zona, ''), 'Sin zona') AS hotel_zona,
			COALESCE(NULLIF(h.segmento, ''), 'Hotel') AS hotel_segmento,
			h.habitaciones AS hotel_habitaciones,
			h.activo AS hotel_activo,
			i.id AS item_id,
			i.nombre AS item_nombre,
			COALESCE(i.sector, 'planchado') AS item_sector,
			COALESCE(NULLIF(i.categoria, ''), 'General') AS item_categoria,
			i.se_factura,
			i.activo AS item_activo,
			COALESCE(i.peso_kg, 0.650)::float8 AS peso_kg_unitario,
			r.cantidad AS cantidad_limpia,
			COALESCE(r.cantidad_relavado, 0) AS cantidad_relavado,
			COALESCE(r.cantidad_rota, 0) AS cantidad_rota,
			(r.cantidad + COALESCE(r.cantidad_relavado, 0) + COALESCE(r.cantidad_rota, 0))::int AS cantidad_total,
			((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * COALESCE(i.peso_kg, 0.650))::float8 AS kilos_estimados,
			COALESCE(t.precio_unitario, i.precio_unitario, 0)::float8 AS precio_unitario_vigente,
			(CASE WHEN i.se_factura THEN r.cantidad * COALESCE(t.precio_unitario, i.precio_unitario, 0) ELSE 0 END)::float8 AS facturacion_bruta,
			((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * COALESCE(NULLIF(t.costo_quimico, 0), NULLIF(i.costo_quimico, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.10))::float8 AS costo_quimico,
			((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * COALESCE(NULLIF(t.costo_energia, 0), NULLIF(i.costo_energia, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.14))::float8 AS costo_energia,
			((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * COALESCE(NULLIF(t.costo_mano_obra, 0), NULLIF(i.costo_mano_obra, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.16))::float8 AS costo_mano_obra,
			(COALESCE(r.cantidad_relavado, 0) * (
				COALESCE(NULLIF(t.costo_quimico, 0), NULLIF(i.costo_quimico, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.10) +
				COALESCE(NULLIF(t.costo_energia, 0), NULLIF(i.costo_energia, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.14) +
				COALESCE(NULLIF(t.costo_mano_obra, 0), NULLIF(i.costo_mano_obra, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.16)
			))::float8 AS costo_relavado_extra,
			((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * (
				COALESCE(NULLIF(t.costo_quimico, 0), NULLIF(i.costo_quimico, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.10) +
				COALESCE(NULLIF(t.costo_energia, 0), NULLIF(i.costo_energia, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.14) +
				COALESCE(NULLIF(t.costo_mano_obra, 0), NULLIF(i.costo_mano_obra, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.16)
			))::float8 AS costo_total,
			(
				(CASE WHEN i.se_factura THEN r.cantidad * COALESCE(t.precio_unitario, i.precio_unitario, 0) ELSE 0 END) -
				((r.cantidad + COALESCE(r.cantidad_relavado, 0)) * (
					COALESCE(NULLIF(t.costo_quimico, 0), NULLIF(i.costo_quimico, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.10) +
					COALESCE(NULLIF(t.costo_energia, 0), NULLIF(i.costo_energia, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.14) +
					COALESCE(NULLIF(t.costo_mano_obra, 0), NULLIF(i.costo_mano_obra, 0), COALESCE(t.precio_unitario, i.precio_unitario, 0) * 0.16)
				))
			)::float8 AS margen_neto
		FROM registros r
		JOIN hoteles h ON h.id = r.hotel_id
		JOIN items i ON i.id = r.item_id
		LEFT JOIN LATERAL (
			SELECT th.precio_unitario, th.costo_quimico, th.costo_energia, th.costo_mano_obra
			FROM item_tarifas_historial th
			WHERE th.item_id = r.item_id AND th.vigente_desde <= r.fecha
			ORDER BY th.vigente_desde DESC
			LIMIT 1
		) t ON TRUE;

		CREATE OR REPLACE VIEW vw_bi_logistica_sla AS
		SELECT
			e.id AS envio_id,
			e.fecha,
			e.hotel_id,
			h.nombre AS hotel_nombre,
			COALESCE(NULLIF(h.zona, ''), 'Sin zona') AS hotel_zona,
			e.codigo_qr,
			e.numero_remito,
			COALESCE(e.estado, 'listo_para_retiro') AS estado_envio,
			COALESCE(d.estado, 'pendiente') AS estado_conciliacion,
			COALESCE(ed_agg.total_declarado, d.total_remito_prendas, 0)::int AS total_declarado,
			COALESCE(d.total_procesado_prendas, 0)::int AS total_procesado,
			COALESCE(d.diferencia_prendas, 0)::int AS diferencia_prendas,
			e.creado_en,
			e.retirado_en,
			d.validado_en,
			d.entregado_en,
			CASE WHEN e.retirado_en IS NOT NULL AND e.retirado_en >= e.creado_en
				THEN EXTRACT(EPOCH FROM (e.retirado_en - e.creado_en)) / 3600.0
				ELSE NULL END AS horas_hasta_retiro,
			CASE WHEN d.validado_en IS NOT NULL AND COALESCE(e.retirado_en, e.creado_en) <= d.validado_en
				THEN EXTRACT(EPOCH FROM (d.validado_en - COALESCE(e.retirado_en, e.creado_en))) / 3600.0
				ELSE NULL END AS horas_en_planta,
			CASE
				WHEN d.entregado_en IS NOT NULL AND d.entregado_en >= e.creado_en
					THEN EXTRACT(EPOCH FROM (d.entregado_en - e.creado_en)) / 3600.0
				WHEN d.validado_en IS NOT NULL AND d.validado_en >= e.creado_en
					THEN EXTRACT(EPOCH FROM (d.validado_en - e.creado_en)) / 3600.0
				ELSE NULL
			END AS horas_ciclo_total
		FROM envios e
		JOIN hoteles h ON h.id = e.hotel_id
		LEFT JOIN LATERAL (
			SELECT SUM(ed.cantidad_declarada)::int AS total_declarado
			FROM envio_detalles ed
			WHERE ed.envio_id = e.id
		) ed_agg ON TRUE
		LEFT JOIN despachos_conciliacion d ON d.remito_id = e.id OR (d.remito_id IS NULL AND d.hotel_id = e.hotel_id AND d.fecha = e.fecha);
	`)
	return err
}
