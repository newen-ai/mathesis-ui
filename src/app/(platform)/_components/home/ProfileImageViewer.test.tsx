import "@/lib/i18n";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyProfile } from "../../_lib/constants";
import type { Profile } from "../../_lib/types";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("../TopBar", () => ({ TopBar: () => null }));
vi.mock("./ProfileAboutCard", () => ({ ProfileAboutCard: () => null }));
vi.mock("./ExperienceCard", () => ({ ExperienceCard: () => null }));
vi.mock("./EducationCard", () => ({ EducationCard: () => null }));
vi.mock("./InteresesCard", () => ({ InteresesCard: () => null }));

const hookState: { profile: Profile; canEditProfile: boolean } = { profile: emptyProfile, canEditProfile: true };

vi.mock("../../_lib/hooks/useProfessionalProfile", () => ({
  useProfessionalProfile: () => ({
    profile: hookState.profile,
    sortedExperiences: [],
    sortedEducations: [],
    activeProfileId: null,
    currentUserId: "user-1",
    canEditProfile: hookState.canEditProfile,
    isViewingOwnProfileAsMember: false,
    isProfileLoading: false,
    isSavingProfile: false,
    profileSaveError: null,
    needsProfileInitialization: false,
    isProfileUnavailable: false,
    isSavingExperiences: false,
    experienceSaveError: null,
    isSavingEducations: false,
    educationSaveError: null,
    userDisplayName: "Ada Lovelace",
    initials: "AL",
    badges: [],
    onSaveProfile: vi.fn(async () => ({ ok: true })),
    onSaveExperienceOperations: vi.fn(),
    onSaveEducationOperations: vi.fn(),
    clearProfileSaveError: vi.fn(),
    clearExperienceSaveError: vi.fn(),
    clearEducationSaveError: vi.fn(),
    refetchProfile: vi.fn(),
  }),
}));

const { ProfileView } = await import("./ProfileView");

const AVATAR_URL = "https://example.com/avatar.png";
const BANNER_URL = "https://example.com/banner.png";

let inputClicks: HTMLInputElement[] = [];
let clickSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  hookState.profile = { ...emptyProfile, imagenPerfilUrl: AVATAR_URL, imagenBannerUrl: BANNER_URL };
  hookState.canEditProfile = true;
  inputClicks = [];
  // jsdom can't open a native file dialog: record which hidden file input got clicked instead.
  clickSpy = vi.spyOn(HTMLInputElement.prototype, "click").mockImplementation(function (this: HTMLInputElement) {
    inputClicks.push(this);
  });
});

afterEach(() => {
  clickSpy.mockRestore();
});

describe("ProfileView own header images", () => {
  it("opens the full-size viewer for the profile photo instead of the file picker", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);

    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));

    const dialog = screen.getByRole("dialog", { name: "Tu foto de perfil" });
    expect(dialog.querySelector("img")?.getAttribute("src")).toBe(AVATAR_URL);
    expect(inputClicks).toHaveLength(0);
  });

  it("opens the viewer with the banner image", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);

    await user.click(screen.getByRole("button", { name: "Ver imagen de banner" }));

    const dialog = screen.getByRole("dialog", { name: "Tu imagen de banner" });
    expect(dialog.querySelector("img")?.getAttribute("src")).toBe(BANNER_URL);
  });

  it("goes straight to the file picker when there is no image", async () => {
    hookState.profile = { ...emptyProfile };
    const user = userEvent.setup();
    render(<ProfileView />);

    await user.click(screen.getByRole("button", { name: "Cambiar imagen de perfil" }));
    await user.click(screen.getByRole("button", { name: "Cambiar imagen de banner" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inputClicks).toHaveLength(2);
    expect(inputClicks[0]).not.toBe(inputClicks[1]);
  });

  it("shows the actions on the image itself, not apart from it", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);
    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));

    const image = screen.getByRole("img", { name: "Tu foto de perfil" });
    const toolbar = screen.getByRole("toolbar", { name: "Acciones de la imagen" });
    expect(toolbar.parentElement).toBe(image.parentElement);
    expect(toolbar.parentElement).not.toBe(screen.getByRole("dialog"));
    expect(toolbar.contains(screen.getByRole("button", { name: "Cambiar imagen de perfil" }))).toBe(true);
    expect(toolbar.contains(screen.getByRole("button", { name: "Cerrar vista de imagen" }))).toBe(true);
  });

  it("closes with the X button, without a visible 'Cerrar' text", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);
    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));

    const closeButton = screen.getByRole("button", { name: "Cerrar vista de imagen" });
    expect(closeButton.textContent).toBe("");
    expect(screen.queryByText(/Cerrar/)).toBeNull();

    await user.click(closeButton);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes with Escape", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);
    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("closes when tapping outside the image but not on the image", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);
    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));

    const dialog = screen.getByRole("dialog");
    await user.click(screen.getByRole("img", { name: "Tu foto de perfil" }));
    expect(screen.getByRole("dialog")).toBe(dialog);

    await user.click(dialog);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("'Cambiar imagen' closes the viewer and opens the matching file picker", async () => {
    const user = userEvent.setup();
    render(<ProfileView />);

    await user.click(screen.getByRole("button", { name: "Ver foto de perfil" }));
    await user.click(screen.getByRole("button", { name: "Cambiar imagen de perfil" }));
    const avatarInput = inputClicks[0];

    await user.click(screen.getByRole("button", { name: "Ver imagen de banner" }));
    await user.click(screen.getByRole("button", { name: "Cambiar imagen de banner" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(inputClicks).toHaveLength(2);
    expect(avatarInput).not.toBe(inputClicks[1]);
  });
});
