import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import axios from "axios";

import { authApi } from "../api/auth";
import {
  hasStoredAuthSession,
  refreshAccessToken,
  setAccessToken,
  storeCsrfToken,
} from "../api/client";
import type { PublicUser } from "../api/types";

interface AuthContextValue {
  user: PublicUser | null;
  isBootstrapping: boolean;
  login: (input: { identifier: string; password: string }) => Promise<void>;
  register: (input: {
    name: string;
    email?: string;
    phone?: string;
    password: string;
  }) => Promise<void>;
  googleLogin: (idToken: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const requireCustomer = (user: PublicUser): PublicUser => {
  if (user.role !== "customer") {
    throw new Error(
      "This portal is for customers. Staff should use the staff application.",
    );
  }
  return user;
};

const RESTORE_RETRY_DELAYS_MS = [1500, 4000];
const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Restores the session from the refresh cookie. Only a definitive 401/403 means "signed out".
 * Temporary failures (server restarting or cold-starting, 5xx, timeouts, offline) are retried
 * instead of logging the customer out.
 */
const restoreSession = async (
  isActive: () => boolean,
): Promise<PublicUser | null> => {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return (await refreshAccessToken()).user;
    } catch (error) {
      const status = axios.isAxiosError(error)
        ? error.response?.status
        : undefined;

      // Only a definitive authentication failure means the session has expired.
      if (status === 401 || status === 403) {
        return null;
      }

      const retryDelay = RESTORE_RETRY_DELAYS_MS[attempt];

      // Keep the error as a temporary failure instead of treating it as logout.
      if (retryDelay === undefined || !isActive()) {
        throw error;
      }

      await wait(retryDelay);
    }
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState(true);
  const queryClient = useQueryClient();

  const userRef = useRef<PublicUser | null>(null);
  userRef.current = user;

  useEffect(() => {
    let active = true;
    const apply = (restored: PublicUser | null) => {
      if (active) setUser(restored?.role === "customer" ? restored : null);
    };

    if (!hasStoredAuthSession()) {
      setIsBootstrapping(false);
    } else {
      void restoreSession(() => active)
        .then(apply)
        .catch((error) => {
          console.error("Session restoration temporarily failed:", error);
        })
        .finally(() => {
          if (active) setIsBootstrapping(false);
        });
    }

    const expire = () => {
      setUser(null);
      queryClient.removeQueries({ queryKey: ["customer"] });
    };
    // If the server was unreachable at startup, try again when the connection or the tab comes back.
    const retryRestore = () => {
      if (!active || userRef.current || !hasStoredAuthSession()) return;

      void restoreSession(() => active)
        .then(apply)
        .catch((error) => {
          console.error("Session retry temporarily failed:", error);
        });
    };
    window.addEventListener("salon:session-expired", expire);
    window.addEventListener("online", retryRestore);
    window.addEventListener("focus", retryRestore);
    return () => {
      active = false;
      window.removeEventListener("salon:session-expired", expire);
      window.removeEventListener("online", retryRestore);
      window.removeEventListener("focus", retryRestore);
    };
  }, [queryClient]);

  const login = useCallback(
    async (input: { identifier: string; password: string }) => {
      const result = await authApi.login(input);
      try {
        setUser(requireCustomer(result.user));
      } catch (error) {
        await authApi.logout();
        throw error;
      }
    },
    [],
  );

  const register = useCallback(
    async (input: {
      name: string;
      email?: string;
      phone?: string;
      password: string;
    }) => {
      const result = await authApi.register(input);
      setUser(requireCustomer(result.user));
    },
    [],
  );

  const googleLogin = useCallback(async (idToken: string) => {
    const result = await authApi.google(idToken);
    setUser(requireCustomer(result.user));
  }, []);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    setAccessToken(null);
    storeCsrfToken(null);
    setUser(null);
    queryClient.removeQueries({ queryKey: ["customer"] });
  }, [queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isBootstrapping, login, register, googleLogin, logout }),
    [user, isBootstrapping, login, register, googleLogin, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
