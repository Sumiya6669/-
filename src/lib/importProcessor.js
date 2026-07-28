// Клиентский разбор выгрузок 1С (.xlsx/.csv), замена серверной функции Base44
// `processImport`. Логика соответствует техническому описанию:
//  - формат каждого файла определяется по заголовкам;
//  - справочники обновляются по правилу upsert, новые позиции — с флагом is_new;
//  - выгрузка периода целиком заменяет предыдущие данные этого периода (идемпотентно);
//  - контроль качества: сверка итоговой выручки, список новых SKU/клиентов/менеджеров.
import * as XLSX from "xlsx";
import { entities } from "@/lib/entities";

function toRows(file) {
  return file.arrayBuffer().then((buf) => {
    const wb = XLSX.read(buf, { type: "array", cellDates: true });
    const sheet = wb.Sheets[wb.SheetNames[0]];
    return XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: null });
  });
}

function findHeaderRow(rows, requiredLabels) {
  for (let i = 0; i < Math.min(rows.length, 30); i++) {
    const row = rows[i] || [];
    const labelsFound = requiredLabels.filter((label) =>
      row.some((cell) => typeof cell === "string" && cell.trim().toLowerCase() === label.toLowerCase())
    );
    if (labelsFound.length === requiredLabels.length) return i;
  }
  return -1;
}

function colIndex(headerRow, label) {
  return headerRow.findIndex((cell) => typeof cell === "string" && cell.trim().toLowerCase() === label.toLowerCase());
}

// Число ведущих колонок "Группа 1", "Группа 2", ... — 1С экспортирует то 4, то 5
// уровней группировки в зависимости от настроек отчёта, поэтому это нельзя
// зашивать константой — определяем по факту наличия таких колонок в шапке.
function countGroupColumns(headerRow) {
  let count = 0;
  headerRow.forEach((cell, i) => {
    if (typeof cell === "string" && /^Группа\s*\d+/i.test(cell.trim())) count = i + 1;
  });
  return count;
}

function parseExcelDate(value) {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "string") {
    const m = value.trim().match(/^(\d{2})\.(\d{2})\.(\d{4})/);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  }
  return null;
}

function slugCode(name) {
  return String(name || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-zа-я0-9]+/gi, "_")
    .slice(0, 64);
}

// ------------------------------------------------------------------ SALES ---
// Ожидаемый формат: "продажи с менеджерами, контрагентами" — детальная строка
// документа с колонками: Группа 1..4, Дата, Документ, Номенклатура,
// Код номенклатуры, Партнёр, Код контрагента, ИНН, Менеджер, Склад, Кол-во, Сумма выручки
function parseSalesFile(rows) {
  const anchorLabels = ["Код номенклатуры", "Код контрагента", "Сумма выручки"];
  const headerIdx = findHeaderRow(rows, anchorLabels);
  if (headerIdx === -1) {
    throw new Error(
      "Не удалось распознать формат файла продаж — не найдены колонки «Код номенклатуры», «Код контрагента», «Сумма выручки»."
    );
  }
  const header = rows[headerIdx];
  const skuCodeIdx = colIndex(header, "Код номенклатуры");
  const custCodeIdx = colIndex(header, "Код контрагента");
  const revenueIdx = colIndex(header, "Сумма выручки");
  const binIdx = colIndex(header, "ИНН контрагента");
  const directionIdx = 0; // "Группа 1" — верхнеуровневая группа = направление
  const groupCols = countGroupColumns(header); // 4 или 5 колонок "Группа N" — зависит от выгрузки
  const dateIdx = groupCols;
  const documentIdx = groupCols + 1;
  const skuNameIdx = groupCols + 2;
  const custNameIdx = skuCodeIdx + 1; // сразу после кода номенклатуры идёт название контрагента
  const managerIdx = binIdx > -1 ? binIdx + 1 : custCodeIdx + 2;
  const warehouseIdx = managerIdx + 1;
  const qtyIdx = warehouseIdx + 1;

  const facts = [];
  const warnings = [];
  let sourceRevenueTotal = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || row.every((c) => c === null || c === "")) continue;
    const revenue = Number(row[revenueIdx]) || 0;
    if (!row[skuCodeIdx] && !row[custCodeIdx] && !revenue) continue; // строка-подытог/пустая
    sourceRevenueTotal += revenue;
    facts.push({
      direction_raw: row[directionIdx],
      shipment_date: parseExcelDate(row[dateIdx]),
      document_id: row[documentIdx] ? String(row[documentIdx]).slice(0, 255) : null,
      sku_code: row[skuCodeIdx] ? String(row[skuCodeIdx]) : slugCode(row[skuNameIdx]),
      sku_name: row[skuNameIdx],
      customer_code: row[custCodeIdx] ? String(row[custCodeIdx]) : slugCode(row[custNameIdx]),
      customer_name: row[custNameIdx],
      bin: binIdx > -1 ? row[binIdx] : null,
      manager_name: row[managerIdx],
      warehouse: row[warehouseIdx],
      quantity: Number(row[qtyIdx]) || 0,
      revenue,
    });
  }
  return { facts, sourceRevenueTotal, warnings };
}

