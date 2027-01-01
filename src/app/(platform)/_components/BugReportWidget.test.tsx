import "@/lib/i18n";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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

describe("BugReportWidget drag on touch screens", () => {
  const PHONE_WIDTH = 390;
  const PHONE_HEIGHT = 800;

  // jsdom 25 has no PointerEvent: without it fireEvent drops clientX/clientY and pointerId.
  class TestPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
      this.pointerType = init.pointerType ?? "";
    }
  }

  beforeEach(() => {
    vi.stubGlobal("PointerEvent", window.PointerEvent ?? TestPointerEvent);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function renderOnPhone(pathname: string) {
    pathnameRef.current = pathname;
    Object.defineProperty(window, "innerWidth", { configurable: true, value: PHONE_WIDTH });
    Object.defineProperty(window, "innerHeight", { configurable: true, value: PHONE_HEIGHT });
    window.matchMedia = vi.fn().mockReturnValue({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() });
    render(<BugReportWidget />);
    const button = screen.getByRole("button", { name: "Abrir reportar bug" });
    // jsdom has no layout nor pointer capture: the button sits where its anchor's inline style puts it.
    button.getBoundingClientRect = () => {
      const anchor = button.parentElement as HTMLElement;
      const left = parseFloat(anchor.style.left) || 0;
      const top = parseFloat(anchor.style.top) || 0;
      return { left, top, width: 56, height: 56, right: left + 56, bottom: top + 56, x: left, y: top } as DOMRect;
    };
    button.setPointerCapture = vi.fn();
    button.releasePointerCapture = vi.fn();
    button.hasPointerCapture = vi.fn().mockReturnValue(true);
    return { button, anchor: button.parentElement as HTMLElement };
  }

  const touch = (clientX: number, clientY: number) => ({ pointerId: 1, pointerType: "touch", clientX, clientY });

  it("opts out of browser touch scrolling so a finger drag is not cancelled", () => {
    const { button } = renderOnPhone("/ateneo");
    expect(button.className).toContain("touch-none");
  });

  it("follows a finger drag and snaps to the nearest corner", () => {
    const { button, anchor } = renderOnPhone("/ateneo");
    const start = button.getBoundingClientRect();

    fireEvent.pointerDown(button, touch(start.left + 28, start.top + 28));
    fireEvent.pointerMove(button, touch(100, 200));
    fireEvent.pointerMove(button, touch(60, 150));
    fireEvent.pointerUp(button, touch(60, 150));
    fireEvent.click(button);

    expect(anchor.style.left).toBe("16px");
    expect(anchor.style.top).toBe("80px");
    expect(screen.queryByRole("button", { name: "Cerrar reportar bug" })).toBeNull();
  });

  it("still opens the form on a short tap", () => {
    const { button } = renderOnPhone("/ateneo");
    const start = button.getBoundingClientRect();

    fireEvent.pointerDown(button, touch(start.left + 28, start.top + 28));
    fireEvent.pointerMove(button, touch(start.left + 30, start.top + 30));
    fireEvent.pointerUp(button, touch(start.left + 30, start.top + 30));
    fireEvent.click(button);

    expect(screen.getAllByRole("button", { name: "Cerrar reportar bug" }).length).toBeGreaterThan(0);
  });

  it("stays pinned and scroll-friendly on routes with a fixed corner", () => {
    const { button, anchor } = renderOnPhone("/ateneo/groups");
    expect(button.className).not.toContain("touch-none");

    fireEvent.pointerDown(button, touch(44, 700));
    fireEvent.pointerMove(button, touch(300, 100));
    fireEvent.pointerUp(button, touch(300, 100));

    expect(anchor.style.left).toBe("16px");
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
