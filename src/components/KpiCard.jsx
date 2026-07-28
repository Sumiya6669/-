import React from "react";
import { cn } from "@/lib/utils";

export default function KpiCard({ label, value, sub, icon: Icon, accent = "emerald", trend }) {
  const accentMap = {
    emerald: "from-emerald-500/10 to-teal-500/5 text-emerald-600",
    blue: "from-blue-500/10 to-indigo-500/5 text-blue-600",
    amber: "from-amber-500/10 to-orange-500/5 text-amber-600",
    violet: "from-violet-500/10 to-purple-500/5 text-violet-600",
  };

  return (
    <div className="bg-card rounded-2xl border border-border/70 p-5 hover:shadow-lg hover:shadow-slate-200/50 transition-shadow duration-300">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-medium text-muted-foreground">{label}</div>
          <div className="text-2xl font-bold font-heading mt-1.5 tracking-tight truncate">{value}</div>
        </div>
        {Icon && (
          <div className={cn("w-11 h-11 rounded-xl bg-gradient-to-br flex items-center justify-center shrink-0", accentMap[accent])}>
            <Icon className="w-5 h-5" />
          </div>
        )}
      </div>
      {(sub || trend != null) && (
        <div className="flex items-center gap-2 mt-3 text-xs">
          {trend != null && (
            <span className={cn("font-semibold px-1.5 py-0.5 rounded-md", trend >= 0 ? "text-emerald-700 bg-emerald-50" : "text-red-700 bg-red-50")}>
              {trend >= 0 ? "▲" : "▼"} {Math.abs(trend).toFixed(1)}%
            </span>
          )}
          {sub && <span className="text-muted-foreground truncate">{sub}</span>}
        </div>
      )}
    </div>
  );
}