// ------------------------------------------------------------------ STOCK ---
// 1С отдаёт остатки в двух видах: либо с явными колонками "Номенклатура"/
// "Склад"/"Количество", либо (чаще) в том же стиле, что и продажи —
// Группа 1..N, Дата, Номенклатура, Код номенклатуры, Склад, Количество.
function parseStockFile(rows) {
  const labeledHeaderIdx = findHeaderRow(rows, ["Номенклатура", "Склад", "Количество"]);
  if (labeledHeaderIdx !== -1) {
    const header = rows[labeledHeaderIdx];
    const nameIdx = colIndex(header, "Номенклатура");
    const warehouseIdx = colIndex(header, "Склад");
    const qtyIdx = colIndex(header, "Количество");
    const brandIdx = colIndex(header, "Группа 2") > -1 ? colIndex(header, "Группа 2") : 1;
    const directionIdx = 0;

    const balances = [];
    for (let i = labeledHeaderIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row[nameIdx]) continue;
      balances.push({
        direction_raw: row[directionIdx],
        brand: row[brandIdx],
        sku_name: row[nameIdx],
        sku_code: slugCode(row[nameIdx]),
        warehouse: row[warehouseIdx],
        quantity: Number(row[qtyIdx]) || 0,
      });
    }
    return { balances };
  }

  // Формат "Код номенклатуры" + "Количество" (тот же стиль, что и в файле продаж)
  const codeHeaderIdx = findHeaderRow(rows, ["Код номенклатуры", "Количество"]);
  if (codeHeaderIdx === -1) {
    throw new Error(
      "Не удалось распознать формат файла остатков — не найдены колонки «Номенклатура»/«Склад»/«Количество» или «Код номенклатуры»/«Количество»."
    );
  }
  const header = rows[codeHeaderIdx];
  const skuCodeIdx = colIndex(header, "Код номенклатуры");
  const qtyIdx = colIndex(header, "Количество");
  const groupCols = countGroupColumns(header);
  const dateIdx = groupCols;
  const skuNameIdx = groupCols + 1;
  const warehouseIdx = skuCodeIdx + 1;
  const brandIdx = colIndex(header, "Группа 2") > -1 ? colIndex(header, "Группа 2") : 1;
  const directionIdx = 0;

  const balances = [];
  for (let i = codeHeaderIdx + 1; i < rows.length; i++) {
    const row = rows[i];
    if (!row || (!row[skuCodeIdx] && !row[skuNameIdx])) continue;
    balances.push({
      direction_raw: row[directionIdx],
      brand: row[brandIdx],
      sku_name: row[skuNameIdx],
      sku_code: row[skuCodeIdx] ? String(row[skuCodeIdx]) : slugCode(row[skuNameIdx]),
      warehouse: row[warehouseIdx],
      quantity: Number(row[qtyIdx]) || 0,
      _date: row[dateIdx],
    });
  }
  return { balances };
}

