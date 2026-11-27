package handlers

import (
	"bytes"
	"encoding/csv"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/xuri/excelize/v2"
	"lavadero-bi/backend/internal/models"
)

type biExportRequest struct {
	Format string                `json:"format"` // xlsx | csv
	Title  string                `json:"title"`
	Query  models.BIQueryRequest `json:"query"`
}

// biExport exporta el resultado exacto de cualquier consulta del motor BI a Excel (.xlsx) o CSV.
func (a *App) biExport(w http.ResponseWriter, r *http.Request) {
	var req biExportRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "JSON inválido.")
		return
	}

	if req.Query.Limit <= 0 || req.Query.Limit > 500 {
		req.Query.Limit = 500
	}
	res, err := a.executeBIQuery(r.Context(), req.Query)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	title := strings.TrimSpace(req.Title)
	if title == "" {
		title = "Reporte Analítico TRITÓN BI"
	}

	format := strings.ToLower(strings.TrimSpace(req.Format))
	if format == "csv" {
		a.writeBIExportCSV(w, title, res)
		return
	}
	a.writeBIExportExcel(w, title, res)
}

func (a *App) writeBIExportCSV(w http.ResponseWriter, title string, res *models.BIQueryResponse) {
	var buf bytes.Buffer
	buf.WriteString("\xEF\xBB\xBF")
	cw := csv.NewWriter(&buf)

	_ = cw.Write([]string{title})
	_ = cw.Write([]string{"Período", res.PeriodoActual[0], "al", res.PeriodoActual[1]})
	_ = cw.Write([]string{})

	headers := make([]string, 0, len(res.Dimensions)+len(res.Metrics))
	for _, d := range res.Dimensions {
		if def, ok := findDimDef(d); ok {
			headers = append(headers, def.Label)
		} else {
			headers = append(headers, d)
		}
	}
	for _, m := range res.Metrics {
		if def, ok := findMetricDef(m); ok {
			headers = append(headers, def.Label)
		} else {
			headers = append(headers, m)
		}
	}
	_ = cw.Write(headers)

	for _, row := range res.Rows {
		line := make([]string, 0, len(headers))
		for _, d := range res.Dimensions {
			line = append(line, fmt.Sprint(row[d]))
		}
		for _, m := range res.Metrics {
			line = append(line, fmt.Sprintf("%.2f", toFloat64(row[m])))
		}
		_ = cw.Write(line)
	}

	// Fila de totales
	totalLine := make([]string, 0, len(headers))
	for i := range res.Dimensions {
		if i == 0 {
			totalLine = append(totalLine, "TOTAL")
		} else {
			totalLine = append(totalLine, "")
		}
	}
	for _, m := range res.Metrics {
		totalLine = append(totalLine, fmt.Sprintf("%.2f", res.Totals[m]))
	}
	_ = cw.Write(totalLine)
	cw.Flush()

	filename := fmt.Sprintf("triton_bi_%s.csv", time.Now().Format("20060102_150405"))
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", `attachment; filename="`+filename+`"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(buf.Bytes())
}

