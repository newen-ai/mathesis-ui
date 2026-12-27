import "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SearchProfileOutput } from "@/lib/api/profile";

const pushMock = vi.hoisted(() => vi.fn());
const searchProfilesMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));
vi.mock("@/lib/api/profile", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/profile")>()),
  searchProfiles: searchProfilesMock,
}));

import { TopBarSearch } from "./TopBarSearch";

const manyProfiles: SearchProfileOutput[] = Array.from({ length: 25 }, (_, index) => ({
  userId: `u${index}`,
  firstName: `Andrea ${index}`,
  lastName: "Kuczynski de la Fuente Villanueva",
  profileImageUrl: null,
}));

async function searchFor(text: string) {
  fireEvent.change(screen.getByLabelText("Buscar perfiles"), { target: { value: text } });
  await vi.advanceTimersByTimeAsync(300);
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
  searchProfilesMock.mockResolvedValue({ success: true, message: "", data: manyProfiles });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("TopBarSearch", () => {
  it("on mobile, spans the screen width and scrolls above the bottom navbar when there are many results", async () => {
    render(<TopBarSearch onNavigate={vi.fn()} />);
    await searchFor("A");
    await screen.findByText(/Andrea 24/);

    const panel = screen.getByTestId("topbar-search-results");
    expect(panel.className).toContain("fixed");
    expect(panel.className).toContain("inset-x-3");
    expect(panel.className).toContain("overflow-y-auto");
    expect(panel.className).toContain(
      "max-h-[calc(100dvh-4rem-env(safe-area-inset-top)-0.4rem-4.4rem-env(safe-area-inset-bottom)-0.5rem)]"
    );
    // Desktop keeps the panel under the input, with its own height cap.
    expect(panel.className).toContain("md:absolute");
    expect(panel.className).toContain("md:max-h-[min(70vh,32rem)]");
    expect(screen.getAllByRole("button")).toHaveLength(25);
  });

  it("shows full names in up to two lines instead of truncating them", async () => {
    render(<TopBarSearch onNavigate={vi.fn()} />);
    await searchFor("Andrea");

    const name = await screen.findByText("Andrea 0 Kuczynski de la Fuente Villanueva");
    expect(name.className).toContain("line-clamp-2");
    expect(name.className).toContain("text-scale-3");
    expect(name.className).not.toContain("truncate");
    expect(name.className).not.toContain("text-sm");
  });

  it("closes the topbar menus and opens the selected profile", async () => {
    const onNavigate = vi.fn();
    render(<TopBarSearch onNavigate={onNavigate} />);
    await searchFor("Andrea");

    fireEvent.click(await screen.findByText("Andrea 3 Kuczynski de la Fuente Villanueva"));

    expect(onNavigate).toHaveBeenCalledTimes(1);
    expect(pushMock).toHaveBeenCalledWith("/perfil?userId=u3");
    expect(screen.queryByTestId("topbar-search-results")).toBeNull();
  });

  it("shows the empty message when nothing matches", async () => {
    searchProfilesMock.mockResolvedValue({ success: true, message: "", data: [] });
    render(<TopBarSearch onNavigate={vi.fn()} />);
    await searchFor("zzz");

    expect(await screen.findByText("Sin resultados")).toBeTruthy();
  });
});
