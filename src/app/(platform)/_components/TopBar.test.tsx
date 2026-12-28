import "@/lib/i18n";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The topbar loads session, counters and groups on mount; keep them pending so the test only sees the layout.
const pending = vi.hoisted(() => () => new Promise<never>(() => {}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));
vi.mock("@/lib/api/admin", () => ({
  checkCompaniesAdminAccess: pending,
  cancelCompaniesMembershipRequest: pending,
  createCompaniesMembershipRequest: pending,
  getCompaniesMembershipState: pending,
}));
vi.mock("@/lib/api/auth", () => ({ getSessionAccessDecision: pending, logout: pending }));
vi.mock("@/lib/api/chat", () => ({ listMyChats: pending }));
vi.mock("@/lib/api/notifications", () => ({
  listNotifications: pending,
  onNotificationsUnreadCountUpdated: () => () => {},
}));
vi.mock("@/lib/api/ateneo", () => ({
  listAteneoGroups: pending,
  onAteneoGroupsChanged: () => () => {},
}));
vi.mock("@/lib/api/profile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/profile")>()),
  getMyProfile: pending,
  searchProfiles: pending,
}));

import { TopBar } from "./TopBar";

describe("TopBar", () => {
  it("shows only the Sophium symbol on mobile and the full lockup from md up", () => {
    const { container } = render(<TopBar navItems={[]} />);

    const logoLink = container.querySelector(".sophium-nav-logo");
    const images = Array.from(logoLink?.querySelectorAll("img") ?? []);
    const symbol = images.find((img) => img.getAttribute("src")?.includes("sophium-symbol-gold"));
    const lockup = images.find((img) => img.getAttribute("src")?.includes("sophium-horizontal"));

    expect(symbol?.className).toContain("md:hidden");
    expect(symbol?.getAttribute("alt")).toBe("Sophium");
    expect(lockup?.className).toMatch(/(^|\s)hidden(\s|$)/);
    expect(lockup?.className).toContain("md:block");
    expect(screen.getByLabelText("Buscar perfiles")).toBeTruthy();
  });
});
