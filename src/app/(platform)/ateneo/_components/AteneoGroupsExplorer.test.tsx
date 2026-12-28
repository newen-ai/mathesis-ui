import "@/lib/i18n";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AteneoGroup } from "@/lib/api/ateneo";

const pushMock = vi.hoisted(() => vi.fn());
const toastInfoMock = vi.hoisted(() => vi.fn());
const listAteneoGroupsMock = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
  useSearchParams: () => new URLSearchParams("tab=mine"),
}));
vi.mock("sonner", () => ({ toast: { info: toastInfoMock, success: vi.fn(), error: vi.fn(), warning: vi.fn() } }));
vi.mock("../../_components/TopBar", () => ({ TopBar: () => null }));
vi.mock("@/lib/api/ateneo", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/ateneo")>()),
  listAteneoGroups: listAteneoGroupsMock,
}));

import { AteneoGroupsExplorer } from "./AteneoGroupsExplorer";

const memberGroup = {
  id: "g1",
  name: "Lógica",
  subtitle: "",
  activity: "",
  memberCount: 3,
  activityStatus: "ACTIVE",
  isMember: true,
  isOfficial: false,
  icon: "community",
} as unknown as AteneoGroup;

beforeEach(() => {
  vi.clearAllMocks();
  listAteneoGroupsMock.mockResolvedValue({ data: { groups: [memberGroup] } });
});

describe("AteneoGroupsExplorer", () => {
  it("links the mobile floating + to the create-group page instead of a 'coming soon' toast", async () => {
    render(<AteneoGroupsExplorer />);
    await screen.findByText("Lógica");

    const floatingCreate = screen.getByRole("link", { name: "Crear grupo" });
    expect(floatingCreate).toHaveAttribute("href", "/ateneo/create");
    // Fully above the mobile navbar, safe area included.
    expect(floatingCreate.className).toContain("bottom-[calc(4.4rem+env(safe-area-inset-bottom)+1rem)]");
    expect(screen.queryByRole("button", { name: "Crear grupo" })).toBeNull();
  });

  it("opens the group's info page from the options button", async () => {
    render(<AteneoGroupsExplorer />);
    fireEvent.click(await screen.findByRole("button", { name: "Opciones de Lógica" }));

    expect(pushMock).toHaveBeenCalledWith("/ateneo/groups/g1/info");
    expect(toastInfoMock).not.toHaveBeenCalled();
  });
});
