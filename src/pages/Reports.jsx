import React, { useState, useEffect } from "react";
import { FileBarChart, Crown, ShoppingCart, Boxes, TrendingUp } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/lib/AuthContext";
import { base44 } from "@/api/base44Client";
import { getUserDirection } from "@/lib/analytics";
import SalesReport from "@/components/reports/SalesReport";
import StockReport from "@/components/reports/StockReport";
import ProfitReport from "@/components/reports/ProfitReport";

const TABS = [
  { key: "sales", label: "Детализация продаж", icon: ShoppingCart },
  { key: "stock", label: "Остатки на складах", icon: Boxes },
  { key: "profit", label: "Валовая прибыль", icon: TrendingUp },
];

export default function Reports() {
  const { user } = useAuth();
  const [tab, setTab] = useState("sales");
  const [directions, setDirections] = useState([]);

  useEffect(() => {
    base44.entities.Direction.list().then((d) => setDirections(d || [])).catch(() => {});
  }, []);

  const isAdmin = user?.role === "admin";
  const userDir = getUserDirection(user);
  const subtitle = isAdmin
    ? "Полный доступ ко всем отчётам · все бренды"
    : `Доступ только по вашему бренду${userDir ? "" : ""}`;

  return (
    <div className="p-6 lg:p-8 max-w-[1500px] mx-auto">
      <PageHeader
        title={isAdmin ? "Книга владельца" : "Срез руководителя"}
        subtitle={subtitle}
        icon={isAdmin ? Crown : FileBarChart}
      />

      <div className="flex flex-wrap gap-2 mb-6 p-1.5 bg-card rounded-2xl border border-border/70">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "sales" && <SalesReport isAdmin={isAdmin} directions={directions} />}
      {tab === "stock" && <StockReport isAdmin={isAdmin} directions={directions} />}
      {tab === "profit" && <ProfitReport isAdmin={isAdmin} directions={directions} />}
    </div>
  );
}