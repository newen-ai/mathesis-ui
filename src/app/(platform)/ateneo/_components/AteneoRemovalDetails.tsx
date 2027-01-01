"use client";

import { useTranslation } from "react-i18next";
import type { AteneoRemovalInfo } from "@/lib/api/ateneo";
import { resolveDateLocale } from "@/lib/utils/relative-time";

type AteneoRemovalDetailsProps = AteneoRemovalInfo & {
  deletedAt: string;
  className?: string;
};

// "Retirado por <admin> · <fecha>" plus the admin's reason. Older backends send neither field:
// then only the date is shown, without a reason line, since "Sin motivo" would be a guess.
export function AteneoRemovalDetails({ removedBy, reason, deletedAt, className }: AteneoRemovalDetailsProps) {
  const { t, i18n } = useTranslation("ateneo");
  const date = new Date(deletedAt).toLocaleDateString(resolveDateLocale(i18n.language));
  const hasRemovalInfo = removedBy !== undefined;
  const actorName = removedBy
    ? [removedBy.firstName, removedBy.lastName].filter(Boolean).join(" ").trim() || t("membersPanel.adminFallback")
    : t("membersPanel.adminFallback");

  return (
    <div className={`text-scale-2 text-[var(--text-secondary)] ${className ?? ""}`}>
      <p>
        {hasRemovalInfo
          ? t("membersPanel.moderation.removedBy", { name: actorName, date })
          : t("membersPanel.moderation.removedOn", { date })}
      </p>
      {hasRemovalInfo ? (
        <p className="mt-0.5 line-clamp-3 break-words">
          {reason ? t("membersPanel.moderation.reason", { reason }) : t("membersPanel.moderation.noReason")}
        </p>
      ) : null}
    </div>
  );
}
