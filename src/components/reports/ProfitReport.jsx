import React, { useState, useEffect, useMemo } from "react";
import { TrendingUp } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchProfitFacts,
  fetchReferenceMaps,
  userScopedFilters,
  profitTotals,
  profitByDirection,
  formatMoney,
  formatNumber,
  periodLabel,
} from "@/lib/analytics";
import { ReportTable, SummaryCard, RoleFilter } from "./ReportWidgets";

export default function ProfitReport({ isAdmin, directions }) {
  const { user } = useAuth();
  const [facts, setFacts] = useState(null);
  const [refs, setRefs] = useState(null);
  const [brandFilter, setBrandFilter] = useState("all");
  const [periodFilter, setPeriodFilter] = useState("all");

  useEffect(() => {
    (async () => {
      const [f, r] = await Promise.all([fetchProfitFacts(userScopedFilters(user)), fetchReferenceMaps()]);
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

  const totals = profitTotals(scoped);
  const byDir = profitByDirection(scoped, refs.directionName);

  const detailRows = scoped
    .slice()
    .sort((a, b) => (b.profit || 0) - (a.profit || 0))
    .map((f) => ({
      cells: [
        f.sku_name,
        formatNumber(f.quantity, 1),
        formatMoney(f.revenue),
        formatMoney(f.cost),
        formatMoney(f.profit),
        `${(f.margin || 0).toFixed(1)}%`,
      ],
    }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <RoleFilter isAdmin={isAdmin} directions={directions} value={brandFilter} onChange={setBrandFilter} />
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Период:</span>
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="h-10 px-3 rounded-xl border border-input bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40"
          >
            <option value="all">Все периоды</option>
            {periods.map((p) => <option key={p} value={p}>{periodLabel(p)}</option>)}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <SummaryCard label="Выручка" value={formatMoney(totals.revenue)} />
        <SummaryCard label="Себестоимость" value={formatMoney(totals.cost)} tone="amber" />
        <SummaryCard label="Валовая прибыль" value={formatMoney(totals.profit)} tone="blue" />
        <SummaryCard label="Рентабельность" value={`${totals.margin.toFixed(1)}%`} tone="violet" />
      </div>

      {isAdmin && byDir.length > 1 && (
        <ReportTable
          title="Прибыль по брендам"
          subtitle="сортировка по убыванию прибыли"
          headers={["Бренд", "Выручка", "Себестоимость", "Прибыль", "Рентабельность"]}
          rows={byDir.map((d) => ({ cells: [d.direction_name, formatMoney(d.revenue), formatMoney(d.cost), formatMoney(d.profit), `${d.margin.toFixed(1)}%`] }))}
          highlightFirst
        />
      )}

      <ReportTable
        title="Детализация валовой прибыли"
        subtitle={`${scoped.length} строк · сортировка по убыванию прибыли`}
        headers={["Номенклатура", "Кол-во", "Выручка", "Себестоимость", "Прибыль", "Рентаб."]}
        rows={detailRows}
        maxHeight={560}
        footerRow={
          <>
            <td className="px-4 py-3 font-bold">Итого</td>
            <td className="px-4 py-3 text-right font-bold">{formatNumber(totals.quantity, 1)}</td>
            <td className="px-4 py-3 text-right font-bold">{formatMoney(totals.revenue)}</td>
            <td className="px-4 py-3 text-right font-bold">{formatMoney(totals.cost)}</td>
            <td className="px-4 py-3 text-right font-bold">{formatMoney(totals.profit)}</td>
            <td className="px-4 py-3 text-right font-bold">{totals.margin.toFixed(1)}%</td>
          </>
        }
      />
    </div>
  );
}