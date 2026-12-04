import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { Spinner } from "@/components/ui/spinner";
import { checkIsUserLoggedIn } from "@/lib/api";
import { isLoggedIn } from "@/store/Loggedin";

interface RedirectIfAuthenticatedProps {
  children: ReactNode;
}

export function RedirectIfAuthenticated({
  children,
}: RedirectIfAuthenticatedProps) {
  const logged = isLoggedIn((state) => state.Logged);
  const makeLogged = isLoggedIn((state) => state.makeLogged);
  const makeLogout = isLoggedIn((state) => state.makeLogout);

  const [authStatus, setAuthStatus] = useState<
    "checking" | "authenticated" | "unauthenticated"
  >(() => (logged ? "authenticated" : "checking"));

  useEffect(() => {
    if (logged) return;

    let active = true;

    async function verifySession() {
      const isAuthenticated = await checkIsUserLoggedIn();
      if (!active) return;

      if (isAuthenticated) {
        makeLogged();
        setAuthStatus("authenticated");
      } else {
        makeLogout();
        setAuthStatus("unauthenticated");
      }
    }

    verifySession();

    return () => {
      active = false;
    };
  }, [logged, makeLogged, makeLogout]);

  if (authStatus === "authenticated") {
    return <Navigate to="/dashboard" replace />;
  }

  if (authStatus === "checking") {
    return (
      <div className="flex flex-col gap-3 justify-center items-center bg-gradient-to-b from-sky-50 via-white to-sky-50 min-h-screen">
        <div className="w-16 h-16 rounded-2xl bg-white shadow-xl border border-sky-100 flex items-center justify-center">
          <Spinner className="size-8 text-indigo-600" />
        </div>
        <p className="text-sm font-medium text-slate-500 animate-pulse">
          Checking session...
        </p>
      </div>
    );
  }

  return <>{children}</>;
}
