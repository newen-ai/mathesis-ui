"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { getSessionAccessDecision, type SessionState } from "@/lib/api/auth";
import {
  buildLoginPath,
  normalizePathname,
  resolveSessionGateRedirect,
} from "@/lib/auth/session-gate-redirect";
import { useSessionRefresh } from "@/lib/auth/useSessionRefresh";
import { LegalAcceptanceGate } from "./LegalAcceptanceGate";

type SessionGateProps = {
  children: ReactNode;
};

export function SessionGate({ children }: SessionGateProps) {
  const pathname = usePathname();
  const [sessionState, setSessionState] = useState<SessionState | "checking">(
    "checking"
  );
  const [isCheckingSession, setIsCheckingSession] = useState(true);
  // Signed-in users who have not accepted the current Terms / Privacy Policy see the acceptance screen first.
  const [needsLegalAcceptance, setNeedsLegalAcceptance] = useState(false);

  const loginPath = useMemo(() => buildLoginPath(pathname), [pathname]);

  useSessionRefresh(sessionState === "authenticated");

  useEffect(() => {
    let isMounted = true;
    const replaceLocation = (targetPath: string) => {
      if (normalizePathname(pathname) === normalizePathname(targetPath)) {
        return;
      }

      window.location.replace(targetPath);
    };
    const finishAndRedirect = (targetPath: string) => {
      setIsCheckingSession(false);
      replaceLocation(targetPath);
    };

    const verifySession = async () => {
      const accessDecision = await getSessionAccessDecision();
      const nextSessionState = accessDecision.sessionState;
      if (!isMounted) return;

      setSessionState(nextSessionState);

      const redirectTarget = resolveSessionGateRedirect(
        accessDecision,
        pathname,
        loginPath
      );

      if (redirectTarget) {
        finishAndRedirect(redirectTarget);
        return;
      }

      setNeedsLegalAcceptance(
        nextSessionState === "authenticated" && accessDecision.hasAcceptedCurrentLegalDocuments === false
      );
      setIsCheckingSession(false);
    };

    void verifySession();

    return () => {
      isMounted = false;
    };
  }, [loginPath, pathname]);

  if (isCheckingSession || sessionState === "checking") {
    return (
      <div className="sophium-shell flex min-h-screen items-center justify-center px-4">
        <div className="sophium-card w-full max-w-md p-6 text-center">
          <p className="font-display text-2xl font-semibold text-[var(--text-primary)]">
            Verificando sesión
          </p>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Estamos validando tu acceso seguro a Sophium.
          </p>
        </div>
      </div>
    );
  }

  if (sessionState === "unauthenticated") {
    return null;
  }

  if (needsLegalAcceptance) {
    return <LegalAcceptanceGate onAccepted={() => setNeedsLegalAcceptance(false)} />;
  }

  return (
    <>
      {sessionState === "unknown" ? (
        <div className="sticky top-0 z-50 border-b border-[var(--pending-line)] bg-[var(--pending-soft)] px-4 py-1 text-center text-xs font-medium text-[var(--pending-500)] backdrop-blur-sm">
          Reconectando sesión...
        </div>
      ) : null}
      {children}
    </>
  );
}