func (a *App) writeBIExportExcel(w http.ResponseWriter, title string, res *models.BIQueryResponse) {
	f := excelize.NewFile()
	defer func() { _ = f.Close() }()

	headerStyle, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "#FFFFFF", Size: 11, Family: "Calibri"},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"#082048"}, Pattern: 1},
		Alignment: &excelize.Alignment{Horizontal: "center", Vertical: "center", WrapText: true},
		Border:    []excelize.Border{{Type: "bottom", Color: "#48C0B0", Style: 2}},
	})
	titleStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Bold: true, Color: "#082048", Size: 15, Family: "Calibri"},
	})
	subtitleStyle, _ := f.NewStyle(&excelize.Style{
		Font: &excelize.Font{Color: "#108080", Size: 10, Italic: true, Family: "Calibri"},
	})
	currencyStyle, _ := f.NewStyle(&excelize.Style{
		CustomNumFmt: &[]string{`$ #,##0.00`}[0],
		Alignment:    &excelize.Alignment{Horizontal: "right"},
	})
	numStyle, _ := f.NewStyle(&excelize.Style{
		CustomNumFmt: &[]string{`#,##0.##`}[0],
		Alignment:    &excelize.Alignment{Horizontal: "right"},
	})
	totalStyle, _ := f.NewStyle(&excelize.Style{
		Font:      &excelize.Font{Bold: true, Color: "#082048", Size: 11},
		Fill:      excelize.Fill{Type: "pattern", Color: []string{"#D5ECEE"}, Pattern: 1},
		Border:    []excelize.Border{{Type: "top", Color: "#108080", Style: 2}, {Type: "bottom", Color: "#108080", Style: 2}},
		Alignment: &excelize.Alignment{Horizontal: "right"},
	})

	sheet := "Datos BI"
	_ = f.SetSheetName("Sheet1", sheet)
	_ = f.SetCellValue(sheet, "A1", "TRITÓN BI — "+title)
	_ = f.SetCellStyle(sheet, "A1", "A1", titleStyle)
	_ = f.SetCellValue(sheet, "A2", fmt.Sprintf("Período: %s a %s | Generado: %s", res.PeriodoActual[0], res.PeriodoActual[1], time.Now().Format("02/01/2006 15:04")))
	_ = f.SetCellStyle(sheet, "A2", "A2", subtitleStyle)

	colIdx := 1
	for _, d := range res.Dimensions {
		label := d
		if def, ok := findDimDef(d); ok {
			label = def.Label
		}
		cell, _ := excelize.CoordinatesToCellName(colIdx, 4)
		_ = f.SetCellValue(sheet, cell, label)
		_ = f.SetCellStyle(sheet, cell, cell, headerStyle)
		colName, _ := excelize.ColumnNumberToName(colIdx)
		_ = f.SetColWidth(sheet, colName, colName, 24)
		colIdx++
	}
	for _, m := range res.Metrics {
		label := m
		if def, ok := findMetricDef(m); ok {
			label = def.Label
		}
		cell, _ := excelize.CoordinatesToCellName(colIdx, 4)
		_ = f.SetCellValue(sheet, cell, label)
		_ = f.SetCellStyle(sheet, cell, cell, headerStyle)
		colName, _ := excelize.ColumnNumberToName(colIdx)
		_ = f.SetColWidth(sheet, colName, colName, 18)
		colIdx++
	}

	curRow := 5
	for _, row := range res.Rows {
		c := 1
		for _, d := range res.Dimensions {
			cell, _ := excelize.CoordinatesToCellName(c, curRow)
			_ = f.SetCellValue(sheet, cell, fmt.Sprint(row[d]))
			c++
		}
		for _, m := range res.Metrics {
			cell, _ := excelize.CoordinatesToCellName(c, curRow)
			_ = f.SetCellValue(sheet, cell, toFloat64(row[m]))
			if def, ok := findMetricDef(m); ok && def.Format == "currency" {
				_ = f.SetCellStyle(sheet, cell, cell, currencyStyle)
			} else {
				_ = f.SetCellStyle(sheet, cell, cell, numStyle)
			}
			c++
		}
		curRow++
	}

	// Fila de totales
	if len(res.Rows) > 0 {
		c := 1
		for i := range res.Dimensions {
			cell, _ := excelize.CoordinatesToCellName(c, curRow)
			if i == 0 {
				_ = f.SetCellValue(sheet, cell, "TOTAL GENERAL")
			}
			_ = f.SetCellStyle(sheet, cell, cell, totalStyle)
			c++
		}
		for _, m := range res.Metrics {
			cell, _ := excelize.CoordinatesToCellName(c, curRow)
			_ = f.SetCellValue(sheet, cell, res.Totals[m])
			_ = f.SetCellStyle(sheet, cell, cell, totalStyle)
			c++
		}
	}

	// Hoja 2: Matriz Pivot si existe
	if res.Pivot != nil && len(res.Pivot.RowKeys) > 0 {
		pSheet := "Tabla Dinámica (Pivot)"
		_, _ = f.NewSheet(pSheet)
		_ = f.SetCellValue(pSheet, "A1", "TRITÓN BI — Matriz Pivot: "+res.Pivot.Metric)
		_ = f.SetCellStyle(pSheet, "A1", "A1", titleStyle)

		_ = f.SetCellValue(pSheet, "A3", res.Pivot.RowDimension)
		_ = f.SetCellStyle(pSheet, "A3", "A3", headerStyle)
		_ = f.SetColWidth(pSheet, "A", "A", 28)

		for ci, ck := range res.Pivot.ColKeys {
			cell, _ := excelize.CoordinatesToCellName(ci+2, 3)
			_ = f.SetCellValue(pSheet, cell, ck)
			_ = f.SetCellStyle(pSheet, cell, cell, headerStyle)
			colName, _ := excelize.ColumnNumberToName(ci + 2)
			_ = f.SetColWidth(pSheet, colName, colName, 16)
		}
		totColIdx := len(res.Pivot.ColKeys) + 2
		totHeaderCell, _ := excelize.CoordinatesToCellName(totColIdx, 3)
		_ = f.SetCellValue(pSheet, totHeaderCell, "TOTAL")
		_ = f.SetCellStyle(pSheet, totHeaderCell, totHeaderCell, headerStyle)

		for ri, rk := range res.Pivot.RowKeys {
			rNum := 4 + ri
			_ = f.SetCellValue(pSheet, fmt.Sprintf("A%d", rNum), rk)
			for ci, ck := range res.Pivot.ColKeys {
				cell, _ := excelize.CoordinatesToCellName(ci+2, rNum)
				_ = f.SetCellValue(pSheet, cell, res.Pivot.Cells[rk][ck])
				_ = f.SetCellStyle(pSheet, cell, cell, numStyle)
			}
			tCell, _ := excelize.CoordinatesToCellName(totColIdx, rNum)
			_ = f.SetCellValue(pSheet, tCell, res.Pivot.RowTotals[rk])
			_ = f.SetCellStyle(pSheet, tCell, tCell, totalStyle)
		}
	}

	var buf bytes.Buffer
	if err := f.Write(&buf); err != nil {
		writeError(w, http.StatusInternalServerError, "Error generando Excel.")
		return
	}

	filename := fmt.Sprintf("triton_bi_%s.xlsx", time.Now().Format("20060102_150405"))
	w.Header().Set("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
	w.Header().Set("Content-Disposition", `attachment; filename="`+filename+`"`)
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(buf.Bytes())
}
