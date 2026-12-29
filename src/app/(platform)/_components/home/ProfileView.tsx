"use client";

import { ChangeEvent, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslation } from "react-i18next";
import { ReportDialog, type ReportTarget } from "@/app/(platform)/_components/ReportDialog";
import { toast } from "sonner";
import {
  navItems,
} from "../../_lib/constants";
import { useProfessionalProfile } from "../../_lib/hooks/useProfessionalProfile";
import type { Profile } from "../../_lib/types";
import { blockUser } from "@/lib/api/block";
import { MENSA_ARGENTINA_LOGO_SRC } from "@/lib/assets";
import { formatBadgeSlug } from "@/lib/utils/badge";
import { getCropDrawRect, INITIAL_CROP_STATE, type CropState, type Size } from "@/lib/utils/image-crop";
import { TopBar } from "../TopBar";
import { EducationCard } from "./EducationCard";
import { ExperienceCard } from "./ExperienceCard";
import { CropZoomSlider, getFrameContentSize, ImageCropFrame } from "./ImageCropFrame";
import { InteresesCard } from "./InteresesCard";
import { ProfileAboutCard } from "./ProfileAboutCard";
import { ProfileBasicInfoModal } from "./ProfileBasicInfoModal";
import { ProfileImageViewer, type ProfileImageKind } from "./ProfileImageViewer";
import { ProfileInitializationView } from "./ProfileInitializationView";

type ProfileEditSection = "basicInfo" | "about" | "experience" | "education" | "interests";

const AVATAR_PREVIEW_SIZE = 220;
const AVATAR_EXPORT_SIZE = 512;
const AVATAR_FRAME_FALLBACK: Size = { width: AVATAR_PREVIEW_SIZE, height: AVATAR_PREVIEW_SIZE };
// Theme tokens (not bg-white / navy text) so the crop editors follow dark mode like the other dialogs.
const EDITOR_DIALOG_CLASS =
  "max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl";
const EDITOR_TITLE_CLASS = "font-display text-scale-4 font-semibold text-[var(--heading-primary)]";
const EDITOR_SECONDARY_BUTTON_CLASS =
  "inline-flex items-center rounded-xl border border-[var(--line)] px-4 py-2 text-scale-2 font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-70";

type CropEditorState = {
  sourceDataUrl: string;
  imageSize: Size;
  crop: CropState;
};

type AvatarEditorState = CropEditorState;

type BannerEditorState = CropEditorState & {
  targetWidth: number;
  targetHeight: number;
};

function isMensaArgentinaBadge(slug: string): boolean {
  const normalized = slug.trim().toLowerCase();
  return normalized === "mensa_argentina" || normalized === "mensa_ar";
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("No se pudo leer el archivo"));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("No se pudo cargar la imagen"));
    image.src = src;
  });
}

async function readImageForEditor(file: File): Promise<CropEditorState> {
  const sourceDataUrl = await fileToDataUrl(file);
  const image = await loadImage(sourceDataUrl);
  return {
    sourceDataUrl,
    imageSize: { width: image.naturalWidth, height: image.naturalHeight },
    crop: INITIAL_CROP_STATE,
  };
}

function getBannerTargetSize(editor: BannerEditorState): Size {
  return { width: editor.targetWidth, height: editor.targetHeight };
}

function measureFrame(node: HTMLElement | null, fallback: Size): Size {
  if (!node) {
    return fallback;
  }
  const size = getFrameContentSize(node);
  return size.width > 0 && size.height > 0 ? size : fallback;
}

/** Draws exactly what the editor frame shows (same clamped geometry) into a canvas of `output` size. */
async function renderCropFromEditor(state: CropEditorState, frame: Size, output: Size): Promise<string> {
  const image = await loadImage(state.sourceDataUrl);
  const canvas = document.createElement("canvas");
  canvas.width = output.width;
  canvas.height = output.height;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("No se pudo preparar el lienzo de imagen");
  }

  const rect = getCropDrawRect(state.crop, state.imageSize, frame);
  const factorX = output.width / frame.width;
  const factorY = output.height / frame.height;
  context.drawImage(image, rect.left * factorX, rect.top * factorY, rect.width * factorX, rect.height * factorY);

  return canvas.toDataURL("image/jpeg", 0.92);
}

