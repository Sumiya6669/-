import React, { useState, useEffect, useCallback, useRef } from "react";
import { Plus, Search, Pencil, Trash2, X, Download, Upload } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { exportToExcel, importFromExcel } from "@/lib/xlsxExport";
import { useToast } from "@/components/ui/use-toast";

export default function ReferenceTable({ entityName, title, subtitle, columns, refs }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const isAdmin = user?.role === "admin";
  const [records, setRecords] = useState(null);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  const load = useCallback(async () => {
    const data = await base44.entities[entityName].list();
    setRecords(data || []);
  }, [entityName]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = (records || []).filter((r) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return columns.some((c) => String(r[c.key] ?? "").toLowerCase().includes(q));
  });

  const handleDelete = async (record) => {
    if (!confirm(`Удалить «${record.name || record.code}»?`)) return;
    await base44.entities[entityName].delete(record.id);
    load();
  };

  const handleSave = async (data) => {
    if (editing?.id) {
      await base44.entities[entityName].update(editing.id, data);
    } else {
      await base44.entities[entityName].create(data);
    }
    setShowForm(false);
    setEditing(null);
    load();
  };

  const handleExport = () => {
    const rows = (records || []).map((r) => {
      const out = {};
      columns.forEach((c) => (out[c.label] = r[c.key]));
      return out;
    });
    exportToExcel(`${title}.xlsx`, rows);
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const rows = await importFromExcel(file);
      const labelToKey = Object.fromEntries(columns.map((c) => [c.label, c.key]));
      let created = 0;
      let updated = 0;
      for (const raw of rows) {
        const payload = {};
        for (const [label, value] of Object.entries(raw)) {
          const key = labelToKey[label] || label;
          if (columns.some((c) => c.key === key)) payload[key] = value;
        }
        if (!payload.code) continue;
        const existing = (records || []).find((r) => r.code === payload.code);
        if (existing) {
          await base44.entities[entityName].update(existing.id, payload);
          updated++;
        } else {
          await base44.entities[entityName].create(payload);
          created++;
        }
      }
      toast({ title: "Импорт завершён", description: `Создано: ${created}, обновлено: ${updated}` });
      load();
    } catch (err) {
      toast({ title: "Ошибка импорта", description: err.message, variant: "destructive" });
    } finally {
      setImporting(false);
    }
  };

  const getDisplayValue = (record, col) => {
    const val = record[col.key];
    if (col.type === "select" && col.renderOption) return col.renderOption(val);
    if (col.type === "boolean") return val ? "Да" : "—";
    return val ?? "—";
  };

  if (!records) {
    return <div className="bg-card rounded-2xl border border-border/70 p-8 animate-pulse h-64" />;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Поиск по ${title.toLowerCase()}…`}
            className="pl-9 h-10"
          />
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={handleExport} className="h-10">
            <Download className="w-4 h-4 mr-1.5" /> Экспорт в Excel
          </Button>
          {isAdmin && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleImportFile}
              />
              <Button variant="outline" onClick={() => fileInputRef.current?.click()} disabled={importing} className="h-10">
                <Upload className="w-4 h-4 mr-1.5" /> {importing ? "Импорт…" : "Импорт из Excel"}
              </Button>
              <Button
                onClick={() => {
                  setEditing(null);
                  setShowForm(true);
                }}
                className="bg-primary hover:bg-primary/90"
              >
                <Plus className="w-4 h-4 mr-1.5" /> Добавить
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="bg-card rounded-2xl border border-border/70 overflow-hidden">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                {columns.map((col) => (
                  <th key={col.key} className="text-left font-semibold text-muted-foreground px-4 py-3 whitespace-nowrap">
                    {col.label}
                  </th>
                ))}
                {isAdmin && <th className="w-20 px-4 py-3" />}
              </tr>
            </thead>
            <tbody>
              {filtered.map((record) => (
                <tr key={record.id} className="border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                  {columns.map((col) => (
                    <td key={col.key} className="px-4 py-3 whitespace-nowrap">
                      {col.key === "is_new" && record[col.key] ? (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md">
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" /> НОВЫЙ
                        </span>
                      ) : col.type === "select" && col.renderOption ? (
                        col.renderOption(record[col.key])
                      ) : (
                        <span className={col.key === "name" ? "font-medium" : "text-muted-foreground"}>{getDisplayValue(record, col)}</span>
                      )}
                    </td>
                  ))}
                  {isAdmin && (
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 justify-end">
                        <button
                          onClick={() => {
                            setEditing(record);
                            setShowForm(true);
                          }}
                          className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => handleDelete(record)}
                          className="p-1.5 rounded-lg hover:bg-red-50 text-muted-foreground hover:text-red-600 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan={columns.length + (isAdmin ? 1 : 0)} className="px-4 py-12 text-center text-muted-foreground">
                    Ничего не найдено
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="text-xs text-muted-foreground mt-3 px-1">Всего: {filtered.length}</div>

      {showForm && (
        <ReferenceForm
          title={editing ? `Редактировать: ${editing.name || editing.code}` : `Добавить: ${title}`}
          columns={columns}
          initial={editing || {}}
          onSave={handleSave}
          onClose={() => {
            setShowForm(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function ReferenceForm({ title, columns, initial, onSave, onClose }) {
  const [form, setForm] = useState(() => {
    const obj = {};
    for (const col of columns) {
      if (col.editable) obj[col.key] = initial[col.key] ?? (col.type === "boolean" ? false : col.type === "number" ? 0 : "");
    }
    return obj;
  });
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onSave(form);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={onClose}>
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-card rounded-2xl shadow-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto scrollbar-thin"
      >
        <div className="flex items-center justify-between mb-5">
          <h3 className="font-semibold font-heading text-lg">{title}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-muted">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="space-y-4">
          {columns
            .filter((c) => c.editable)
            .map((col) => (
              <div key={col.key}>
                <Label className="text-sm font-medium">{col.label}</Label>
                {col.type === "select" ? (
                  <select
                    value={form[col.key] || ""}
                    onChange={(e) => setForm({ ...form, [col.key]: e.target.value })}
                    className="mt-1.5 w-full h-10 px-3 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
                  >
                    <option value="">— не выбрано —</option>
                    {col.options?.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                ) : col.type === "boolean" ? (
                  <label className="flex items-center gap-2 mt-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form[col.key] || false}
                      onChange={(e) => setForm({ ...form, [col.key]: e.target.checked })}
                      className="w-4 h-4 rounded accent-emerald-600"
                    />
                    <span className="text-sm">{form[col.key] ? "Да, новый" : "Нет"}</span>
                  </label>
                ) : (
                  <Input
                    type={col.type === "number" ? "number" : "text"}
                    value={form[col.key]}
                    onChange={(e) => setForm({ ...form, [col.key]: col.type === "number" ? Number(e.target.value) : e.target.value })}
                    className="mt-1.5"
                    step={col.type === "number" ? "0.01" : undefined}
                  />
                )}
              </div>
            ))}
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button type="button" variant="outline" onClick={onClose}>
            Отмена
          </Button>
          <Button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90">
            {saving ? "Сохранение…" : "Сохранить"}
          </Button>
        </div>
      </form>
    </div>
  );
}