// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const authApi = vi.hoisted(() => ({ refreshSession: vi.fn() }));
vi.mock("@/lib/api/auth", () => authApi);

import {
	createBrowserRefreshStore,
	createSessionRefresher,
	LAST_SESSION_REFRESH_KEY,
	SESSION_REFRESH_INTERVAL_MS,
	type SessionRefreshStore,
} from "./session-refresh";
import { useSessionRefresh } from "./useSessionRefresh";

const MINUTE = 60 * 1000;

function memoryStore(initial: number | null = null): SessionRefreshStore {
	let value = initial;
	return { get: () => value, set: (timestamp) => (value = timestamp) };
}

describe("createSessionRefresher", () => {
	let now = 0;
	let visible = true;
	const clock = { now: () => now, isVisible: () => visible };

	beforeEach(() => {
		now = 1_000_000;
		visible = true;
	});

	it("renews right away when there is no previous renewal, then only after 15 minutes", async () => {
		const refresh = vi.fn().mockResolvedValue("refreshed");
		const store = memoryStore();
		const refresher = createSessionRefresher({ refresh, onUnauthenticated: vi.fn(), clock, store });

		await refresher.refreshIfDue();
		expect(refresh).toHaveBeenCalledTimes(1);
		expect(store.get()).toBe(now);

		now += 14 * MINUTE;
		await refresher.refreshIfDue();
		expect(refresh).toHaveBeenCalledTimes(1);

		now += MINUTE;
		await refresher.refreshIfDue();
		expect(refresh).toHaveBeenCalledTimes(2);
	});

	it("does not renew while the app is hidden", async () => {
		const refresh = vi.fn().mockResolvedValue("refreshed");
		visible = false;
		const refresher = createSessionRefresher({ refresh, onUnauthenticated: vi.fn(), clock, store: memoryStore() });

		await refresher.refreshIfDue();

		expect(refresh).not.toHaveBeenCalled();
	});

	it("keeps a single renewal in flight", async () => {
		let resolve!: (value: "refreshed") => void;
		const refresh = vi.fn(() => new Promise<"refreshed">((r) => (resolve = r)));
		const refresher = createSessionRefresher({ refresh, onUnauthenticated: vi.fn(), clock, store: memoryStore() });

		const first = refresher.refreshIfDue();
		const second = refresher.refreshIfDue();
		resolve("refreshed");
		await Promise.all([first, second]);

		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it("reports an expired session once and stops renewing", async () => {
		const refresh = vi.fn().mockResolvedValue("unauthenticated");
		const onUnauthenticated = vi.fn();
		const refresher = createSessionRefresher({ refresh, onUnauthenticated, clock, store: memoryStore() });

		await refresher.refreshIfDue();
		now += SESSION_REFRESH_INTERVAL_MS;
		await refresher.refreshIfDue();

		expect(onUnauthenticated).toHaveBeenCalledTimes(1);
		expect(refresh).toHaveBeenCalledTimes(1);
	});

	it("retries on the next check after a failed renewal without logging out", async () => {
		const refresh = vi.fn().mockResolvedValueOnce("failed").mockResolvedValueOnce("refreshed");
		const onUnauthenticated = vi.fn();
		const store = memoryStore();
		const refresher = createSessionRefresher({ refresh, onUnauthenticated, clock, store });

		await refresher.refreshIfDue();
		expect(store.get()).toBeNull();
		await refresher.refreshIfDue();

		expect(refresh).toHaveBeenCalledTimes(2);
		expect(onUnauthenticated).not.toHaveBeenCalled();
	});

	it("renews when the stored time is in the future (device clock moved back)", async () => {
		const refresh = vi.fn().mockResolvedValue("refreshed");
		const refresher = createSessionRefresher({ refresh, onUnauthenticated: vi.fn(), clock, store: memoryStore(now + 60 * MINUTE) });

		await refresher.refreshIfDue();

		expect(refresh).toHaveBeenCalledTimes(1);
	});
});

describe("createBrowserRefreshStore", () => {
	beforeEach(() => window.localStorage.clear());

	it("shares the last renewal through localStorage", () => {
		createBrowserRefreshStore().set(1234);
		expect(createBrowserRefreshStore().get()).toBe(1234);
		expect(window.localStorage.getItem(LAST_SESSION_REFRESH_KEY)).toBe("1234");
	});

	it("ignores garbage and falls back to memory when storage throws", () => {
		window.localStorage.setItem(LAST_SESSION_REFRESH_KEY, "nope");
		const store = createBrowserRefreshStore();
		expect(store.get()).toBeNull();

		const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
			throw new Error("denied");
		});
		const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
			throw new Error("denied");
		});
		store.set(99);
		expect(store.get()).toBe(99);
		getItem.mockRestore();
		setItem.mockRestore();
	});
});

describe("useSessionRefresh", () => {
	const replace = vi.fn();
	let visibility: DocumentVisibilityState = "visible";

	const flush = async () => {
		await vi.advanceTimersByTimeAsync(0);
	};

	beforeEach(() => {
		vi.useFakeTimers();
		window.localStorage.clear();
		visibility = "visible";
		authApi.refreshSession.mockReset().mockResolvedValue("refreshed");
		replace.mockReset();
		Object.defineProperty(window, "location", {
			configurable: true,
			value: { ...window.location, pathname: "/ateneo", replace },
		});
		Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("does nothing while disabled", async () => {
		renderHook(() => useSessionRefresh(false));
		await vi.advanceTimersByTimeAsync(SESSION_REFRESH_INTERVAL_MS * 2);
		expect(authApi.refreshSession).not.toHaveBeenCalled();
	});

	it("renews on mount and every 15 minutes with the app visible", async () => {
		renderHook(() => useSessionRefresh(true));
		await flush();
		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);

		await vi.advanceTimersByTimeAsync(14 * MINUTE);
		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);

		await vi.advanceTimersByTimeAsync(MINUTE);
		expect(authApi.refreshSession).toHaveBeenCalledTimes(2);

		await vi.advanceTimersByTimeAsync(15 * MINUTE);
		expect(authApi.refreshSession).toHaveBeenCalledTimes(3);
	});

	it("skips renewals in the background and renews on returning after 15+ minutes", async () => {
		renderHook(() => useSessionRefresh(true));
		await flush();
		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);

		visibility = "hidden";
		await vi.advanceTimersByTimeAsync(40 * MINUTE);
		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);

		visibility = "visible";
		document.dispatchEvent(new Event("visibilitychange"));
		await flush();
		expect(authApi.refreshSession).toHaveBeenCalledTimes(2);
	});

	it("does not renew on returning before 15 minutes", async () => {
		renderHook(() => useSessionRefresh(true));
		await flush();

		visibility = "hidden";
		await vi.advanceTimersByTimeAsync(5 * MINUTE);
		visibility = "visible";
		document.dispatchEvent(new Event("visibilitychange"));
		await flush();

		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);
	});

	it("sends to /login when the renewal is rejected", async () => {
		authApi.refreshSession.mockResolvedValue("unauthenticated");
		renderHook(() => useSessionRefresh(true));
		await flush();

		expect(replace).toHaveBeenCalledWith("/login?next=%2Fateneo");
	});

	it("stops renewing after unmount", async () => {
		const { unmount } = renderHook(() => useSessionRefresh(true));
		await flush();
		unmount();

		await vi.advanceTimersByTimeAsync(SESSION_REFRESH_INTERVAL_MS * 2);
		document.dispatchEvent(new Event("visibilitychange"));
		await flush();

		expect(authApi.refreshSession).toHaveBeenCalledTimes(1);
	});
});