/** Eye when tapping opens the full-size view, camera when it goes straight to the file picker. */
function HeaderImageIcon({ hasImage, className }: { hasImage: boolean; className: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {hasImage ? (
        <>
          <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
          <circle cx="12" cy="12" r="3" />
        </>
      ) : (
        <>
          <path d="M4 7h3l2-2h6l2 2h3v12H4z" />
          <circle cx="12" cy="13" r="3" />
        </>
      )}
    </svg>
  );
}

function buildHeadline(puesto: string, empresa: string, city: string, fallback: string) {
  const firstPart = [puesto, empresa].filter((item) => item.trim().length > 0).join(" · ");
  if (!firstPart && !city) {
    return fallback;
  }
  if (!city) {
    return firstPart;
  }
  if (!firstPart) {
    return city;
  }
  return `${firstPart} · ${city}`;
}

export function ProfileView() {
  const { t } = useTranslation("profile");
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const router = useRouter();
  const bannerInputRef = useRef<HTMLInputElement | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const headerActionsContainerRef = useRef<HTMLDivElement | null>(null);
  const bannerDisplayRef = useRef<HTMLDivElement | null>(null);
  const bannerPreviewRef = useRef<HTMLDivElement | null>(null);
  const avatarPreviewRef = useRef<HTMLDivElement | null>(null);
  const [activeEditSection, setActiveEditSection] = useState<ProfileEditSection | null>(null);
  const [avatarEditor, setAvatarEditor] = useState<AvatarEditorState | null>(null);
  const [bannerEditor, setBannerEditor] = useState<BannerEditorState | null>(null);
  const [headerImageError, setHeaderImageError] = useState<string | null>(null);
  const [viewedImageKind, setViewedImageKind] = useState<ProfileImageKind | null>(null);
  const [isHeaderActionsOpen, setIsHeaderActionsOpen] = useState(false);
  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [blockReasonNote, setBlockReasonNote] = useState("");
  const [isBlockingUser, setIsBlockingUser] = useState(false);

  const {
    profile,
    sortedExperiences,
    sortedEducations,
    activeProfileId,
    currentUserId,
    canEditProfile,
    isViewingOwnProfileAsMember,
    isProfileLoading,
    isSavingProfile,
    profileSaveError,
    needsProfileInitialization,
    isProfileUnavailable,
    isSavingExperiences,
    experienceSaveError,
    isSavingEducations,
    educationSaveError,
    userDisplayName,
    initials,
    badges,
    onSaveProfile,
    onSaveExperienceOperations,
    onSaveEducationOperations,
    clearProfileSaveError,
    clearExperienceSaveError,
    clearEducationSaveError,
    refetchProfile,
  } = useProfessionalProfile();

  const headline = buildHeadline(
    profile.puesto,
    profile.empresaActual,
    profile.locationCity,
    t("profileView.headlineFallback")
  );

  const headerImageUrls: Record<ProfileImageKind, string> = {
    avatar: profile.imagenPerfilUrl.trim(),
    banner: profile.imagenBannerUrl.trim(),
  };

  const openHeaderImagePicker = (kind: ProfileImageKind) => {
    (kind === "avatar" ? avatarInputRef : bannerInputRef).current?.click();
  };

  // With an image, tapping it shows it full size first; without one, it goes straight to the picker.
  const onHeaderImageClick = (kind: ProfileImageKind) => {
    if (headerImageUrls[kind]) {
      setViewedImageKind(kind);
      return;
    }
    openHeaderImagePicker(kind);
  };

  const onCloseImageViewer = useCallback(() => setViewedImageKind(null), []);

  const onStartSectionEdit = (section: ProfileEditSection) => {
    setActiveEditSection(section);
  };

  const onCloseSectionEdit = () => {
    setActiveEditSection(null);
  };

  useEffect(() => {
    if (!isHeaderActionsOpen) {
      return;
    }

    const onPointerDown = (event: MouseEvent) => {
      const targetNode = event.target as Node;

      if (!headerActionsContainerRef.current?.contains(targetNode)) {
        setIsHeaderActionsOpen(false);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsHeaderActionsOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isHeaderActionsOpen]);

  useEffect(() => {
    if (!isBlockModalOpen) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isBlockingUser) {
        setIsBlockModalOpen(false);
      }
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isBlockModalOpen, isBlockingUser]);

  const onBlockProfileUser = async () => {
    setIsHeaderActionsOpen(false);
    setIsBlockModalOpen(true);
  };

  const onConfirmBlockProfileUser = async () => {
    if (!activeProfileId || isBlockingUser) {
      return;
    }

    setIsBlockingUser(true);

    try {
      const normalizedReason = blockReasonNote.trim();
      await blockUser(activeProfileId, normalizedReason.length > 0 ? normalizedReason : undefined);
      toast.success(t("profileView.toasts.userBlocked"));
      setIsBlockModalOpen(false);
      setBlockReasonNote("");
      await refetchProfile();
    } catch {
      toast.error(t("profileView.errors.blockUser"));
    } finally {
      setIsBlockingUser(false);
    }
  };

  const saveHeaderImageProfile = async (nextProfile: Profile) => {
    setHeaderImageError(null);
    const result = await onSaveProfile(nextProfile);
    if (!result.ok) {
      setHeaderImageError(result.message ?? t("profileView.errors.saveImage"));
    }
  };

  const onBannerFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setHeaderImageError(t("profileView.errors.invalidBannerImage"));
      return;
    }

    try {
      const editorImage = await readImageForEditor(file);
      const bannerRect = bannerDisplayRef.current?.getBoundingClientRect();
      const targetWidth = Math.max(1, Math.round(bannerRect?.width ?? 1280));
      const targetHeight = Math.max(1, Math.round(bannerRect?.height ?? 208));
      setBannerEditor({ ...editorImage, targetWidth, targetHeight });
      setHeaderImageError(null);
    } catch {
      setHeaderImageError(t("profileView.errors.processBannerImage"));
    }
  };

  const onAvatarFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!file.type.startsWith("image/")) {
      setHeaderImageError(t("profileView.errors.invalidProfileImage"));
      return;
    }

    try {
      setAvatarEditor(await readImageForEditor(file));
      setHeaderImageError(null);
    } catch {
      setHeaderImageError(t("profileView.errors.processProfileImage"));
    }
  };

  const onConfirmAvatarEditor = async () => {
    if (!avatarEditor) return;

    try {
      const frame = measureFrame(avatarPreviewRef.current, AVATAR_FRAME_FALLBACK);
      const finalAvatar = await renderCropFromEditor(avatarEditor, frame, {
        width: AVATAR_EXPORT_SIZE,
        height: AVATAR_EXPORT_SIZE,
      });
      await saveHeaderImageProfile({
        ...profile,
        imagenPerfilUrl: finalAvatar,
      });
      setAvatarEditor(null);
    } catch {
      setHeaderImageError(t("profileView.errors.prepareProfileImage"));
    }
  };

  const onConfirmBannerEditor = async () => {
    if (!bannerEditor) return;

    try {
      const frame = measureFrame(bannerPreviewRef.current, getBannerTargetSize(bannerEditor));
      const output: Size = {
        width: Math.min(3840, Math.max(960, bannerEditor.targetWidth * 3)),
        height: Math.min(2160, Math.max(320, bannerEditor.targetHeight * 3)),
      };
      const finalBanner = await renderCropFromEditor(bannerEditor, frame, output);
      await saveHeaderImageProfile({
        ...profile,
        imagenBannerUrl: finalBanner,
      });
      setBannerEditor(null);
    } catch {
      setHeaderImageError(t("profileView.errors.prepareBannerImage"));
    }
  };

  if (needsProfileInitialization) {
    return (
      <ProfileInitializationView
        isSaving={isSavingProfile}
        saveError={profileSaveError}
        onSave={onSaveProfile}
        onClearSaveError={clearProfileSaveError}
      />
    );
  }

  if (isProfileUnavailable) {
    return (
      <div className="sophium-shell min-h-screen">
        <TopBar navItems={navItems} />
        <main className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-5 lg:px-8">
          <section className="sophium-card px-6 py-10 text-center sm:px-8">
            <h1 className="font-display text-scale-5 font-semibold text-[var(--heading-primary)]">
              {t("profileView.unavailable.title")}
            </h1>
            <p className="mx-auto mt-3 max-w-2xl text-scale-3 text-[var(--text-secondary)]">
              {t("profileView.unavailable.description")}
            </p>
          </section>
        </main>
      </div>
    );
  }

  return (
    <div className="sophium-shell min-h-screen">
      <TopBar navItems={navItems} />

      <main className="mx-auto w-full max-w-7xl space-y-3 px-3 py-4 sm:px-6 sm:py-5 lg:px-8">
        <section className="sophium-card">
          <div className="group relative">
            <div
              ref={bannerDisplayRef}
              className={`h-36 sm:h-52 ${profile.imagenBannerUrl.trim() ? "bg-[var(--surface-muted)]" : "bg-[linear-gradient(135deg,#0e2d4d,#21476e)]"}`}
              style={
                profile.imagenBannerUrl.trim()
                  ? {
                      backgroundImage: `url(${profile.imagenBannerUrl.trim()})`,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }
                  : undefined
              }
            />
            {canEditProfile ? (
              <button
                type="button"
                onClick={() => onHeaderImageClick("banner")}
                disabled={isSavingProfile}
                className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition hover:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed"
                aria-label={t(headerImageUrls.banner ? "profileView.aria.viewBannerImage" : "profileView.aria.changeBannerImage")}
              >
                <span className="inline-flex items-center gap-2 rounded-full border border-white/40 bg-black/35 px-4 py-2 text-scale-2 font-semibold">
                  <HeaderImageIcon hasImage={Boolean(headerImageUrls.banner)} className="h-4 w-4" />
                  {t(headerImageUrls.banner ? "profileView.actions.viewBanner" : "profileView.actions.changeBanner")}
                </span>
              </button>
            ) : null}
          </div>
          <div className="relative px-4 pb-3 pt-3 sm:px-7 sm:pb-4 sm:pt-4">
            <div className="group absolute -top-10 left-4 flex h-20 w-20 items-center justify-center overflow-hidden rounded-full border-4 border-white bg-[#102e4b] text-[1.5rem] font-semibold text-[var(--brand-500)] sm:-top-14 sm:left-7 sm:h-28 sm:w-28 sm:border-[6px] sm:text-[2rem]">
              {profile.imagenPerfilUrl.trim() ? (
                <div
                  role="img"
                  aria-label={t("profileView.aria.profilePhotoOf", { name: userDisplayName })}
                  className="h-full w-full bg-cover bg-center"
                  style={{ backgroundImage: `url(${profile.imagenPerfilUrl.trim()})` }}
                />
              ) : (
                initials || "M"
              )}
              {canEditProfile ? (
                <button
                  type="button"
                  onClick={() => onHeaderImageClick("avatar")}
                  disabled={isSavingProfile}
                  className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 transition hover:opacity-100 group-hover:opacity-100 disabled:cursor-not-allowed"
                  aria-label={t(headerImageUrls.avatar ? "profileView.aria.viewProfileImage" : "profileView.aria.changeProfileImage")}
                >
                  <HeaderImageIcon hasImage={Boolean(headerImageUrls.avatar)} className="h-5 w-5" />
                </button>
              ) : null}
            </div>

            <div className="mt-10 flex flex-wrap items-end justify-between gap-2 sm:mt-14 sm:gap-3">
              <div>
                <h1 className="font-display text-scale-4 font-semibold leading-tight text-[var(--navy-900)] sm:text-scale-5">
                  {userDisplayName}
                </h1>
                {badges.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 sm:gap-2">
                    {badges.map((slug, index) => (
                      <div
                        key={`${slug}-${index}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[var(--line-strong)] bg-[var(--brand-50)] px-[0.55rem] py-[0.22rem] text-scale-1 font-semibold text-[var(--brand-700)]"
                      >
                        {isMensaArgentinaBadge(slug) ? (
                          <span
                            aria-hidden="true"
                            className="h-[0.62rem] w-[0.62rem] shrink-0 -translate-y-[1px] bg-contain bg-center bg-no-repeat"
                            style={{ backgroundImage: `url(${MENSA_ARGENTINA_LOGO_SRC})` }}
                          />
                        ) : (
                          <span aria-hidden="true" className="leading-none">
                            ∫
                          </span>
                        )}
                        <span>{formatBadgeSlug(slug)}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
                <p className="mt-1.5 text-scale-2 text-[var(--text-primary)] sm:mt-2 sm:text-scale-3">{headline}</p>
              </div>

              {canEditProfile ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      clearProfileSaveError();
                      onStartSectionEdit("basicInfo");
                    }}
                    disabled={isProfileLoading}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-[0.34rem] text-scale-2 font-semibold text-[var(--brand-700)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-70 sm:gap-2 sm:px-4 sm:py-[0.38rem]"
                  >
                    <span aria-hidden="true">✎</span>
                    {t("profileView.actions.editProfile")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUserId) {
                        return;
                      }

                      router.push(`/perfil?userId=${encodeURIComponent(currentUserId)}`);
                    }}
                    disabled={!currentUserId}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-500)] px-3 py-[0.34rem] text-scale-2 font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)] disabled:cursor-not-allowed disabled:opacity-70 sm:gap-2 sm:px-4 sm:py-[0.38rem]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-[0.86rem] w-[0.86rem] sm:h-[0.95rem] sm:w-[0.95rem]"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6Z" />
                      <circle cx="12" cy="12" r="3" />
                    </svg>
                    {t("profileView.actions.viewAsMember")}
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-[2rem] w-[2rem] items-center justify-center rounded-[0.5rem] border border-[var(--line)] text-scale-3 text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] sm:h-[2.4rem] sm:w-[2.4rem] sm:rounded-[0.55rem] sm:text-scale-4"
                    aria-label={t("profileView.aria.moreOptions")}
                  >
                    ···
                  </button>
                </div>
              ) : isViewingOwnProfileAsMember ? (
                <button
                  type="button"
                  onClick={() => router.push("/perfil")}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-500)] px-3 py-[0.34rem] text-scale-2 font-semibold text-[var(--navy-900)] transition hover:bg-[var(--brand-300)] sm:gap-2 sm:px-4 sm:py-[0.38rem]"
                >
                  <span aria-hidden="true">✎</span>
                  {t("profileView.actions.backToEditMode")}
                </button>
              ) : activeProfileId ? (
                <div ref={headerActionsContainerRef} className="relative z-40">
                  <button
                    type="button"
                    onClick={() => setIsHeaderActionsOpen((current) => !current)}
                    aria-label={t("profileView.aria.moreOptions")}
                    aria-haspopup="menu"
                    aria-expanded={isHeaderActionsOpen}
                    className="inline-flex h-[2rem] w-[2rem] items-center justify-center rounded-[0.5rem] border border-[var(--line)] text-scale-3 text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] sm:h-[2.4rem] sm:w-[2.4rem] sm:rounded-[0.55rem] sm:text-scale-4"
                  >
                    ...
                  </button>

                  {isHeaderActionsOpen ? (
                    <div
                      role="menu"
                      className="absolute right-0 top-[calc(100%+0.55rem)] z-50 min-w-52 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-2xl"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          void onBlockProfileUser();
                        }}
                        disabled={isBlockingUser}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-scale-2 font-semibold text-[var(--text-primary)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-70"
                      >
                        <span className="text-[var(--text-secondary)]" aria-hidden="true">
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                            <circle cx="12" cy="12" r="8" />
                            <path d="m7 7 10 10" />
                          </svg>
                        </span>
                        <span>{isBlockingUser ? t("profileView.actions.blocking") : t("profileView.actions.block")}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIsHeaderActionsOpen(false);
                          if (activeProfileId) {
                            setReportTarget({ type: "PROFILE", id: activeProfileId });
                          }
                        }}
                        className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-scale-2 font-semibold text-[var(--danger-500)] transition hover:bg-[var(--surface-2)]"
                      >
                        <span aria-hidden="true">
                          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9">
                            <path d="M6 4.5v15" />
                            <path d="M6 5.5h9l-1.2 3 1.2 3H6" />
                          </svg>
                        </span>
                        <span>{t("profileView.actions.report")}</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>

            {headerImageError ? (
              <p className="mt-2 max-w-xl rounded-lg border border-[var(--danger-line)] bg-[var(--danger-soft)] px-3 py-2 text-scale-2 font-semibold text-[var(--danger-500)]">
                {headerImageError}
              </p>
            ) : null}
          </div>
        </section>

        <section className="sophium-fade-up-delay sophium-profile-stack space-y-2">
          <ProfileAboutCard
            profile={profile}
            canEdit={canEditProfile}
            isEditingMode={activeEditSection === "about"}
            isLoading={isProfileLoading}
            isSaving={isSavingProfile}
            saveError={profileSaveError}
            onSave={onSaveProfile}
            onClearSaveError={clearProfileSaveError}
            onStartEditing={() => onStartSectionEdit("about")}
            onCloseEditing={onCloseSectionEdit}
          />
          <ExperienceCard
            experiences={sortedExperiences}
            canEdit={canEditProfile}
            isEditingMode={activeEditSection === "experience"}
            defaultLocation={profile.locationCity}
            isSaving={isSavingExperiences}
            saveError={experienceSaveError}
            onSaveOperations={onSaveExperienceOperations}
            onClearSaveError={clearExperienceSaveError}
            onStartEditing={() => onStartSectionEdit("experience")}
            onCloseEditing={onCloseSectionEdit}
          />
          <EducationCard
            educations={sortedEducations}
            canEdit={canEditProfile}
            isEditingMode={activeEditSection === "education"}
            isSaving={isSavingEducations}
            saveError={educationSaveError}
            onSaveOperations={onSaveEducationOperations}
            onClearSaveError={clearEducationSaveError}
            onStartEditing={() => onStartSectionEdit("education")}
            onCloseEditing={onCloseSectionEdit}
          />
          <InteresesCard
            profile={profile}
            canEdit={canEditProfile}
            isEditingMode={activeEditSection === "interests"}
            isSaving={isSavingProfile || isSavingExperiences || isSavingEducations}
            saveError={profileSaveError}
            onSave={onSaveProfile}
            onClearSaveError={clearProfileSaveError}
            onStartEditing={() => onStartSectionEdit("interests")}
            onCloseEditing={onCloseSectionEdit}
          />
        </section>

        <input
          ref={bannerInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onBannerFileChange}
        />
        <input
          ref={avatarInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={onAvatarFileChange}
        />
      </main>

      {bannerEditor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-3">
          <div className={`max-w-3xl ${EDITOR_DIALOG_CLASS}`}>
            <h3 className={EDITOR_TITLE_CLASS}>
              {t("profileView.bannerEditor.title")}
            </h3>
            <p className="mt-1 text-scale-2 text-[var(--text-secondary)]">
              {t("profileView.bannerEditor.description")}
            </p>

            <div className="mt-4 flex flex-col items-center">
              <ImageCropFrame
                frameRef={bannerPreviewRef}
                imageSrc={bannerEditor.sourceDataUrl}
                imageSize={bannerEditor.imageSize}
                value={bannerEditor.crop}
                onChange={(crop) => setBannerEditor((current) => (current ? { ...current, crop } : current))}
                fallbackFrameSize={getBannerTargetSize(bannerEditor)}
                ariaLabel={t("profileView.aria.bannerPreview")}
                className="relative w-full max-w-[900px] overflow-hidden rounded-xl border border-[var(--line)] bg-[#173A5C]"
                style={{ aspectRatio: `${bannerEditor.targetWidth} / ${bannerEditor.targetHeight}` }}
              />
              <CropZoomSlider
                value={bannerEditor.crop}
                onChange={(crop) => setBannerEditor((current) => (current ? { ...current, crop } : current))}
                ariaLabel={t("profileView.aria.zoom")}
              />
            </div>

            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-scale-2 font-medium text-[var(--text-secondary)]">
              {t("profileView.bannerEditor.tip")}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onConfirmBannerEditor}
                disabled={isSavingProfile}
                className="inline-flex items-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-scale-2 font-semibold text-white transition hover:bg-[var(--brand-800)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSavingProfile ? t("common.saving") : t("profileView.actions.saveBanner")}
              </button>
              <button
                type="button"
                onClick={() => bannerInputRef.current?.click()}
                disabled={isSavingProfile}
                className={EDITOR_SECONDARY_BUTTON_CLASS}
              >
                {t("profileView.actions.changeImage")}
              </button>
              <button
                type="button"
                onClick={() => setBannerEditor(null)}
                disabled={isSavingProfile}
                className={EDITOR_SECONDARY_BUTTON_CLASS}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {avatarEditor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 px-3">
          <div className={`max-w-xl ${EDITOR_DIALOG_CLASS}`}>
            <h3 className={EDITOR_TITLE_CLASS}>
              {t("profileView.avatarEditor.title")}
            </h3>
            <p className="mt-1 text-scale-2 text-[var(--text-secondary)]">
              {t("profileView.avatarEditor.description")}
            </p>

            <div className="mt-4 flex flex-col items-center">
              <ImageCropFrame
                frameRef={avatarPreviewRef}
                imageSrc={avatarEditor.sourceDataUrl}
                imageSize={avatarEditor.imageSize}
                value={avatarEditor.crop}
                onChange={(crop) => setAvatarEditor((current) => (current ? { ...current, crop } : current))}
                fallbackFrameSize={AVATAR_FRAME_FALLBACK}
                ariaLabel={t("profileView.aria.profilePreview")}
                className="relative h-[220px] w-[220px] overflow-hidden rounded-full border-4 border-white bg-[#102e4b] shadow-[0_0_0_1px_rgba(15,23,42,0.15)]"
              />
              <CropZoomSlider
                value={avatarEditor.crop}
                onChange={(crop) => setAvatarEditor((current) => (current ? { ...current, crop } : current))}
                ariaLabel={t("profileView.aria.zoom")}
              />
            </div>

            <div className="mt-5 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-scale-2 font-medium text-[var(--text-secondary)]">
              {t("profileView.avatarEditor.tip")}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onConfirmAvatarEditor}
                disabled={isSavingProfile}
                className="inline-flex items-center rounded-xl bg-[var(--brand-700)] px-4 py-2 text-scale-2 font-semibold text-white transition hover:bg-[var(--brand-800)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isSavingProfile ? t("common.saving") : t("profileView.actions.saveImage")}
              </button>
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                disabled={isSavingProfile}
                className={EDITOR_SECONDARY_BUTTON_CLASS}
              >
                {t("profileView.actions.changeImage")}
              </button>
              <button
                type="button"
                onClick={() => setAvatarEditor(null)}
                disabled={isSavingProfile}
                className={EDITOR_SECONDARY_BUTTON_CLASS}
              >
                {t("common.cancel")}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {canEditProfile && activeEditSection === "basicInfo" ? (
        <ProfileBasicInfoModal
          profile={profile}
          completionCounts={{ experiences: sortedExperiences.length, educations: sortedEducations.length }}
          isSaving={isSavingProfile}
          saveError={profileSaveError}
          onSave={onSaveProfile}
          onClose={() => {
            clearProfileSaveError();
            onCloseSectionEdit();
          }}
        />
      ) : null}

      {canEditProfile && viewedImageKind && headerImageUrls[viewedImageKind] ? (
        <ProfileImageViewer
          kind={viewedImageKind}
          imageUrl={headerImageUrls[viewedImageKind]}
          disabled={isSavingProfile}
          onClose={onCloseImageViewer}
          onChangeImage={() => {
            setViewedImageKind(null);
            openHeaderImagePicker(viewedImageKind);
          }}
        />
      ) : null}

      <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />

      {isBlockModalOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 px-3"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !isBlockingUser) {
              setIsBlockModalOpen(false);
            }
          }}
        >
          <div className="w-full max-w-xl rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5 shadow-2xl sm:p-6">
            <h3 className="font-display text-scale-4 font-semibold text-[var(--heading-primary)]">
              {t("profileView.blockModal.title")}
            </h3>
            <p className="mt-2 text-scale-3 leading-relaxed text-[var(--text-secondary)]">
              {t("profileView.blockModal.description")}
            </p>

            <label className="mt-4 block text-scale-2 font-semibold text-[var(--text-primary)]" htmlFor="block-reason-note">
              {t("profileView.blockModal.noteLabel")}
            </label>
            <textarea
              id="block-reason-note"
              value={blockReasonNote}
              onChange={(event) => setBlockReasonNote(event.target.value)}
              maxLength={400}
              rows={4}
              placeholder={t("profileView.blockModal.notePlaceholder")}
              className="mt-2 w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-scale-3 text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-secondary)]"
            />
            <p className="mt-1 text-right text-scale-1 text-[var(--text-secondary)]">
              {blockReasonNote.length}/400
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsBlockModalOpen(false)}
                disabled={isBlockingUser}
                className="inline-flex items-center rounded-xl border border-[var(--line)] px-4 py-2 text-scale-2 font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {t("common.cancel")}
              </button>
              <button
                type="button"
                onClick={() => {
                  void onConfirmBlockProfileUser();
                }}
                disabled={isBlockingUser}
                className="inline-flex items-center rounded-xl bg-[var(--danger-500)] px-4 py-2 text-scale-2 font-semibold text-[var(--surface)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-70"
              >
                {isBlockingUser ? t("profileView.actions.blocking") : t("profileView.actions.block")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
