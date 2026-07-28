import React, { useState, useEffect } from "react";
import { BookOpen, Layers, Package, Users, UserCog } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import ReferenceTable from "@/components/ReferenceTable";
import { base44 } from "@/api/base44Client";
import { fetchReferenceMaps } from "@/lib/analytics";

const tabs = [
  { key: "Direction", label: "Направления", icon: Layers },
  { key: "SKU", label: "Номенклатура", icon: Package },
  { key: "Customer", label: "Клиенты", icon: Users },
  { key: "Manager", label: "Менеджеры", icon: UserCog },
];

export default function ReferenceBooks() {
  const [active, setActive] = useState("Direction");
  const [refs, setRefs] = useState(null);

  useEffect(() => {
    fetchReferenceMaps().then(setRefs);
  }, []);

  if (!refs) return <div className="p-8"><PageHeader title="Справочники" icon={BookOpen} /></div>;

  const directionOptions = refs.directions.map((d) => ({ value: d.code, label: d.name }));
  const managerOptions = refs.managers.map((m) => ({ value: m.code, label: m.name }));

  const renderDirection = (code) => (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <span className="w-2 h-2 rounded-full bg-emerald-500" />
      {refs.directionName(code)}
    </span>
  );
  const renderManager = (code) => <span className="text-muted-foreground">{refs.managerName(code)}</span>;

  const configs = {
    Direction: {
      title: "Направления",
      subtitle: "Ключ по коду — устойчивость к переименованиям в 1С",
      columns: [
        { key: "code", label: "Код", type: "text", editable: true },
        { key: "name", label: "Название", type: "text", editable: true },
        { key: "description", label: "Описание", type: "text", editable: true },
      ],
    },
    SKU: {
      title: "Номенклатура",
      subtitle: "Товарные позиции с литражом",
      columns: [
        { key: "code", label: "Код", type: "text", editable: true },
        { key: "name", label: "Наименование", type: "text", editable: true },
        { key: "volume_liters", label: "Литраж", type: "number", editable: true },
        { key: "direction_code", label: "Направление", type: "select", editable: true, options: directionOptions, renderOption: renderDirection },
        { key: "category", label: "Товарная группа", type: "text", editable: true },
        { key: "is_new", label: "Статус", type: "boolean" },
      ],
    },
    Customer: {
      title: "Клиенты",
      subtitle: "Контрагенты с БИН и привязкой",
      columns: [
        { key: "code", label: "Код", type: "text", editable: true },
        { key: "name", label: "Наименование", type: "text", editable: true },
        { key: "bin", label: "БИН", type: "text", editable: true },
        { key: "direction_code", label: "Направление", type: "select", editable: true, options: directionOptions, renderOption: renderDirection },
        { key: "manager_code", label: "Менеджер", type: "select", editable: true, options: managerOptions, renderOption: renderManager },
        { key: "is_new", label: "Статус", type: "boolean" },
      ],
    },
    Manager: {
      title: "Менеджеры",
      subtitle: "Менеджеры продаж по направлениям",
      columns: [
        { key: "code", label: "Код", type: "text", editable: true },
        { key: "name", label: "ФИО", type: "text", editable: true },
        { key: "direction_code", label: "Направление", type: "select", editable: true, options: directionOptions, renderOption: renderDirection },
        { key: "is_new", label: "Статус", type: "boolean" },
      ],
    },
  };

  const config = configs[active];

  return (
    <div className="p-6 lg:p-8 max-w-[1500px] mx-auto">
      <PageHeader title="Справочники" subtitle="Обогащение факт-таблиц атрибутами · upsert с флагом «НОВЫЙ»" icon={BookOpen} />

      <div className="flex gap-1.5 mb-6 p-1 bg-muted rounded-2xl w-fit">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              onClick={() => setActive(tab.key)}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all duration-200 ${
                active === tab.key ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="mb-4">
        <h2 className="font-heading font-semibold text-lg">{config.title}</h2>
        <p className="text-sm text-muted-foreground mt-0.5">{config.subtitle}</p>
      </div>

      <ReferenceTable entityName={active} title={config.title} columns={config.columns} refs={refs} />
    </div>
  );
}