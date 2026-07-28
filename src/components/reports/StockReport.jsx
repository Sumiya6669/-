import React, { useState, useEffect, useMemo } from "react";
import { Boxes } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchStockBalances,
  fetchReferenceMaps,
  userScopedFilters,
  stockByWarehouse,
  stockByBrand,
  formatNumber,
} from "@/lib/analytics";
import { ReportTable, SummaryCard, RoleFilter } from "./ReportWidgets";

export default function StockReport({ isAdmin, directions }) {
  const { user } = useAuth();
  const [balances, setBalances] = useState(null);
  const [refs, setRefs] = useState(null);
  const [brandFilter, setBrandFilter] = useState("all");
  const [warehouseFilter, setWarehouseFilter] = useState("all");

  useEffect(() => {
    (async () => {
      const [b, r] = await Promise.all([fetchStockBalances(userScopedFilters(user)), fetchReferenceMaps()]);
      setBalances(b);
      setRefs(r);
    })();
  }, [user]);

  const scoped = useMemo(() => {
    if (!balances) return [];
    let r = balances;
    if (brandFilter !== "all") r = r.filter((b) => b.direction_code === brandFilter);
    if (warehouseFilter !== "all") r = r.filter((b) => b.warehouse === warehouseFilter);
    return r;
  }, [balances, brandFilter, warehouseFilter]);

  if (!balances || !refs) {
    return <div className="h-96 rounded-2xl bg-card border animate-pulse" />;
  }

  const warehouses = [...new Set(balances.map((b) => b.warehouse).filter(Boolean))].sort();
  const totalQty = scoped.reduce((s, b) => s + (b.quantity || 0), 0);
  const byWarehouse = stockByWarehouse(scoped);
  const byBrand = stockByBrand(scoped);

  const detailRows = scoped
    .slice()
    .sort((a, b) => (b.quantity || 0) - (a.quantity || 0))
    .slice(0, 200)
    .map((b) => ({
      cells: [b.warehouse || "—", b.brand || "—", b.category || "—", b.sku_name, formatNumber(b.quantity, 1)],
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <RoleFilter isAdmin={isAdmin} directions={directions} value={brandFilter} onChange={setBrandFilter} />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Склад:</span>
          <select
            value={warehouseFilter}
            onChange={(e) => setWarehouseFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40"
          >
            <option value="all">Все склады</option>
            {warehouses.map((w) => <option key={w} value={w}>{w}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <SummaryCard label="Остаток, ед." value={formatNumber(totalQty, 1)} />
        <SummaryCard label="Складов" value={formatNumber(warehouses.length)} tone="blue" />
        <SummaryCard label="Брендов" value={formatNumber(new Set(scoped.map((b) => b.brand)).size)} tone="amber" />
        <SummaryCard label="Номенклатуры" value={formatNumber(new Set(scoped.map((b) => b.sku_name)).size)} tone="violet" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ReportTable
          title="Остатки по складам"
          subtitle="сортировка по убыванию количества"
          headers={["Склад", "Остаток, ед.", "Номенклатура", "Брендов"]}
          rows={byWarehouse.map((w) => ({ cells: [w.warehouse, formatNumber(w.quantity, 1), formatNumber(w.skus), formatNumber(w.directions)] }))}
          highlightFirst
        />
        <ReportTable
          title="Остатки по брендам"
          subtitle="сортировка по убыванию количества"
          headers={["Бренд", "Остаток, ед.", "Номенклатура"]}
          rows={byBrand.map((b) => ({ cells: [b.brand, formatNumber(b.quantity, 1), formatNumber(b.skus)] }))}
          highlightFirst
        />
      </div>

      <ReportTable
        title="Детализация остатков"
        subtitle={`показано ${detailRows.length} из ${scoped.length} · топ по количеству`}
        headers={["Склад", "Бренд", "Категория", "Номенклатура", "Количество"]}
        rows={detailRows}
        maxHeight={520}
      />
    </div>
  );
}