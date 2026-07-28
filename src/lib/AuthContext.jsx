import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from "react";
import { supabase } from "@/lib/supabaseClient";
import { base44 } from "@/api/base44Client";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authError] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);

  const loadUser = useCallback(async () => {
    try {
      const currentUser = await base44.auth.me();
      setUser(currentUser);
      setIsAuthenticated(true);
    } catch {
      setUser(null);
      setIsAuthenticated(false);
    } finally {
      setIsLoadingAuth(false);
      setAuthChecked(true);
    }
  }, []);

  useEffect(() => {
    loadUser();
    // Supabase сам хранит и обновляет сессию; переподгружаем пользователя при её смене.
    // ВАЖНО: слушатель ставится один раз (пустой массив зависимостей) — иначе при
    // каждом ре-рендере создаётся новая подписка и начинается цикл лишних запросов.
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        loadUser();
      } else if (event === "SIGNED_OUT") {
        setUser(null);
        setIsAuthenticated(false);
        setAuthChecked(true);
        setIsLoadingAuth(false);
      }
      // TOKEN_REFRESHED специально не обрабатываем — данные профиля от этого не
      // меняются, а перезапрос через base44.auth.me() на каждое обновление токена
      // как раз и был причиной цикла запросов и 429 от Supabase.
    });
    return () => sub.subscription.unsubscribe();
  }, [loadUser]);

  const logout = useCallback((shouldRedirect = true) => {
    setUser(null);
    setIsAuthenticated(false);
    base44.auth.logout(shouldRedirect ? window.location.href : undefined);
  }, []);

  const navigateToLogin = useCallback(() => base44.auth.redirectToLogin(), []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated,
      isLoadingAuth,
      isLoadingPublicSettings: false,
      authError,
      authChecked,
      logout,
      navigateToLogin,
      checkUserAuth: loadUser,
      checkAppState: loadUser,
    }),
    [user, isAuthenticated, isLoadingAuth, authError, authChecked, logout, navigateToLogin, loadUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};
