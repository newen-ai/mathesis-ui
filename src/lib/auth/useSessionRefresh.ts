"use client";

import { useEffect } from "react";
import { refreshSession } from "@/lib/api/auth";
import { buildLoginPath } from "@/lib/auth/session-gate-redirect";
import {
	createBrowserRefreshStore,
	createSessionRefresher,
	SESSION_REFRESH_CHECK_MS,
} from "@/lib/auth/session-refresh";

/**
 * Keeps the session alive while the app is open: renews it every 15 minutes with the tab visible, and on
 * returning to the tab if 15 minutes or more passed. A rejected renewal sends to /login.
 */
export function useSessionRefresh(enabled: boolean): void {
	useEffect(() => {
		if (!enabled) return;

		const refresher = createSessionRefresher({
			refresh: refreshSession,
			onUnauthenticated: () => window.location.replace(buildLoginPath(window.location.pathname)),
			clock: { now: () => Date.now(), isVisible: () => document.visibilityState === "visible" },
			store: createBrowserRefreshStore(),
		});
		const check = () => void refresher.refreshIfDue();

		check();
		const intervalId = window.setInterval(check, SESSION_REFRESH_CHECK_MS);
		document.addEventListener("visibilitychange", check);

		return () => {
			refresher.stop();
			window.clearInterval(intervalId);
			document.removeEventListener("visibilitychange", check);
		};
	}, [enabled]);
}