// ----------------------------------------------------------------- PROFIT ---
// Ожидаемый формат: сводная книга "Валовая прибыль" (иерархия Клиент/Номенклатура
// в одной колонке с отступами через запятые, меры — Выручка/Себестоимость/
// Валовая прибыль в фиксированных последних 4 колонках). Берём только листовые строки.
function parseProfitFile(rows) {
  const headerIdx = rows.findIndex(
    (r) => Array.isArray(r) && r.some((c) => c === "Выручка") && r.some((c) => c === "Валовая прибыль")
  );
  if (headerIdx === -1) {
    throw new Error("Не удалось распознать формат файла валовой прибыли — не найдены колонки «Выручка» / «Валовая прибыль».");
  }
  const header = rows[headerIdx];
  const revenueIdx = colIndex(header, "Выручка");
  const costIdx = colIndex(header, "Себестоимость товаров");
  const profitIdx = colIndex(header, "Валовая прибыль");

  const facts = [];
  let maxDepth = 0;
  const depthOf = (label) => (String(label || "").match(/,/g) || []).length;

  // первый проход — определяем максимальную глубину вложенности (листовой уровень)
  for (let i = headerIdx + 2; i < rows.length; i++) {
    const label = rows[i]?.[0];
    if (typeof label === "string" && label.trim()) maxDepth = Math.max(maxDepth, depthOf(label));
  }

  for (let i = headerIdx + 2; i < rows.length; i++) {
    const row = rows[i];
    const label = row?.[0];
    if (typeof label !== "string" || !label.trim()) continue;
    if (label.trim().startsWith("!")) continue; // строка общего итога
    if (depthOf(label) < maxDepth) continue; // это подытог, а не листовая строка
    const revenue = Number(row[revenueIdx]) || 0;
    const cost = Number(row[costIdx]) || 0;
    const profit = Number(row[profitIdx]) || 0;
    if (!revenue && !cost && !profit) continue;
    facts.push({
      sku_name: label.replace(/,+\s*$/, "").split(",").pop().trim(),
      sku_code: slugCode(label),
      revenue,
      cost,
      profit,
      quantity: 0,
    });
  }
  return { facts };
}

// -------------------------------------------------------------- REFERENCE ---
// Сопоставляет "сырые" названия направлений/клиентов/SKU/менеджеров со
// справочниками; создаёт отсутствующие записи с флагом is_new = true.
// Важно: все новые записи одного типа отправляются ОДНИМ batch-upsert'ом
// (entities.X.bulkUpsert), а не по одной — на файле в 10 000+ строк разница
// между 1 запросом и тысячами последовательных запросов критична.
async function ensureReferenceData({ directionsRaw = [], skus = [], customers = [], managers = [] }, onProgress) {
  onProgress?.("Сверяем справочники…");
  const [existingDirections, existingSkus, existingCustomers, existingManagers] = await Promise.all([
    entities.Direction.list(),
    entities.SKU.list(),
    entities.Customer.list(),
    entities.Manager.list(),
  ]);

  const dirByRaw = new Map(existingDirections.map((d) => [d.name.toLowerCase(), d.code]));
  const newDirectionsMap = new Map(); // key -> payload
  for (const raw of directionsRaw) {
    if (!raw) continue;
    const key = String(raw).toLowerCase();
    if (dirByRaw.has(key) || newDirectionsMap.has(key)) continue;
    const code = slugCode(raw);
    newDirectionsMap.set(key, { code, name: String(raw).trim(), description: null });
    dirByRaw.set(key, code); // резолвим сразу, чтобы факты могли ссылаться на код ещё до записи в БД
  }
  if (newDirectionsMap.size) {
    await entities.Direction.bulkUpsert([...newDirectionsMap.values()], "code");
  }

  const skuByCode = new Map(existingSkus.map((s) => [s.code, s]));
  const newSkusMap = new Map();
  for (const s of skus) {
    if (!s.sku_code || skuByCode.has(s.sku_code) || newSkusMap.has(s.sku_code)) continue;
    newSkusMap.set(s.sku_code, {
      code: s.sku_code,
      name: s.sku_name || s.sku_code,
      direction_code: s.direction_code || null,
      is_new: true,
    });
  }
  if (newSkusMap.size) {
    onProgress?.(`Добавляем новые SKU (${newSkusMap.size})…`);
    await entities.SKU.bulkUpsert([...newSkusMap.values()], "code");
  }

  const custByCode = new Map(existingCustomers.map((c) => [c.code, c]));
  const newCustomersMap = new Map();
  for (const c of customers) {
    if (!c.customer_code || custByCode.has(c.customer_code) || newCustomersMap.has(c.customer_code)) continue;
    newCustomersMap.set(c.customer_code, {
      code: c.customer_code,
      name: c.customer_name || c.customer_code,
      bin: c.bin || null,
      direction_code: c.direction_code || null,
      is_new: true,
    });
  }
  if (newCustomersMap.size) {
    onProgress?.(`Добавляем новых клиентов (${newCustomersMap.size})…`);
    await entities.Customer.bulkUpsert([...newCustomersMap.values()], "code");
  }

  const mgrByCode = new Map(existingManagers.map((m) => [m.code, m]));
  const newManagersMap = new Map();
  for (const name of managers) {
    if (!name) continue;
    const code = slugCode(name);
    if (mgrByCode.has(code) || newManagersMap.has(code)) continue;
    newManagersMap.set(code, { code, name: String(name).trim(), is_new: true });
  }
  if (newManagersMap.size) {
    await entities.Manager.bulkUpsert([...newManagersMap.values()], "code");
  }

  return {
    dirByRaw,
    newDirections: newDirectionsMap.size,
    newSkus: newSkusMap.size,
    newCustomers: newCustomersMap.size,
    newManagers: newManagersMap.size,
  };
}

