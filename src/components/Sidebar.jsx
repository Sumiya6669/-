import React from "react";
import { Link, useLocation } from "react-router-dom";
import { LayoutDashboard, Database, BookOpen, Upload, FileBarChart, Droplets } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";

const navItems = [
  { to: "/", label: "Дашборд", icon: LayoutDashboard },
  { to: "/sales", label: "Данные продаж", icon: Database },
  { to: "/references", label: "Справочники", icon: BookOpen },
  { to: "/import", label: "Импорт из 1С", icon: Upload, adminOnly: true },
  { to: "/reports", label: "Отчёты", icon: FileBarChart },
];

export default function Sidebar() {
  const location = useLocation();
  const { user } = useAuth();

  const items = navItems.filter((i) => !i.adminOnly || user?.role === "admin");

  return (
    <aside className="w-64 shrink-0 bg-sidebar text-sidebar-foreground flex flex-col h-screen sticky top-0">
      <div className="px-6 py-6 border-b border-sidebar-border">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Droplets className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="font-heading font-bold text-white text-lg leading-none">SalesFlow</div>
            <div className="text-[10px] text-sidebar-foreground/50 tracking-wide uppercase mt-1">Аналитика 1С</div>
          </div>
        </Link>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 scrollbar-thin overflow-y-auto">
        {items.map((item) => {
          const isActive = item.to === "/" ? location.pathname === "/" : location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${
                isActive
                  ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-lg"
                  : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              }`}
            >
              <Icon className={`w-[18px] h-[18px] ${isActive ? "" : "opacity-80"}`} />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-sidebar-border">
        <div className="flex items-center gap-3 px-2">
          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-slate-600 to-slate-800 flex items-center justify-center text-white text-sm font-semibold shrink-0">
            {(user?.full_name || user?.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-white truncate">{user?.full_name || "Пользователь"}</div>
            <div className="flex items-center gap-1.5 mt-0.5">
              <span className={`inline-block w-1.5 h-1.5 rounded-full ${user?.role === "admin" ? "bg-emerald-400" : "bg-sky-400"}`} />
              <span className="text-[11px] text-sidebar-foreground/50">
                {user?.role === "admin" ? "Владелец · полный доступ" : "Руководитель направления"}
              </span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}