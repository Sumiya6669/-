import React, { useState, useEffect, useCallback } from "react";
import { Upload, FileSpreadsheet, CheckCircle2, AlertTriangle, Loader2, XCircle, FileUp, History, ShoppingCart, Boxes, TrendingUp } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { processImport } from "@/lib/importProcessor";
import { formatMoney, formatNumber, periodLabel } from "@/lib/analytics";

const REPORT_TYPES = [
  { key: "sales", label: "Детализация продаж", hint: "Выручка, кол-во, менеджер, клиент, SKU", icon: ShoppingCart },
  { key: "stock", label: "Остатки на складах", hint: "Склад, бренд, номенклатура, количество", icon: Boxes },
  { key: "profit", label: "Валовая прибыль", hint: "Выручка, себестоимость, прибыль", icon: TrendingUp },
];

export default function Import() {
  const { user } = useAuth();
  const [file, setFile] = useState(null);
  const [period, setPeriod] = useState("");
  const [reportType, setReportType] = useState("sales");
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [uploads, setUploads] = useState(null);
  const [logs, setLogs] = useState(null);

  const loadHistory = useCallback(async () => {
    const [u, l] = await Promise.all([
      base44.entities.UploadPeriod.list("-created_date", 20),
      base44.entities.BuildLog.list("-created_date", 20),
    ]);
    setUploads(u || []);
    setLogs(l || []);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handleProcess = async () => {
    if (!file || !period) return;
    setProcessing(true);
    setError(null);
    setResult(null);
    setProgressText("Начинаем…");
    try {
      const response = await processImport({
        file,
        period,
        reportType,
        userId: user?.id,
        onProgress: setProgressText,
      });
      setResult(response);
      setFile(null);
      setPeriod("");
      setReportType("sales");
      loadHistory();
    } catch (err) {
      setError(err.message || "Ошибка обработки");
    } finally {
      setProcessing(false);
      setProgressText("");
    }
  };

  const today = new Date();
  const currentPeriod = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;

  return (
    <div className="p-6 lg:p-8 max-w-[1200px] mx-auto">
      <PageHeader title="Импорт из 1С" subtitle="Загрузка выгрузок 1С · ETL с контролем качества" icon={Upload} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
        {REPORT_TYPES.map((rt) => {
          const Icon = rt.icon;
          const active = reportType === rt.key;
          return (
            <button
              key={rt.key}
              onClick={() => setReportType(rt.key)}
              className={`flex items-start gap-3 p-4 rounded-2xl border text-left transition-all ${
                active ? "border-primary bg-emerald-50/50 ring-2 ring-primary/30" : "border-border bg-card hover:border-emerald-400 hover:bg-muted/30"
              }`}
            >
              <Icon className={`w-5 h-5 mt-0.5 shrink-0 ${active ? "text-primary" : "text-muted-foreground"}`} />
              <div>
                <div className={`text-sm font-semibold ${active ? "text-primary" : "text-foreground"}`}>{rt.label}</div>
                <div className="text-xs text-muted-foreground mt-0.5">{rt.hint}</div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">
        <div className="bg-card rounded-2xl border border-border/70 p-6">
          <h3 className="font-semibold font-heading mb-4 flex items-center gap-2">
            <FileUp className="w-5 h-5 text-emerald-600" /> Новая загрузка
          </h3>

          <label
            className={`block border-2 border-dashed rounded-2xl p-8 text-center cursor-pointer transition-all duration-200 ${
              file ? "border-emerald-400 bg-emerald-50/50" : "border-border hover:border-emerald-400 hover:bg-muted/40"
            }`}
          >
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => setFile(e.target.files[0])}
            />
            <FileSpreadsheet className={`w-10 h-10 mx-auto mb-3 ${file ? "text-emerald-600" : "text-muted-foreground"}`} />
            {file ? (
              <div>
                <div className="font-medium text-foreground">{file.name}</div>
                <div className="text-xs text-muted-foreground mt-1">{formatNumber(file.size)} байт</div>
              </div>
            ) : (
              <div>
                <div className="text-sm font-medium">Выберите файл выгрузки 1С</div>
                <div className="text-xs text-muted-foreground mt-1">.xlsx, .xls, .csv</div>
              </div>
            )}
          </label>

          <div className="mt-4">
            <label className="text-sm font-medium">Период</label>
            <input
              type="month"
              value={period || currentPeriod}
              onChange={(e) => setPeriod(e.target.value)}
              className="mt-1.5 w-full h-10 px-3 rounded-xl border border-input bg-card text-sm focus:outline-none focus:ring-2 focus:ring-ring/40"
            />
          </div>

          <button
            onClick={handleProcess}
            disabled={!file || !period || processing}
            className="w-full mt-5 h-11 rounded-xl bg-primary text-primary-foreground font-medium flex items-center justify-center gap-2 hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {processing ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Обработка…
              </>
            ) : (
              <>
                <Upload className="w-4 h-4" /> Обработать и собрать
              </>
            )}
          </button>
          {processing && progressText && (
            <p className="mt-2 text-xs text-muted-foreground text-center">
              {progressText} Не закрывайте вкладку.
            </p>
          )}

          {error && (
            <div className="mt-4 flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              <XCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="mt-4 p-4 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="flex items-center gap-2 mb-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                <span className="font-semibold text-emerald-800">Сборка завершена</span>
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                {result.report_type === "stock" ? (
                  <>
                    <ResultRow label="Записей" value={formatNumber(result.records)} />
                    <ResultRow label="Остаток, ед." value={formatNumber(result.total_quantity, 1)} />
                    <ResultRow label="Складов" value={formatNumber(result.warehouses)} />
                    <ResultRow label="Брендов" value={formatNumber(result.directions)} />
                  </>
                ) : result.report_type === "profit" ? (
                  <>
                    <ResultRow label="Строк" value={formatNumber(result.records)} />
                    <ResultRow label="Выручка" value={formatMoney(result.total_revenue)} />
                    <ResultRow label="Себестоимость" value={formatMoney(result.total_cost)} />
                    <ResultRow label="Прибыль" value={formatMoney(result.total_profit)} />
                  </>
                ) : (
                  <>
                    <ResultRow label="Записей" value={formatNumber(result.records)} />
                    <ResultRow label="Выручка (факт)" value={formatMoney(result.revenue_fact)} />
                    <ResultRow label="Выручка (файл)" value={formatMoney(result.revenue_source)} />
                    <ResultRow label="Расхождение" value={formatMoney(result.revenue_diff)} ok={result.revenue_diff === 0} />
                    <ResultRow label="Новых SKU" value={formatNumber(result.new_skus)} warn={result.new_skus > 0} />
                    <ResultRow label="Новых клиентов" value={formatNumber(result.new_customers)} warn={result.new_customers > 0} />
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="bg-card rounded-2xl border border-border/70 p-6">
          <h3 className="font-semibold font-heading mb-4 flex items-center gap-2">
            <History className="w-5 h-5 text-emerald-600" /> Регламент обновления
          </h3>
          <ol className="space-y-3 text-sm text-muted-foreground">
            {[
              "Выгрузить из 1С два отчёта за нужный период",
              "Загрузить файл выгрузки (.xlsx) в форму слева",
              "Указать период и нажать «Обработать и собрать»",
              "Проверить лог сборки: новые SKU / клиенты / менеджеры",
              "При необходимости дозаполнить справочники",
            ].map((step, i) => (
              <li key={i} className="flex gap-3">
                <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold shrink-0">
                  {i + 1}
                </span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
          <div className="mt-5 p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            <strong>Правило замены:</strong> последняя выгрузка периода целиком заменяет данные этого периода (идемпотентно) — можно обновлять чаще одного раза в месяц.
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div>
          <h3 className="font-semibold font-heading mb-3">История загрузок</h3>
          <div className="space-y-2">
            {uploads === null ? (
              <div className="h-32 rounded-2xl bg-card border animate-pulse" />
            ) : uploads.length ? (
              uploads.map((u) => (
                <div key={u.id} className="bg-card rounded-xl border border-border/70 p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-medium text-sm truncate">{u.file_name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {periodLabel(u.period)} · {formatNumber(u.records_count)} записей · {formatMoney(u.total_revenue)}
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg shrink-0 ${
                    u.status === "completed" ? "bg-emerald-50 text-emerald-700" : u.status === "processing" ? "bg-blue-50 text-blue-700" : "bg-red-50 text-red-700"
                  }`}>
                    {u.status === "completed" ? <CheckCircle2 className="w-3.5 h-3.5" /> : u.status === "processing" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                    {u.status === "completed" ? "Готово" : u.status === "processing" ? "Обработка" : "Ошибка"}
                  </span>
                </div>
              ))
            ) : (
              <div className="text-sm text-muted-foreground text-center py-8">Загрузок пока нет</div>
            )}
          </div>
        </div>

        <div>
          <h3 className="font-semibold font-heading mb-3">Логи контроля качества</h3>
          <div className="space-y-2">
            {logs === null ? (
              <div className="h-32 rounded-2xl bg-card border animate-pulse" />
            ) : logs.length ? (
              logs.map((log) => (
                <div key={log.id} className="bg-card rounded-xl border border-border/70 p-4">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-medium text-sm">{periodLabel(log.period)}</span>
                    <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1 rounded-lg ${
                      log.status === "ok" ? "bg-emerald-50 text-emerald-700" : log.status === "warning" ? "bg-amber-50 text-amber-700" : "bg-red-50 text-red-700"
                    }`}>
                      {log.status === "ok" ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                      {log.status === "ok" ? "OK" : log.status === "warning" ? "Внимание" : "Ошибка"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>Расхождение: <span className={log.revenue_diff === 0 ? "text-emerald-600 font-medium" : "text-red-600 font-medium"}>{formatMoney(log.revenue_diff)}</span></span>
                    <span>Записей: {formatNumber(log.records_count)}</span>
                    <span>Новых SKU: {log.new_skus?.length || 0}</span>
                    <span>Новых клиентов: {log.new_customers?.length || 0}</span>
                  </div>
                  {log.new_skus?.length > 0 && (
                    <div className="mt-2 text-xs text-amber-700">
                      Новые SKU: {log.new_skus.slice(0, 3).join(", ")}{log.new_skus.length > 3 ? "…" : ""}
                    </div>
                  )}
                </div>
              ))
            ) : (
              <div className="text-sm text-muted-foreground text-center py-8">Логов пока нет</div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function ResultRow({ label, value, ok, warn }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={`font-semibold ${ok ? "text-emerald-600" : warn ? "text-amber-600" : "text-foreground"}`}>{value}</div>
    </div>
  );
}
