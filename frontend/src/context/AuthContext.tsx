import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiRequest, getAuthToken, setAuthToken } from "../api/client";
import type { User, UserRole } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (payload: {
    email: string;
    full_name: string;
    password: string;
    role: UserRole;
    vehicle_number: string;
    vehicle_type: string;
  }) => Promise<User>;
  logout: () => void;
  quickSwitchDemo: (role: UserRole) => Promise<User>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEMO_EMAILS: Record<UserRole, string> = {
  customer: "customer@parkiq.demo",
  operator: "operator@parkiq.demo",
  admin: "admin@parkiq.demo",
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setLoading(false);
      return;
    }
    apiRequest<User>("/api/auth/me")
      .then((u) => setUser(u))
      .catch(() => {
        setAuthToken(null);
        setUser(null);
      })
      .finally(() => setLoading(false));
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const res = await apiRequest<{ access_token: string; user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    setAuthToken(res.access_token);
    setUser(res.user);
    return res.user;
  }, []);

  const register = useCallback(
    async (payload: {
      email: string;
      full_name: string;
      password: string;
      role: UserRole;
      vehicle_number: string;
      vehicle_type: string;
    }) => {
      const res = await apiRequest<{ access_token: string; user: User }>("/api/auth/register", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setAuthToken(res.access_token);
      setUser(res.user);
      return res.user;
    },
    []
  );

  const quickSwitchDemo = useCallback(
    async (role: UserRole) => {
      return login(DEMO_EMAILS[role], "ParkIQ@2026");
    },
    [login]
  );

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, quickSwitchDemo }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
