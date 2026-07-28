import React, { useState, useEffect, useMemo } from "react";
import { ShoppingCart } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchAllFacts,
  fetchReferenceMaps,
  userScopedFilters,
  getUserDirection,
  formatMoney,
  formatNumber,
  periodLabel,
} from "@/lib/analytics";
import { ReportTable, SummaryCard, RoleFilter } from "./ReportWidgets";

export default function SalesReport({ isAdmin, directions }) {
  const { user } = useAuth();
  const [facts, setFacts] = useState(null);
  const [refs, setRefs] = useState(null);
  const [brandFilter, setBrandFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 25;

  useEffect(() => {
    (async () => {
      const [f, r] = await Promise.all([fetchAllFacts(userScopedFilters(user)), fetchReferenceMaps()]);
      setFacts(f);
      setRefs(r);
    })();
  }, [user]);

  const periods = useMemo(() => {
    if (!facts) return [];
    return [...new Set(facts.map((f) => f.period))].sort();
  }, [facts]);

  const scoped = useMemo(() => {
    if (!facts) return [];
    let r = facts;
    if (brandFilter !== "all") r = r.filter((f) => f.direction_code === brandFilter);
    if (periodFilter !== "all") r = r.filter((f) => f.period === periodFilter);
    return r;
  }, [facts, brandFilter, periodFilter]);

  if (!facts || !refs) {
    return <div className="h-96 rounded-2xl bg-card border animate-pulse" />;
  }

  const totalRevenue = scoped.reduce((s, f) => s + (f.revenue || 0), 0);
  const totalQty = scoped.reduce((s, f) => s + (f.quantity || f.liters || 0), 0);
  const pageCount = Math.ceil(scoped.length / PAGE_SIZE);
  const pageRows = scoped.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const rows = pageRows.map((f) => ({
    cells: [
      f.shipment_date ? new Date(f.shipment_date).toLocaleDateString("ru-RU") : "—",
      periodLabel(f.period),
      refs.managerName(f.manager_code),
      refs.directionName(f.direction_code),
      refs.customerName(f.customer_code),
      refs.skuName(f.sku_code),
      formatNumber(f.quantity || f.liters || 0),
      formatMoney(f.revenue),
    ],
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <RoleFilter isAdmin={isAdmin} directions={directions} value={brandFilter} onChange={(v) => { setBrandFilter(v); setPage(0); }} />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Период:</span>
          <select
            value={periodFilter}
            onChange={(e) => { setPeriodFilter(e.target.value); setPage(0); }}
            className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40"
          >
            <option value="all">Все периоды</option>
            {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <SummaryCard label="Выручка" value={formatMoney(totalRevenue)} />
        <SummaryCard label="Количество" value={formatNumber(totalQty, 1)} tone="blue" />
        <SummaryCard label="Записей" value={formatNumber(scoped.length)} tone="amber" />
        <SummaryCard label="Документов" value={formatNumber(new Set(scoped.map((f) => f.document_id)).size)} tone="violet" />
      </div>

      <ReportTable
        title="Детализация продаж"
        subtitle={`${scoped.length} записей · сортировка по дате отгрузки`}
        headers={["Дата", "Период", "Менеджер", "Бренд", "Клиент", "Номенклатура", "Кол-во", "Выручка"]}
        rows={rows}
        maxHeight={520}
      />

      {pageCount > 1 && (
        <div className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Страница {page + 1} из {pageCount}</span>
          <div className="flex gap-2">
            <button onClick={() => setPage((p) => Math.max(0, p - 1))} disabled={page === 0} className="h-9 px-4 rounded-xl border border-input bg-card text-sm font-medium disabled:opacity-40 hover:bg-muted/40">Назад</button>
            <button onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))} disabled={page >= pageCount - 1} className="h-9 px-4 rounded-xl border border-input bg-card text-sm font-medium disabled:opacity-40 hover:bg-muted/40">Далее</button>
          </div>
        </div>
      )}
    </div>
  );
}