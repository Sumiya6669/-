import React, { useState, useEffect, useMemo } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { TrendingUp, Droplets, Users, FileText, Wallet } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import KpiCard from "@/components/KpiCard";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import {
  fetchAllFacts,
  fetchReferenceMaps,
  userScopedFilters,
  getUserDirection,
  aggregateKpis,
  revenueByPeriod,
  revenueByDirection,
  topByField,
  formatMoney,
  formatNumber,
  formatCompact,
  periodLabel,
} from "@/lib/analytics";
import { CHART_COLORS, EMERALD, EMERALD_LIGHT, tooltipStyle } from "@/lib/chartTheme";

export default function Dashboard() {
  const { user } = useAuth();
  const [facts, setFacts] = useState(null);
  const [refs, setRefs] = useState(null);
  const [periodFilter, setPeriodFilter] = useState("all");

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

  const filteredFacts = useMemo(() => {
    if (!facts) return [];
    if (periodFilter === "all") return facts;
    return facts.filter((f) => f.period === periodFilter);
  }, [facts, periodFilter]);

  const prevPeriodRevenue = useMemo(() => {
    if (!facts || periodFilter === "all") return null;
    const idx = periods.indexOf(periodFilter);
    if (idx <= 0) return null;
    const prev = periods[idx - 1];
    const prevFacts = facts.filter((f) => f.period === prev);
    return prevFacts.reduce((s, f) => s + f.revenue, 0);
  }, [periodFilter, periods, facts]);

  if (!facts || !refs) {
    return (
      <div className="p-8">
        <PageHeader title="Дашборд" subtitle="Загрузка аналитики…" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-32 rounded-2xl bg-card border border-border/70 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  const kpis = aggregateKpis(filteredFacts);
  const trend = revenueByPeriod(filteredFacts).slice(-12);
  const dirs = revenueByDirection(filteredFacts, refs.directionName);
  const topSkus = topByField(filteredFacts, "sku_code", refs.skuName, 6);
  const topCustomers = topByField(filteredFacts, "customer_code", refs.customerName, 6);
  const topManagers = topByField(filteredFacts, "manager_code", refs.managerName, 6);

  const revenueTrend = prevPeriodRevenue ? ((kpis.revenue - prevPeriodRevenue) / prevPeriodRevenue) * 100 : null;

  return (
    <div className="p-6 lg:p-8 max-w-[1500px] mx-auto">
      <PageHeader
        title="Дашборд"
        subtitle={
          user?.role === "admin"
            ? "Полная картина продаж · 2024 — 06.2026"
            : `Срез по направлению: ${refs.directionName(getUserDirection(user))}`
        }
        icon={TrendingUp}
        actions={
          <select
            value={periodFilter}
            onChange={(e) => setPeriodFilter(e.target.value)}
            className="h-10 px-3.5 rounded-xl border border-border bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring/40"
          >
            <option value="all">Весь период</option>
            {periods.map((p) => (
              <option key={p} value={p}>
                {periodLabel(p)}
              </option>
            ))}
          </select>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <KpiCard label="Выручка" value={formatMoney(kpis.revenue)} icon={Wallet} accent="emerald" trend={revenueTrend} sub={periodFilter === "all" ? `${formatNumber(kpis.records)} записей` : periodLabel(periodFilter)} />
        <KpiCard label="Литры" value={`${formatNumber(kpis.liters, 1)} л`} icon={Droplets} accent="blue" sub={`${formatNumber(kpis.documents)} документов`} />
        <KpiCard label="Клиенты" value={formatNumber(kpis.customers)} icon={Users} accent="violet" sub="уникальных" />
        <KpiCard label="Отгрузки" value={formatNumber(kpis.documents)} icon={FileText} accent="amber" sub="документов" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">
        <div className="lg:col-span-2 bg-card rounded-2xl border border-border/70 p-6">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-semibold font-heading">Динамика выручки</h3>
              <p className="text-xs text-muted-foreground mt-0.5">по месяцам</p>
            </div>
            <div className="flex items-center gap-1.5 text-emerald-600 text-sm font-semibold">
              <TrendingUp className="w-4 h-4" />
              {formatCompact(kpis.revenue)} ₸
            </div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <AreaChart data={trend} margin={{ left: -10, right: 10, top: 5 }}>
              <defs>
                <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={EMERALD} stopOpacity={0.3} />
                  <stop offset="100%" stopColor={EMERALD} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="period" tickFormatter={periodLabel} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
              <YAxis tickFormatter={(v) => formatCompact(v)} tick={{ fontSize: 12, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} width={60} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => [formatMoney(v), "Выручка"]} labelFormatter={periodLabel} />
              <Area type="monotone" dataKey="revenue" stroke={EMERALD} strokeWidth={2.5} fill="url(#revGrad)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-card rounded-2xl border border-border/70 p-6">
          <h3 className="font-semibold font-heading mb-1">Доля направлений</h3>
          <p className="text-xs text-muted-foreground mb-4">по выручке</p>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie data={dirs} dataKey="revenue" nameKey="direction_name" cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={2}>
                {dirs.map((_, i) => (
                  <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={tooltipStyle} formatter={(v) => formatMoney(v)} />
            </PieChart>
          </ResponsiveContainer>
          <div className="space-y-2 mt-2">
            {dirs.map((d, i) => (
              <div key={d.direction_code} className="flex items-center justify-between text-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: CHART_COLORS[i % CHART_COLORS.length] }} />
                  <span className="truncate">{d.direction_name}</span>
                </div>
                <span className="font-semibold ml-2">{((d.revenue / kpis.revenue) * 100).toFixed(1)}%</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <TopList title="Топ SKU" subtitle="по выручке" items={topSkus} />
        <TopList title="Топ клиентов" subtitle="по выручке" items={topCustomers} />
        <TopList title="Топ менеджеров" subtitle="по выручке" items={topManagers} />
      </div>
    </div>
  );
}

function TopList({ title, subtitle, items }) {
  const max = items.length ? items[0].revenue : 1;
  return (
    <div className="bg-card rounded-2xl border border-border/70 p-6">
      <h3 className="font-semibold font-heading mb-0.5">{title}</h3>
      <p className="text-xs text-muted-foreground mb-4">{subtitle}</p>
      <div className="space-y-3">
        {items.map((item, i) => (
          <div key={item.key}>
            <div className="flex items-center justify-between text-sm mb-1 gap-2">
              <span className="truncate min-w-0">
                <span className="text-muted-foreground mr-1.5">{i + 1}.</span>
                {item.label}
              </span>
              <span className="font-semibold shrink-0">{formatCompact(item.revenue)} ₸</span>
            </div>
            <div className="h-1.5 rounded-full bg-muted overflow-hidden">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${(item.revenue / max) * 100}%`, background: CHART_COLORS[i % CHART_COLORS.length] }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}