// ------------------------------------------------------------------- MAIN ---
export async function processImport({ file, period, reportType, userId, onProgress }) {
  const notify = onProgress || (() => {});
  const MAX_FILE_SIZE = 30 * 1024 * 1024; // 30 МБ — с большим запасом хватает на десятки тысяч строк
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`Файл слишком большой (${(file.size / 1024 / 1024).toFixed(1)} МБ). Максимум 30 МБ за раз.`);
  }

  notify("Читаем файл…");
  const rows = await toRows(file);
  const logs = [];
  const log = (level, message) => logs.push({ level, message });

  const uploadPeriod = await entities.UploadPeriod.create({
    period,
    report_type: reportType,
    file_name: file.name,
    status: "processing",
    created_by: userId,
  });

  try {
    let summary;

    if (reportType === "sales") {
      notify("Разбираем строки продаж…");
      const { facts, sourceRevenueTotal } = parseSalesFile(rows);
      const { dirByRaw, newSkus, newCustomers, newManagers } = await ensureReferenceData(
        {
          directionsRaw: facts.map((f) => f.direction_raw),
          skus: facts.map((f) => ({ sku_code: f.sku_code, sku_name: f.sku_name })),
          customers: facts.map((f) => ({ customer_code: f.customer_code, customer_name: f.customer_name, bin: f.bin })),
          managers: facts.map((f) => f.manager_name),
        },
        notify
      );

      notify("Удаляем предыдущую загрузку за этот период…");
      // идемпотентная замена: последняя выгрузка периода полностью заменяет предыдущие данные
      await entities.SalesFact.deleteByPeriod(period);

      const payload = facts.map((f) => ({
        period,
        shipment_date: f.shipment_date,
        document_id: f.document_id,
        direction_code: dirByRaw.get(String(f.direction_raw || "").toLowerCase()) || null,
        sku_code: f.sku_code,
        customer_code: f.customer_code,
        manager_code: f.manager_name ? slugCode(f.manager_name) : null,
        warehouse: f.warehouse,
        quantity: f.quantity,
        liters: 0,
        revenue: f.revenue,
        upload_period_id: uploadPeriod.id,
      }));
      notify(`Записываем ${payload.length} строк продаж…`);
      await entities.SalesFact.bulkCreate(payload);

      const insertedTotal = payload.reduce((s, r) => s + (r.revenue || 0), 0);
      const diff = Math.round((insertedTotal - sourceRevenueTotal) * 100) / 100;
      log("info", `Загружено строк: ${payload.length}`);
      log(diff === 0 ? "info" : "warning", `Сверка выручки: расхождение с исходником = ${diff}`);

      await entities.UploadPeriod.update(uploadPeriod.id, {
        status: "success",
        rows_processed: payload.length,
        revenue_total: insertedTotal,
        revenue_check_diff: diff,
        new_skus: newSkus,
        new_customers: newCustomers,
        new_managers: newManagers,
      });

      summary = {
        report_type: "sales",
        records: payload.length,
        revenue_fact: insertedTotal,
        revenue_source: sourceRevenueTotal,
        revenue_diff: diff,
        new_skus: newSkus,
        new_customers: newCustomers,
        new_managers: newManagers,
      };
    } else if (reportType === "stock") {
      notify("Разбираем строки остатков…");
      const { balances } = parseStockFile(rows);
      const { dirByRaw, newSkus } = await ensureReferenceData(
        {
          directionsRaw: balances.map((b) => b.direction_raw),
          skus: balances.map((b) => ({ sku_code: b.sku_code, sku_name: b.sku_name })),
        },
        notify
      );

      notify("Удаляем предыдущую загрузку за этот период…");
      await entities.StockBalance.deleteByPeriod(period);
      const payload = balances.map((b) => ({
        period,
        warehouse: b.warehouse,
        brand: b.brand,
        direction_code: dirByRaw.get(String(b.direction_raw || "").toLowerCase()) || null,
        sku_code: b.sku_code,
        sku_name: b.sku_name,
        quantity: b.quantity,
        upload_period_id: uploadPeriod.id,
      }));
      notify(`Записываем ${payload.length} строк остатков…`);
      await entities.StockBalance.bulkCreate(payload);
      log("info", `Загружено строк остатков: ${payload.length}`);

      await entities.UploadPeriod.update(uploadPeriod.id, {
        status: "success",
        rows_processed: payload.length,
        new_skus: newSkus,
      });

      summary = {
        report_type: "stock",
        records: payload.length,
        total_quantity: payload.reduce((s, r) => s + (r.quantity || 0), 0),
        warehouses: new Set(payload.map((r) => r.warehouse)).size,
        directions: new Set(payload.map((r) => r.brand)).size,
      };
    } else if (reportType === "profit") {
      notify("Разбираем строки прибыли…");
      const { facts } = parseProfitFile(rows);
      notify("Удаляем предыдущую загрузку за этот период…");
      await entities.ProfitFact.deleteByPeriod(period);
      const payload = facts.map((f) => ({
        period,
        sku_code: f.sku_code,
        revenue: f.revenue,
        cost: f.cost,
        profit: f.profit,
        quantity: f.quantity,
        upload_period_id: uploadPeriod.id,
      }));
      notify(`Записываем ${payload.length} строк прибыли…`);
      await entities.ProfitFact.bulkCreate(payload);
      log("info", `Загружено строк прибыли: ${payload.length}`);

      await entities.UploadPeriod.update(uploadPeriod.id, { status: "success", rows_processed: payload.length });

      summary = {
        report_type: "profit",
        records: payload.length,
        total_revenue: payload.reduce((s, r) => s + (r.revenue || 0), 0),
        total_cost: payload.reduce((s, r) => s + (r.cost || 0), 0),
        total_profit: payload.reduce((s, r) => s + (r.profit || 0), 0),
      };
    } else {
      throw new Error(`Неизвестный тип отчёта: ${reportType}`);
    }

    for (const l of logs) {
      await entities.BuildLog.create({ upload_period_id: uploadPeriod.id, level: l.level, message: l.message });
    }

    return summary;
  } catch (err) {
    await entities.UploadPeriod.update(uploadPeriod.id, { status: "error", error_message: err.message });
    await entities.BuildLog.create({ upload_period_id: uploadPeriod.id, level: "error", message: err.message });
    throw err;
  }
}
