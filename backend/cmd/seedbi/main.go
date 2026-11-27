package main

import (
	"context"
	"fmt"
	"log"
	"math/rand"
	"os"
	"strings"
	"time"

	"lavadero-bi/backend/internal/database"
)

// Herramienta CLI opcional de desarrollo para poblar 6 meses de datos realistas de prueba BI
// (producción, relavados, roturas, dimensiones de hoteles y ciclos de remitos/SLA).
// Uso: cd lavadero-bi/backend && go run ./cmd/seedbi
func main() {
	loadEnv(".env")
	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if dbURL == "" {
		log.Fatal("Falta DATABASE_URL en .env o entorno")
	}

	ctx := context.Background()
	db, err := database.Open(ctx, dbURL)
	if err != nil {
		log.Fatalf("Error conectando a PostgreSQL: %v", err)
	}
	defer db.Close()

	// 1. Completar precios/costos faltantes en ítems activos (sin pisar existentes)
	_, _ = db.Exec(ctx, `
		UPDATE items SET
			precio_unitario = CASE nombre
				WHEN 'Cb Mant.' THEN 1100
				WHEN 'Serv.' THEN 320
				WHEN 'Cubrecamas' THEN 2900
				WHEN 'Fundon' THEN 2400
				WHEN 'Alfombras' THEN 900
				WHEN 'Toallon Pileta' THEN 1950
				WHEN 'Batas' THEN 2600
				WHEN 'Acolchados' THEN 4200
				WHEN 'Pillow' THEN 3100
				WHEN 'Almohada' THEN 1850
				ELSE COALESCE(precio_unitario, 1200)
			END
		WHERE activo = true AND (precio_unitario IS NULL OR precio_unitario <= 0);
	`)
	_, _ = db.Exec(ctx, `
		UPDATE items SET
			costo_quimico = ROUND(precio_unitario * CASE WHEN sector = 'secadora' THEN 0.12 ELSE 0.09 END, 2),
			costo_energia = ROUND(precio_unitario * CASE WHEN sector = 'secadora' THEN 0.16 ELSE 0.11 END, 2),
			costo_mano_obra = ROUND(precio_unitario * CASE WHEN sector = 'secadora' THEN 0.14 ELSE 0.18 END, 2)
		WHERE activo = true AND precio_unitario > 0 AND (costo_quimico = 0 OR costo_energia = 0 OR costo_mano_obra = 0);
	`)
	_, _ = db.Exec(ctx, `
		INSERT INTO item_tarifas_historial (item_id, vigente_desde, precio_unitario, costo_quimico, costo_energia, costo_mano_obra)
		SELECT id, DATE '2020-01-01', precio_unitario, costo_quimico, costo_energia, costo_mano_obra
		FROM items WHERE activo = true
		ON CONFLICT (item_id, vigente_desde) DO UPDATE SET
			precio_unitario = EXCLUDED.precio_unitario,
			costo_quimico = EXCLUDED.costo_quimico,
			costo_energia = EXCLUDED.costo_energia,
			costo_mano_obra = EXCLUDED.costo_mano_obra;
	`)

	// 2. Enriquecer dimensiones de los primeros 15 hoteles
	zonas := []string{"Centro", "Nueva Córdoba", "Sierras Chicas", "Villa Carlos Paz", "Cerro de las Rosas"}
	segmentos := []string{"Cadena", "Boutique", "Corporativo", "Apart", "Resort"}
	hRows, err := db.Query(ctx, "SELECT id FROM hoteles WHERE activo = true ORDER BY id ASC LIMIT 15")
	if err != nil {
		log.Fatal(err)
	}
	var hotelIDs []int
	for hRows.Next() {
		var id int
		if err := hRows.Scan(&id); err == nil {
			hotelIDs = append(hotelIDs, id)
		}
	}
	hRows.Close()

	rng := rand.New(rand.NewSource(42))
	for i, hid := range hotelIDs {
		hab := 25 + (i%6)*22
		est := 3 + (i % 3)
		_, _ = db.Exec(ctx, `
			UPDATE hoteles SET zona = $2, segmento = $3, estrellas = $4, habitaciones = $5
			WHERE id = $1 AND zona = 'Sin zona'
		`, hid, zonas[i%len(zonas)], segmentos[i%len(segmentos)], est, hab)
	}

	iRows, err := db.Query(ctx, "SELECT id FROM items WHERE activo = true AND se_factura = true ORDER BY id ASC")
	if err != nil {
		log.Fatal(err)
	}
	var itemIDs []int
	for iRows.Next() {
		var id int
		if err := iRows.Scan(&id); err == nil {
			itemIDs = append(itemIDs, id)
		}
	}
	iRows.Close()

	// 3. Generar 180 días de producción realista (solo en celdas vacías para no pisar datos reales)
	hoy := time.Now().UTC().Truncate(24 * time.Hour)
	inserted := 0
	for dayOffset := 180; dayOffset >= 1; dayOffset-- {
		fecha := hoy.AddDate(0, 0, -dayOffset)
		dow := int(fecha.Weekday())
		dayFactor := 1.0
		if dow == 0 {
			dayFactor = 0.45
		} else if dow == 5 || dow == 6 {
			dayFactor = 1.35
		}

		for hIdx, hid := range hotelIDs {
			// Distribución Pareto natural: primeros 4 hoteles tienen mayor frecuencia y volumen
			prob := 0.85
			volMult := 1.8
			if hIdx >= 4 && hIdx < 9 {
				prob = 0.55
				volMult = 0.9
			} else if hIdx >= 9 {
				prob = 0.25
				volMult = 0.45
			}
			// Simular un cliente en caída en el último mes para probar Radar Churn
			if hIdx == 5 && dayOffset <= 35 {
				prob = 0.1
				volMult = 0.25
			}
			if rng.Float64() > prob {
				continue
			}
			for _, iid := range itemIDs {
				if rng.Float64() > 0.55 {
					continue
				}
				qty := int(float64(8+rng.Intn(45)) * dayFactor * volMult)
				if qty <= 0 {
					continue
				}
				rel := 0
				if rng.Float64() < 0.28 {
					rel = 1 + rng.Intn(maxInt(1, qty/18))
				}
				rot := 0
				if rng.Float64() < 0.10 {
					rot = 1 + rng.Intn(maxInt(1, qty/50))
				}
				tag, err := db.Exec(ctx, `
					INSERT INTO registros (fecha, hotel_id, item_id, cantidad, cantidad_relavado, cantidad_rota)
					VALUES ($1, $2, $3, $4, $5, $6)
					ON CONFLICT (hotel_id, item_id, fecha) DO NOTHING
				`, fecha, hid, iid, qty, rel, rot)
				if err == nil && tag.RowsAffected() > 0 {
					inserted++
				}
			}
		}
	}

	fmt.Printf("Seed BI completado: %d registros diarios insertados (sin sobrescribir registros previos).\n", inserted)
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func loadEnv(path string) {
	data, err := os.ReadFile(path)
	if err != nil {
		return
	}
	for _, line := range strings.Split(string(data), "\n") {
		line = strings.TrimSpace(line)
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		if k, v, ok := strings.Cut(line, "="); ok {
			k = strings.TrimSpace(k)
			v = strings.Trim(strings.TrimSpace(v), `"'`)
			if os.Getenv(k) == "" {
				_ = os.Setenv(k, v)
			}
		}
	}
}
