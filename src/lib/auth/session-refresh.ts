import type { SessionRefreshResult } from "@/lib/api/auth";

// The backend session JWT lives days (JWT_SESSION_TTL); renewing it every 15 minutes while the app is open
// keeps pushing that expiry forward, so only long inactivity logs people out.
export const SESSION_REFRESH_INTERVAL_MS = 15 * 60 * 1000;
// How often we check whether a renewal is due. Checking is free (no request), and a short period avoids
// timer drift making a renewal wait a whole extra interval.
export const SESSION_REFRESH_CHECK_MS = 60 * 1000;

export const LAST_SESSION_REFRESH_KEY = "sophium:lastSessionRefreshAt";

export type SessionRefreshClock = {
	now: () => number;
	isVisible: () => boolean;
};

// Last renewal time, shared by every tab so they do not each renew on their own schedule.
export type SessionRefreshStore = {
	get: () => number | null;
	set: (timestamp: number) => void;
};

export type SessionRefresherOptions = {
	refresh: () => Promise<SessionRefreshResult>;
	onUnauthenticated: () => void;
	clock: SessionRefreshClock;
	store: SessionRefreshStore;
};

export type SessionRefresher = {
	/** Renews if 15 minutes or more passed since the last renewal and the app is visible. */
	refreshIfDue: () => Promise<void>;
	stop: () => void;
};

export function createSessionRefresher(options: SessionRefresherOptions): SessionRefresher {
	const { refresh, onUnauthenticated, clock, store } = options;
	let inFlight: Promise<void> | null = null;
	let stopped = false;

	const isDue = () => {
		const last = store.get();
		const elapsed = last === null ? Infinity : clock.now() - last;
		// A timestamp from the future (device clock moved back) would otherwise block renewals.
		return elapsed < 0 || elapsed >= SESSION_REFRESH_INTERVAL_MS;
	};

	const run = async () => {
		const result = await refresh();
		if (stopped) return;
		if (result === "refreshed") {
			store.set(clock.now());
		} else if (result === "unauthenticated") {
			stopped = true;
			onUnauthenticated();
		}
	};

	return {
		refreshIfDue: () => {
			if (inFlight) return inFlight;
			if (stopped || !clock.isVisible() || !isDue()) return Promise.resolve();

			inFlight = run().finally(() => {
				inFlight = null;
			});
			return inFlight;
		},
		stop: () => {
			stopped = true;
		},
	};
}

// localStorage can throw (private mode, storage disabled): fall back to memory, which still covers this tab.
export function createBrowserRefreshStore(): SessionRefreshStore {
	let memory: number | null = null;

	return {
		get: () => {
			try {
				const raw = window.localStorage.getItem(LAST_SESSION_REFRESH_KEY);
				const value = raw === null ? null : Number(raw);
				return value !== null && Number.isFinite(value) ? value : memory;
			} catch {
				return memory;
			}
		},
		set: (timestamp) => {
			memory = timestamp;
			try {
				window.localStorage.setItem(LAST_SESSION_REFRESH_KEY, String(timestamp));
			} catch {
				// Memory fallback already holds it.
			}
		},
	};
}
