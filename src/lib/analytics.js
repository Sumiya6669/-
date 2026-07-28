import { base44 } from "@/api/base44Client";

const FETCH_LIMIT = 50000;

export function getUserDirection(user) {
  return user?.data?.direction_code || user?.direction_code || null;
}

export function userScopedFilters(user) {
  const dir = getUserDirection(user);
  return user?.role !== "admin" && dir ? { direction_code: dir } : {};
}

export async function fetchAllFacts(filters = {}) {
  const data = await base44.entities.SalesFact.filter(filters, "-shipment_date", FETCH_LIMIT);
  return data || [];
}

export async function fetchStockBalances(filters = {}) {
  const data = await base44.entities.StockBalance.filter(filters, "-created_date", FETCH_LIMIT);
  return data || [];
}

export async function fetchProfitFacts(filters = {}) {
  const data = await base44.entities.ProfitFact.filter(filters, "-created_date", FETCH_LIMIT);
  return data || [];
}

export async function fetchReferenceMaps() {
  const [directions, skus, customers, managers] = await Promise.all([
    base44.entities.Direction.list(),
    base44.entities.SKU.list(),
    base44.entities.Customer.list(),
    base44.entities.Manager.list(),
  ]);
  return {
    directions: directions || [],
    skus: skus || [],
    customers: customers || [],
    managers: managers || [],
    directionName: (code) => directions?.find((d) => d.code === code)?.name || code || "—",
    directionByCode: Object.fromEntries((directions || []).map((d) => [d.code, d])),
    skuByCode: Object.fromEntries((skus || []).map((s) => [s.code, s])),
    customerByCode: Object.fromEntries((customers || []).map((c) => [c.code, c])),
    managerByCode: Object.fromEntries((managers || []).map((m) => [m.code, m])),
    skuName: (code) => skus?.find((s) => s.code === code)?.name || code || "—",
    customerName: (code) => customers?.find((c) => c.code === code)?.name || code || "—",
    managerName: (code) => managers?.find((m) => m.code === code)?.name || code || "—",
  };
}

export function aggregateKpis(facts) {
  const revenue = facts.reduce((s, f) => s + (f.revenue || 0), 0);
  const liters = facts.reduce((s, f) => s + (f.liters || 0), 0);
  const quantity = facts.reduce((s, f) => s + (f.quantity || f.liters || 0), 0);
  const customers = new Set(facts.map((f) => f.customer_code).filter(Boolean)).size;
  const documents = new Set(facts.map((f) => f.document_id).filter(Boolean)).size;
  return { revenue, liters, quantity, customers, documents, records: facts.length };
}

export function revenueByPeriod(facts) {
  const map = {};
  for (const f of facts) {
    map[f.period] = (map[f.period] || 0) + (f.revenue || 0);
  }
  return Object.entries(map)
    .map(([period, revenue]) => ({ period, revenue }))
    .sort((a, b) => a.period.localeCompare(b.period));
}

export function revenueByDirection(facts, directionName) {
  const map = {};
  for (const f of facts) {
    const code = f.direction_code || "other";
    if (!map[code]) map[code] = { direction_code: code, revenue: 0, liters: 0, quantity: 0, documents: new Set(), customers: new Set() };
    map[code].revenue += f.revenue || 0;
    map[code].liters += f.liters || 0;
    map[code].quantity += f.quantity || f.liters || 0;
    if (f.document_id) map[code].documents.add(f.document_id);
    if (f.customer_code) map[code].customers.add(f.customer_code);
  }
  return Object.values(map)
    .map((d) => ({
      ...d,
      direction_name: directionName(d.direction_code),
      documents: d.documents.size,
      customers: d.customers.size,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

export function topByField(facts, field, labelFn, limit = 8) {
  const map = {};
  for (const f of facts) {
    const key = f[field];
    if (!key) continue;
    if (!map[key]) map[key] = { key, revenue: 0, liters: 0, quantity: 0, documents: new Set() };
    map[key].revenue += f.revenue || 0;
    map[key].liters += f.liters || 0;
    map[key].quantity += f.quantity || f.liters || 0;
    if (f.document_id) map[key].documents.add(f.document_id);
  }
  return Object.values(map)
    .map((d) => ({ ...d, label: labelFn(d.key), documents: d.documents.size }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, limit);
}

export function stockByWarehouse(balances) {
  const map = {};
  for (const b of balances) {
    const wh = b.warehouse || "—";
    if (!map[wh]) map[wh] = { warehouse: wh, quantity: 0, skus: new Set(), directions: new Set() };
    map[wh].quantity += b.quantity || 0;
    if (b.sku_name) map[wh].skus.add(b.sku_name);
    if (b.direction_code) map[wh].directions.add(b.direction_code);
  }
  return Object.values(map)
    .map((w) => ({ ...w, skus: w.skus.size, directions: w.directions.size }))
    .sort((a, b) => b.quantity - a.quantity);
}

export function stockByBrand(balances) {
  const map = {};
  for (const b of balances) {
    const brand = b.brand || "—";
    if (!map[brand]) map[brand] = { brand, direction_code: b.direction_code, quantity: 0, skus: new Set() };
    map[brand].quantity += b.quantity || 0;
    if (b.sku_name) map[brand].skus.add(b.sku_name);
  }
  return Object.values(map)
    .map((b) => ({ ...b, skus: b.skus.size }))
    .sort((a, b) => b.quantity - a.quantity);
}

export function profitTotals(facts) {
  const revenue = facts.reduce((s, f) => s + (f.revenue || 0), 0);
  const cost = facts.reduce((s, f) => s + (f.cost || 0), 0);
  const profit = facts.reduce((s, f) => s + (f.profit || 0), 0);
  const quantity = facts.reduce((s, f) => s + (f.quantity || 0), 0);
  const margin = revenue > 0 ? (profit / revenue) * 100 : 0;
  return { revenue, cost, profit, quantity, margin };
}

export function profitByDirection(facts, directionName) {
  const map = {};
  for (const f of facts) {
    const code = f.direction_code || "other";
    if (!map[code]) map[code] = { direction_code: code, revenue: 0, cost: 0, profit: 0, quantity: 0 };
    map[code].revenue += f.revenue || 0;
    map[code].cost += f.cost || 0;
    map[code].profit += f.profit || 0;
    map[code].quantity += f.quantity || 0;
  }
  return Object.values(map)
    .map((d) => ({
      ...d,
      direction_name: directionName(d.direction_code),
      margin: d.revenue > 0 ? (d.profit / d.revenue) * 100 : 0,
    }))
    .sort((a, b) => b.profit - a.profit);
}

export function formatMoney(value) {
  if (value == null) return "—";
  return new Intl.NumberFormat("ru-RU", { style: "currency", currency: "KZT", maximumFractionDigits: 0 }).format(value);
}

export function formatNumber(value, digits = 0) {
  if (value == null) return "—";
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: digits }).format(value);
}

export function formatCompact(value) {
  if (value == null) return "—";
  return new Intl.NumberFormat("ru-RU", { notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function periodLabel(period) {
  if (!period) return "—";
  const [y, m] = period.split("-");
  if (!m) return period;
  const months = ["Янв", "Фев", "Мар", "Апр", "Май", "Июн", "Июл", "Авг", "Сен", "Окт", "Ноя", "Дек"];
  return `${months[parseInt(m, 10) - 1]} ${y}`;
}

export function getPeriodRange(facts) {
  if (!facts.length) return { min: null, max: null };
  const periods = facts.map((f) => f.period).sort();
  return { min: periods[0], max: periods[periods.length - 1] };
}
