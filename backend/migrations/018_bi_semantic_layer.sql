-- +goose Up
-- 1. Dimensiones analíticas en hoteles (para slice & dice BI)
ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS zona VARCHAR(80) NOT NULL DEFAULT 'Sin zona';
ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS segmento VARCHAR(60) NOT NULL DEFAULT 'Hotel';
ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS estrellas SMALLINT CHECK (estrellas IS NULL OR (estrellas >= 1 AND estrellas <= 5));
ALTER TABLE hoteles ADD COLUMN IF NOT EXISTS habitaciones INT CHECK (habitaciones IS NULL OR habitaciones >= 0);

-- 2. Dimensiones y peso unitario en items (kilos reales y categorización)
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

-- 3. Historial de tarifas y costos unitarios por fecha de vigencia (evita reescritura histórica por inflación)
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

-- Snapshot base inicial con fecha antigua (2020-01-01) para todos los ítems existentes sin historial
INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
SELECT i.id, DATE '2020-01-01', i.precio_unitario, COALESCE(i.costo_quimico, 0), COALESCE(i.costo_energia, 0), COALESCE(i.costo_mano_obra, 0)
FROM items i
WHERE NOT EXISTS (
    SELECT 1 FROM item_tarifas_historial h WHERE h.item_id = i.id
);

-- 4. Configuración de metas, capacidades de planta y umbrales de alertas BI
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

-- 5. Vistas y reportes guardados del Explorador BI y widgets fijados desde el Asistente IA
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

-- 6. Vistas Semánticas SSOT (Única Fuente de Verdad para Dashboard, Ficha 360, Explorador y MCP)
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

-- +goose Down
DROP VIEW IF EXISTS vw_bi_logistica_sla;
DROP VIEW IF EXISTS vw_bi_produccion_diaria;
DROP TABLE IF EXISTS bi_saved_views;
DROP TABLE IF EXISTS bi_config_metas;
DROP TABLE IF EXISTS item_tarifas_historial;
ALTER TABLE items DROP COLUMN IF EXISTS peso_kg;
ALTER TABLE items DROP COLUMN IF EXISTS categoria;
ALTER TABLE hoteles DROP COLUMN IF EXISTS habitaciones;
ALTER TABLE hoteles DROP COLUMN IF EXISTS estrellas;
ALTER TABLE hoteles DROP COLUMN IF EXISTS segmento;
ALTER TABLE hoteles DROP COLUMN IF EXISTS zona;
