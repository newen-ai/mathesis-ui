"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { searchProfiles, type SearchProfileOutput } from "@/lib/api/profile";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { getTwoInitials } from "@/lib/utils/name";
import { TopBarNavIcon } from "./TopBarNavIcon";

type TopBarSearchProps = {
  // Called right before navigating to a selected profile, so the topbar can close its menus.
  onNavigate: () => void;
};

// On mobile the input is narrow (logo and menu buttons share the row), so the results panel spans the
// screen width and stops above the bottom navbar (4.4rem + safe area), scrolling inside. The topbar
// row is h-16 under the top safe area. The header's backdrop-blur makes it the containing block of
// this fixed panel; it sits at the viewport's top-left, so the offsets still match the screen.
const SEARCH_PANEL_MOBILE_CLASSES =
  "fixed inset-x-3 top-[calc(4rem+env(safe-area-inset-top)+0.4rem)] max-h-[calc(100dvh-4rem-env(safe-area-inset-top)-0.4rem-4.4rem-env(safe-area-inset-bottom)-0.5rem)]";
const SEARCH_PANEL_DESKTOP_CLASSES =
  "md:absolute md:inset-x-0 md:top-[calc(100%+0.4rem)] md:max-h-[min(70vh,32rem)]";

// Profile search box of the topbar, with its results panel.
export function TopBarSearch({ onNavigate }: TopBarSearchProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [searchText, setSearchText] = useState("");
  const [searchResults, setSearchResults] = useState<SearchProfileOutput[]>([]);
  const [searchMessage, setSearchMessage] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const normalizedSearchText = useMemo(() => searchText.trim(), [searchText]);

  const onSearchTextChange = (value: string) => {
    setSearchText(value);
    if (value.trim()) return;
    setSearchResults([]);
    setSearchMessage("");
    setIsSearching(false);
  };

  useEffect(() => {
    if (!normalizedSearchText) return;

    const controller = new AbortController();
    const timeoutId = setTimeout(async () => {
      setIsSearching(true);

      try {
        const response = await searchProfiles(normalizedSearchText, controller.signal);

        if (!response.success) {
          setSearchResults([]);
          setSearchMessage(response.message || "No se pudo buscar perfiles");
          return;
        }

        setSearchResults(response.data);
        setSearchMessage(response.data.length === 0 ? "Sin resultados" : "");
      } catch (error) {
        if (error instanceof Error && error.name === "AbortError") {
          return;
        }

        setSearchResults([]);
        setSearchMessage("No se pudo buscar perfiles");
      } finally {
        setIsSearching(false);
      }
    }, 300);

    return () => {
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, [normalizedSearchText]);

  const showSearchPanel =
    normalizedSearchText.length > 0 && (isSearching || searchResults.length > 0 || !!searchMessage);

  return (
    <div className="relative ml-2 w-full max-w-[560px] min-w-0 md:ml-4">
      <label className="sr-only" htmlFor="topbar-search">
        {t("topbar:search.label", { defaultValue: "Buscar perfiles" })}
      </label>
      <div className="flex items-center gap-2 rounded-full border border-[var(--line-strong)] bg-[var(--surface-2)] px-4 py-2.5 md:py-3">
        <span className="text-[var(--text-soft)]" aria-hidden="true">
          <TopBarNavIcon icon="search" />
        </span>
        <input
          id="topbar-search"
          type="search"
          value={searchText}
          onChange={(event) => onSearchTextChange(event.target.value)}
          placeholder={t("topbar:search.placeholder", { defaultValue: "Buscar" })}
          className="w-full bg-transparent text-base font-medium text-[var(--text-primary)] outline-none placeholder:text-[var(--text-soft)] md:text-xl"
          autoComplete="off"
        />
      </div>

      {showSearchPanel ? (
        <div
          data-testid="topbar-search-results"
          className={`${SEARCH_PANEL_MOBILE_CLASSES} ${SEARCH_PANEL_DESKTOP_CLASSES} z-40 overflow-y-auto overscroll-contain rounded-xl border border-[var(--line)] bg-[var(--surface)] p-1 shadow-lg`}
        >
          {isSearching ? (
            <p className="px-3 py-2 text-scale-2 text-[var(--text-secondary)]">{t("topbar:search.searching", { defaultValue: "Buscando..." })}</p>
          ) : null}

          {!isSearching && searchMessage ? (
            <p className="px-3 py-2 text-scale-2 text-[var(--text-secondary)]">{searchMessage}</p>
          ) : null}

          {!isSearching && searchResults.length > 0
            ? searchResults.map((profile) => (
                <button
                  key={profile.userId}
                  type="button"
                  onClick={() => {
                    const selectedName = `${profile.firstName} ${profile.lastName}`.trim();
                    setSearchText(selectedName);
                    setSearchResults([]);
                    setSearchMessage("");
                    onNavigate();
                    router.push(`/perfil?userId=${encodeURIComponent(profile.userId)}`);
                  }}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left transition hover:bg-[var(--surface-2)]"
                >
                  <UserAvatar
                    imageUrl={profile.profileImageUrl}
                    initials={getTwoInitials({
                      fullName: `${profile.firstName} ${profile.lastName}`.trim(),
                      fallback: "M",
                    })}
                    label={`Foto de perfil de ${`${profile.firstName} ${profile.lastName}`.trim()}`}
                    className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-800)]"
                    initialsClassName="text-xs font-bold text-[var(--brand-300)]"
                  />
                  <span className="line-clamp-2 min-w-0 break-words text-scale-3 font-medium text-[var(--text-primary)]">
                    {profile.firstName} {profile.lastName}
                  </span>
                </button>
              ))
            : null}
        </div>
      ) : null}
    </div>
  );
}
