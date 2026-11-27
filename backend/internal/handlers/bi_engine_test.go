package handlers

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"lavadero-bi/backend/internal/models"
)

func TestBIQueryWhereBuilderAndWhitelist(t *testing.T) {
	d1 := time.Date(2026, 8, 1, 0, 0, 0, 0, time.UTC)
	d2 := time.Date(2026, 10, 31, 0, 0, 0, 0, time.UTC)

	where, args := buildBIWhereClause(&d1, &d2, models.BIQueryFilters{
		HotelIDs: []int{1, 4},
		Sectores: []string{"planchado", "invalid_sector; DROP TABLE hoteles;"},
		Zonas:    []string{"Centro"},
	})

	if !strings.Contains(where, "fecha >= $1::date") || !strings.Contains(where, "hotel_id = ANY($3)") {
		t.Fatalf("cláusula WHERE inesperada: %s", where)
	}
	if len(args) != 5 {
		t.Fatalf("se esperaban 5 argumentos parametrizados, se obtuvieron %d: %+v", len(args), args)
	}
	sectoresArg, ok := args[3].([]string)
	if !ok || len(sectoresArg) != 1 || sectoresArg[0] != "planchado" {
		t.Fatalf("los sectores no autorizados deben filtrarse de la lista: %+v", args[3])
	}

	if _, ok := findDimDef("hotel; DROP TABLE registros;"); ok {
		t.Fatal("findDimDef no debe aceptar dimensiones fuera de la whitelist")
	}
	if _, ok := findMetricDef("facturacion_bruta"); !ok {
		t.Fatal("findMetricDef debe encontrar facturacion_bruta")
	}
}

func TestBuildPivotMatrix(t *testing.T) {
	rows := []map[string]any{
		{"hotel": "King David", "fecha_mes": "2026-08", "facturacion_bruta": 100000.0},
		{"hotel": "King David", "fecha_mes": "2026-09", "facturacion_bruta": 250000.0},
		{"hotel": "ACA", "fecha_mes": "2026-08", "facturacion_bruta": 80000.0},
	}

	p := buildPivotMatrix(rows, "hotel", "fecha_mes", "facturacion_bruta")
	if p == nil {
		t.Fatal("se esperaba matriz pivot no nula")
	}
	if len(p.RowKeys) != 2 || p.RowKeys[0] != "King David" {
		t.Fatalf("row keys ordenadas por total esperadas [King David, ACA], obtenido: %+v", p.RowKeys)
	}
	if len(p.ColKeys) != 2 || p.ColKeys[0] != "2026-08" || p.ColKeys[1] != "2026-09" {
		t.Fatalf("col keys esperadas [2026-08, 2026-09], obtenido: %+v", p.ColKeys)
	}
	if p.GrandTotal != 430000 {
		t.Fatalf("grand total esperado 430000, obtenido %.2f", p.GrandTotal)
	}
	if p.RowTotals["King David"] != 350000 || p.ColTotals["2026-08"] != 180000 {
		t.Fatalf("totales por fila/columna incorrectos: row=%+v col=%+v", p.RowTotals, p.ColTotals)
	}
}

func TestClassifyABC(t *testing.T) {
	if got := classifyABC(55, 0); got != "A" {
		t.Fatalf("esperado A, obtenido %s", got)
	}
	if got := classifyABC(88, 2); got != "B" {
		t.Fatalf("esperado B, obtenido %s", got)
	}
	if got := classifyABC(98, 5); got != "C" {
		t.Fatalf("esperado C, obtenido %s", got)
	}
}

func TestMCPEndpointRequiresAuth(t *testing.T) {
	const testSecret = "secreto-super-seguro-para-tests-de-al-menos-32-bytes"
	t.Setenv("JWT_SECRET", testSecret)
	t.Setenv("MCP_API_KEY", "")

	app := NewApp(nil)
	router := app.RoutesWithAllowedOrigins([]string{"http://localhost:5173", "https://tritonlavadero.vercel.app"})

	// 1. Sin auth -> 401
	req := httptest.NewRequest(http.MethodGet, "/api/mcp", nil)
	rec := httptest.NewRecorder()
	router.ServeHTTP(rec, req)
	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("esperado 401 sin auth en /api/mcp, obtenido %d", rec.Code)
	}

	// 2. Con JWT cliente -> 401 (solo admin o MCP_API_KEY)
	reqCli := httptest.NewRequest(http.MethodGet, "/api/mcp", nil)
	reqCli.Header.Set("Authorization", "Bearer "+generateTestToken(t, testSecret, "cliente"))
	recCli := httptest.NewRecorder()
	router.ServeHTTP(recCli, reqCli)
	if recCli.Code != http.StatusUnauthorized {
		t.Fatalf("esperado 401 para rol cliente en /api/mcp, obtenido %d", recCli.Code)
	}

	// 3. Con JWT admin -> 200
	reqAdm := httptest.NewRequest(http.MethodGet, "/api/mcp", nil)
	reqAdm.Header.Set("Authorization", "Bearer "+generateTestToken(t, testSecret, "admin"))
	recAdm := httptest.NewRecorder()
	router.ServeHTTP(recAdm, reqAdm)
	if recAdm.Code != http.StatusOK {
		t.Fatalf("esperado 200 para JWT admin en /api/mcp, obtenido %d (body: %s)", recAdm.Code, recAdm.Body.String())
	}

	// 4. CORS rechaza origen malicioso .vercel.app no listado (SEC-03)
	reqCORS := httptest.NewRequest(http.MethodGet, "/", nil)
	reqCORS.Header.Set("Origin", "https://evil-attacker.vercel.app")
	recCORS := httptest.NewRecorder()
	router.ServeHTTP(recCORS, reqCORS)
	if acao := recCORS.Header().Get("Access-Control-Allow-Origin"); acao != "" {
		t.Fatalf("no debe permitir orígenes .vercel.app arbitrarios, ACAO=%q", acao)
	}
}
