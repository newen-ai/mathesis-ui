import "@/lib/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } }));
const pathnameRef = vi.hoisted(() => ({ current: "/login" }));
vi.mock("next/navigation", () => ({
  usePathname: () => pathnameRef.current,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/lib/utils/bug-report", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/utils/bug-report")>()),
  isBugReportFeatureEnabled: () => true,
}));

const getSessionContactMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/auth")>()),
  getSessionContact: getSessionContactMock,
}));

const submitBugReportMock = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/profile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/profile")>()),
  submitBugReport: submitBugReportMock,
}));

import { getPinnedBugReportCorner } from "@/lib/utils/bug-report";
import { BugReportWidget } from "./BugReportWidget";

async function openAndFill() {
  render(<BugReportWidget />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir reportar bug" }));
  fireEvent.change(screen.getByPlaceholderText("Ej: El botón de guardar no responde"), { target: { value: "Falla" } });
  fireEvent.change(screen.getByPlaceholderText("Contanos qué hiciste, qué esperabas y qué terminó pasando."), {
    target: { value: "No carga" },
  });
}

const submitButton = () => screen.getByRole("button", { name: "Enviar reporte" });

beforeEach(() => {
  vi.clearAllMocks();
  pathnameRef.current = "/login";
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() });
  window.localStorage.clear();
  submitBugReportMock.mockResolvedValue({ success: true, message: "BUG_REPORT_CREATED" });
});

describe("BugReportWidget", () => {
  it("asks logged-out visitors for a contact email and sends it with the detected device", async () => {
    getSessionContactMock.mockResolvedValue(null);
    await openAndFill();

    const emailInput = await screen.findByPlaceholderText("tu@email.com");
    expect(screen.getByText("Hasta 1 imagen de 2 MB sin iniciar sesión.", { exact: false })).toBeInTheDocument();
    expect(screen.getByTestId("bug-report-device").textContent).not.toBe("");
    expect(submitButton()).toBeDisabled();

    fireEvent.change(emailInput, { target: { value: "  visita@example.com " } });
    expect(submitButton()).toBeEnabled();
    fireEvent.click(submitButton());

    await waitFor(() => expect(submitBugReportMock).toHaveBeenCalledTimes(1));
    const input = submitBugReportMock.mock.calls[0][0];
    expect(input.contactEmail).toBe("visita@example.com");
    expect(input.device).toMatchObject({ deviceType: expect.any(String) });
  });

  it("uses the account email for logged-in users without sending it", async () => {
    getSessionContactMock.mockResolvedValue({ id: "u1", email: "socio@example.com" });
    await openAndFill();

    expect(await screen.findByText("socio@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Email de contacto/ })).toBeNull();
    expect(screen.queryByPlaceholderText("tu@email.com")).toBeNull();
    fireEvent.click(submitButton());

    await waitFor(() => expect(submitBugReportMock).toHaveBeenCalledTimes(1));
    expect(submitBugReportMock.mock.calls[0][0].contactEmail).toBeUndefined();
    expect(submitBugReportMock.mock.calls[0][0].captchaToken).toBeUndefined();
  });
});

describe("BugReportWidget position by route", () => {
  const PHONE_WIDTH = 390;

  function renderOnPhone(pathname: string) {
    pathnameRef.current = pathname;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: PHONE_WIDTH });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    render(<BugReportWidget />);
    return screen.getByRole("button", { name: "Abrir reportar bug" }).parentElement as HTMLElement;
  }

  it("moves to the bottom-left on the mobile groups explorer, leaving the right corner to the create button", () => {
    const anchor = renderOnPhone("/ateneo/groups");
    expect(anchor.style.left).toBe("16px");
  });

  it("stays at the bottom-right on other mobile routes, including a group page", () => {
    const anchor = renderOnPhone("/ateneo/groups/g1");
    expect(anchor.style.left).toBe(`${PHONE_WIDTH - 16 - 56}px`);
  });
});

describe("getPinnedBugReportCorner", () => {
  it("pins bottom-left only on the groups explorer on mobile", () => {
    expect(getPinnedBugReportCorner("/ateneo/groups", true)).toBe("bottom-left");
    expect(getPinnedBugReportCorner("/ateneo/groups/", true)).toBe("bottom-left");
    expect(getPinnedBugReportCorner("/ateneo/groups", false)).toBeNull();
    expect(getPinnedBugReportCorner("/ateneo/groups/g1", true)).toBeNull();
    expect(getPinnedBugReportCorner("/ateneo", true)).toBeNull();
  });
});
