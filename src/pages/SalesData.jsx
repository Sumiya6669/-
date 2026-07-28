import React, { useState, useEffect, useMemo } from "react";
import { Database, Search, ChevronLeft, ChevronRight, Download } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { fetchAllFacts, fetchReferenceMaps, userScopedFilters, formatMoney, formatNumber, periodLabel } from "@/lib/analytics";

const PAGE_SIZE = 25;

export default function SalesData() {
  const { user } = useAuth();
  const [facts, setFacts] = useState(null);
  const [refs, setRefs] = useState(null);
  const [search, setSearch] = useState("");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [directionFilter, setDirectionFilter] = useState("all");
  const [sortKey, setSortKey] = useState("shipment_date");
  const [sortDir, setSortDir] = useState("desc");
  const [page, setPage] = useState(0);

  useEffect(() => {
    (async () => {
      const [f, r] = await Promise.all([fetchAllFacts(userScopedFilters(user)), fetchReferenceMaps()]);
      setFacts(f);
      setRefs(r);
    })();
  }, [user]);

  const periods = useMemo(() => (facts ? [...new Set(facts.map((f) => f.period))].sort() : []), [facts]);

  const filtered = useMemo(() => {
    if (!facts) return [];
    let result = facts;
    if (periodFilter !== "all") result = result.filter((f) => f.period === periodFilter);
    if (directionFilter !== "all") result = result.filter((f) => f.direction_code === directionFilter);
    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (f) =>
          refs.skuName(f.sku_code).toLowerCase().includes(q) ||
          refs.customerName(f.customer_code).toLowerCase().includes(q) ||
          (f.document_id || "").toLowerCase().includes(q)
      );
    }
    result = [...result].sort((a, b) => {
      let va = a[sortKey];
      let vb = b[sortKey];
      if (sortKey === "sku_code") va = refs.skuName(va);
      if (sortKey === "sku_code") vb = refs.skuName(vb);
      if (sortKey === "customer_code") va = refs.customerName(va);
      if (sortKey === "customer_code") vb = refs.customerName(vb);
      if (va == null) va = "";
      if (vb == null) vb = "";
      if (typeof va === "number") return sortDir === "desc" ? vb - va : va - vb;
      return sortDir === "desc" ? String(vb).localeCompare(String(va)) : String(va).localeCompare(String(vb));
    });
    return result;
  }, [facts, periodFilter, directionFilter, search, sortKey, sortDir, refs]);

  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const pageData = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const toggleSort = (key) => {
    if (sortKey === key) setSortDir(sortDir === "desc" ? "asc" : "desc");
    else {
      setSortKey(key);
      setSortDir("desc");
    }
    setPage(0);
  };

  const handleExport = () => {
    const headers = ["Период", "Документ", "SKU", "Клиент", "Менеджер", "Направление", "Выручка", "Литры", "Дата"];
    const rows = filtered.map((f) => [
      f.period,
      f.document_id,
      refs.skuName(f.sku_code),
      refs.customerName(f.customer_code),
      refs.managerName(f.manager_code),
      refs.directionName(f.direction_code),
      f.revenue,
      f.liters,
      f.shipment_date,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sales_${periodFilter}_${directionFilter}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!facts || !refs) {
    return <div className="p-8"><PageHeader title="Данные продаж" icon={Database} /><div className="h-96 rounded-2xl bg-card border animate-pulse" /></div>;
  }

  const totalRevenue = filtered.reduce((s, f) => s + f.revenue, 0);

  const columns = [
    { key: "period", label: "Период", render: (f) => periodLabel(f.period) },
    { key: "document_id", label: "Документ" },
    { key: "sku_code", label: "SKU", render: (f) => refs.skuName(f.sku_code) },
    { key: "customer_code", label: "Клиент", render: (f) => refs.customerName(f.customer_code) },
    { key: "manager_code", label: "Менеджер", render: (f) => refs.managerName(f.manager_code) },
    { key: "direction_code", label: "Направление", render: (f) => refs.directionName(f.direction_code) },
    { key: "revenue", label: "Выручка", align: "right", render: (f) => formatMoney(f.revenue) },
    { key: "liters", label: "Литры", align: "right", render: (f) => `${formatNumber(f.liters, 1)} л` },
    { key: "shipment_date", label: "Дата", render: (f) => f.shipment_date || "—" },
  ];

  return (
    <div className="p-6 lg:p-8 max-w-[1500px] mx-auto">
      <PageHeader
        title="Данные продаж"
        subtitle={`${formatNumber(filtered.length)} записей · ${formatMoney(totalRevenue)}`}
        icon={Database}
        actions={
          <button onClick={handleExport} className="flex items-center gap-2 h-10 px-4 rounded-xl border border-border bg-card text-sm font-medium hover:bg-muted transition-colors">
            <Download className="w-4 h-4" /> Экспорт CSV
          </button>
        }
      />

      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Поиск по SKU, клиенту, документу…"
            className="w-full h-10 pl-9 pr-3 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
          />
        </div>
        <select value={periodFilter} onChange={(e) => { setPeriodFilter(e.target.value); setPage(0); }} className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40">
          <option value="all">Все периоды</option>
          {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
        </select>
        {user?.role === "admin" && (
          <select value={directionFilter} onChange={(e) => { setDirectionFilter(e.target.value); setPage(0); }} className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40">
            <option value="all">Все направления</option>
            {refs.directions.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}
          </select>
        )}
      </div>

      <div className="bg-card rounded-2xl border border-border/70 overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {columns.map((col) => (
                  <th
                    key={col.key}
                    onClick={() => toggleSort(col.key)}
                    className={`px-4 py-3 font-semibold text-muted-foreground whitespace-nowrap cursor-pointer hover:text-foreground transition-colors select-none ${col.align === "right" ? "text-right" : "text-left"}`}
                  >
                    <span className="inline-flex items-center gap-1">
                      {col.label}
                      {sortKey === col.key && <span className="text-emerald-600">{sortDir === "desc" ? "▼" : "▲"}</span>}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageData.map((f) => (
                <tr key={f.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className={`px-4 py-2.5 whitespace-nowrap ${col.align === "right" ? "text-right font-medium" : ""}`}>
                      {col.render ? col.render(f) : f[col.key] ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
              {!pageData.length && (
                <tr><td colSpan={columns.length} className="px-4 py-12 text-center text-muted-foreground">Нет данных</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-sm text-muted-foreground">
            Стр. {page + 1} из {totalPages} · {formatNumber(filtered.length)} записей
          </span>
          <div className="flex gap-1">
            <button onClick={() => setPage(Math.max(0, page - 1))} disabled={page === 0} className="p-2 rounded-lg border border-border bg-card disabled:opacity-40 hover:bg-muted transition-colors">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={() => setPage(Math.min(totalPages - 1, page + 1))} disabled={page >= totalPages - 1} className="p-2 rounded-lg border border-border bg-card disabled:opacity-40 hover:bg-muted transition-colors">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}