import React from "react";
import { Download } from "lucide-react";
import { exportToExcel } from "@/lib/xlsxExport";

// Достаём текстовое содержимое из ячейки, даже если это JSX (например, окрашенное число)
function cellToText(node) {
  if (node === null || node === undefined) return "";
  if (typeof node === "string" || typeof node === "number") return node;
  if (Array.isArray(node)) return node.map(cellToText).join(" ");
  if (node.props?.children !== undefined) return cellToText(node.props.children);
  return "";
}

export function ReportTable({ title, subtitle, headers, rows, highlightFirst, maxHeight = 420, footerRow }) {
  const handleExport = () => {
    const data = rows.map((row) => {
      const out = {};
      row.cells.forEach((cell, i) => (out[headers[i] || `col_${i}`] = cellToText(cell)));
      return out;
    });
    exportToExcel(`${title || "Отчёт"}.xlsx`, data);
  };

  return (
    <div className="bg-card rounded-2xl border border-border/70 overflow-hidden">
      {(title || subtitle) && (
        <div className="px-5 py-4 border-b border-border flex items-center justify-between gap-3">
          <div>
            {title && <h3 className="font-semibold font-heading">{title}</h3>}
            {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
          </div>
          {rows.length > 0 && (
            <button
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground border border-border rounded-lg px-2.5 py-1.5 transition-colors shrink-0"
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </button>
          )}
        </div>
      )}
      <div className="overflow-x-auto scrollbar-thin overflow-y-auto" style={{ maxHeight }}>
        <table className="w-full text-sm">
          <thead className="sticky top-0 bg-muted/60 backdrop-blur-sm z-10">
            <tr className="border-b border-border">
              {headers.map((h, i) => (
                <th key={i} className={`px-4 py-2.5 font-semibold text-muted-foreground whitespace-nowrap ${i === 0 ? "text-left" : "text-right"}`}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={headers.length} className="px-4 py-10 text-center text-muted-foreground">Нет данных</td>
              </tr>
            ) : (
              rows.map((row, i) => (
                <tr key={i} className={`border-b border-border/50 last:border-0 ${highlightFirst && i === 0 ? "bg-emerald-50/50" : "hover:bg-muted/30"} transition-colors`}>
                  {row.cells.map((cell, j) => (
                    <td key={j} className={`px-4 py-2.5 whitespace-nowrap ${j === 0 ? "font-medium" : "text-right"} ${j > 0 ? "text-muted-foreground" : ""}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {footerRow && (
            <tfoot className="sticky bottom-0 bg-muted/60 backdrop-blur-sm">
              <tr className="border-t-2 border-border">{footerRow}</tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}

export function SummaryCard({ label, value, tone = "emerald" }) {
  const tones = {
    emerald: "from-emerald-500 to-teal-600",
    blue: "from-sky-500 to-blue-600",
    amber: "from-amber-500 to-orange-600",
    violet: "from-violet-500 to-purple-600",
  };
  return (
    <div className={`bg-gradient-to-br ${tones[tone]} rounded-2xl p-5 text-white`}>
      <div className="text-xs font-medium text-white/70">{label}</div>
      <div className="text-lg font-bold font-heading mt-1">{value}</div>
    </div>
  );
}

export function RoleFilter({ isAdmin, directions, value, onChange }) {
  if (!isAdmin) return null;
  return (
    <div className="flex items-center gap-2">
      <span className="text-sm text-muted-foreground">Бренд:</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40"
      >
        <option value="all">Все бренды</option>
        {directions.map((d) => (
          <option key={d.code} value={d.code}>{d.name}</option>
        ))}
      </select>
    </div>
  );
}