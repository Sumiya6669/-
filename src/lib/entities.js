import { supabase } from "@/lib/supabaseClient";

// Соответствие имён сущностей (как в коде приложения) таблицам Supabase
const TABLE_MAP = {
  Direction: "directions",
  SKU: "skus",
  Customer: "customers",
  Manager: "managers",
  SalesFact: "sales_facts",
  StockBalance: "stock_balances",
  ProfitFact: "profit_facts",
  UploadPeriod: "upload_periods",
  BuildLog: "build_logs",
  ReportTemplate: "report_templates",
};

const DEFAULT_LIMIT = 2000;

function parseSort(sort) {
  if (!sort) return null;
  const desc = sort.startsWith("-");
  const column = desc ? sort.slice(1) : sort;
  return { column, ascending: !desc };
}

function throwIfError(error, context) {
  if (error) {
    const err = new Error(error.message || `Ошибка Supabase (${context})`);
    err.status = error.code === "PGRST301" ? 401 : undefined;
    err.original = error;
    throw err;
  }
}

function makeEntity(tableName) {
  return {
    // entity.list(sort, limit)
    async list(sort, limit = DEFAULT_LIMIT) {
      let query = supabase.from(tableName).select("*").limit(limit);
      const s = parseSort(sort);
      if (s) query = query.order(s.column, { ascending: s.ascending });
      const { data, error } = await query;
      throwIfError(error, `${tableName}.list`);
      return data;
    },

    // entity.filter({field: value, ...}, sort, limit)
    async filter(filters = {}, sort, limit = DEFAULT_LIMIT) {
      let query = supabase.from(tableName).select("*").limit(limit);
      for (const [key, value] of Object.entries(filters || {})) {
        if (value === undefined) continue;
        if (Array.isArray(value)) {
          query = query.in(key, value);
        } else {
          query = query.eq(key, value);
        }
      }
      const s = parseSort(sort);
      if (s) query = query.order(s.column, { ascending: s.ascending });
      const { data, error } = await query;
      throwIfError(error, `${tableName}.filter`);
      return data;
    },

    async get(id) {
      const { data, error } = await supabase.from(tableName).select("*").eq("id", id).single();
      throwIfError(error, `${tableName}.get`);
      return data;
    },

    async create(payload) {
      const { data, error } = await supabase.from(tableName).insert(payload).select().single();
      throwIfError(error, `${tableName}.create`);
      return data;
    },

    // Массовая вставка (используется при импорте из Excel)
    async bulkCreate(rows) {
      if (!rows?.length) return [];
      const CHUNK = 500;
      const out = [];
      for (let i = 0; i < rows.length; i += CHUNK) {
        const chunk = rows.slice(i, i + CHUNK);
        const { data, error } = await supabase.from(tableName).insert(chunk).select();
        throwIfError(error, `${tableName}.bulkCreate`);
        out.push(...(data || []));
      }
      return out;
    },

    async update(id, payload) {
      const { data, error } = await supabase.from(tableName).update(payload).eq("id", id).select().single();
      throwIfError(error, `${tableName}.update`);
      return data;
    },

    // upsert по уникальному ключу (используется для справочников: код -> обновить/создать)
    async upsert(payload, onConflict = "code") {
      const { data, error } = await supabase.from(tableName).upsert(payload, { onConflict }).select();
      throwIfError(error, `${tableName}.upsert`);
      return data;
    },

    async delete(id) {
      const { error } = await supabase.from(tableName).delete().eq("id", id);
      throwIfError(error, `${tableName}.delete`);
      return true;
    },

    // Удаление всех строк периода (используется при переимпорте — идемпотентная замена)
    async deleteByPeriod(period, extraFilters = {}) {
      let query = supabase.from(tableName).delete().eq("period", period);
      for (const [key, value] of Object.entries(extraFilters)) {
        query = query.eq(key, value);
      }
      const { error } = await query;
      throwIfError(error, `${tableName}.deleteByPeriod`);
      return true;
    },
  };
}

export const entities = Object.fromEntries(
  Object.entries(TABLE_MAP).map(([name, table]) => [name, makeEntity(table)])
);
