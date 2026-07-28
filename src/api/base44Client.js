// Совместимый слой: раньше здесь был сгенерированный клиент Base44 SDK.
// Теперь весь бэкенд — Supabase (Auth + Postgres + Storage), но остальной код
// приложения продолжает вызывать `base44.auth.*` и `base44.entities.*`,
// поэтому мы сохраняем ту же форму объекта.
import { supabase } from "@/lib/supabaseClient";
import { entities } from "@/lib/entities";

async function fetchProfile(userId) {
  const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (error) throw error;
  return data;
}

async function buildUser(authUser) {
  if (!authUser) return null;
  let profile = null;
  try {
    profile = await fetchProfile(authUser.id);
  } catch (e) {
    // profiles может ещё не существовать сразу после регистрации — не блокируем логин
    console.warn("Не удалось загрузить профиль:", e.message);
  }
  return {
    id: authUser.id,
    email: authUser.email,
    full_name: profile?.full_name || authUser.user_metadata?.full_name || null,
    role: profile?.role || "user",
    direction_code: profile?.direction_code || null,
    created_date: authUser.created_at,
  };
}

const auth = {
  async me() {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) {
      const err = new Error(error?.message || "Не авторизован");
      err.status = 401;
      throw err;
    }
    return buildUser(data.user);
  },

  async loginViaEmailPassword(email, password) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return buildUser(data.user);
  },

  async register({ email, password, full_name }) {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: full_name ? { full_name } : undefined },
    });
    if (error) throw error;
    return data;
  },

  // Подтверждение email 6-значным кодом (Supabase Email OTP, type: 'signup')
  async verifyOtp({ email, otpCode }) {
    const { data, error } = await supabase.auth.verifyOtp({ email, token: otpCode, type: "signup" });
    if (error) throw error;
    return { access_token: data?.session?.access_token };
  },

  async resendOtp(email) {
    const { error } = await supabase.auth.resend({ type: "signup", email });
    if (error) throw error;
  },

  async loginWithProvider(provider, redirectPath = "/") {
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}${redirectPath}` },
    });
    if (error) throw error;
  },

  async resetPasswordRequest(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw error;
  },

  // Используется только когда есть активная recovery-сессия (переход по ссылке из письма)
  async resetPassword({ newPassword }) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw error;
  },

  setToken() {
    // Supabase хранит сессию сам (localStorage), явная установка токена не требуется.
  },

  logout(redirectUrl) {
    supabase.auth.signOut().finally(() => {
      if (redirectUrl) window.location.href = "/login";
    });
  },

  redirectToLogin() {
    window.location.href = "/login";
  },
};

// Загрузка файлов в Supabase Storage (бакет "imports", см. README/миграции)
const integrations = {
  Core: {
    async UploadFile({ file }) {
      const path = `${Date.now()}-${file.name}`.replace(/\s+/g, "_");
      const { error } = await supabase.storage.from("imports").upload(path, file, { upsert: false });
      if (error) throw error;
      const { data } = supabase.storage.from("imports").getPublicUrl(path);
      return { file_url: data.publicUrl, path };
    },
  },
};

// Серверные функции Base44 (processImport и т.п.) заменены клиентской обработкой
// в src/lib/importProcessor.js — см. src/pages/Import.jsx.
const functions = {
  invoke() {
    throw new Error(
      "base44.functions.invoke больше не используется — импорт обрабатывается на клиенте (см. src/lib/importProcessor.js)."
    );
  },
};

export const base44 = { auth, entities, integrations, functions };
