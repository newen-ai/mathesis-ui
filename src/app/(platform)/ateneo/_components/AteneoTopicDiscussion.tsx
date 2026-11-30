"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { UserProfileLink } from "@/components/ui/UserProfileLink";
import { LinkifiedText } from "@/components/ui/LinkifiedText";
import { LinkPreviewList } from "@/components/ui/LinkPreviewList";
import { PdfAttachmentCard } from "@/components/ui/PdfAttachmentCard";
import { AteneoImageCarouselModal } from "./AteneoImageCarouselModal";
import { AteneoImageMosaic } from "./AteneoImageMosaic";
import { getSessionUserId } from "@/lib/api/auth";
import { buildReplyMentionPrefill } from "../_lib/reply-prefill";
import {
  AteneoGroupMember,
  downloadAteneoTopicAttachment,
  deleteAteneoTopic,
  deleteAteneoTopicComment,
  createAteneoTopicComment,
  getAteneoGroup,
  joinAteneoGroup,
  getAteneoTopic,
  isImageMimeType,
  kickAteneoGroupMember,
  listAteneoGroupMembers,
  listAteneoTopicComments,
  moderateRemoveAteneoComment,
  moderateRemoveAteneoTopic,
  resolveAteneoAttachmentUrl,
  toggleAteneoCommentReaction,
  toggleAteneoTopicReaction,
  type AteneoComment,
  type AteneoGroup,
  type AteneoTopic
} from "@/lib/api/ateneo";
import { createRenderableImageUrlFromBlob, revokeObjectUrls } from "@/lib/utils/image-preview";
import { AteneoKickMemberModal } from "./AteneoKickMemberModal";
import { AteneoContentModerationModal } from "./AteneoContentModerationModal";
import { AteneoRelativeTime } from "./AteneoLocalizedLabels";
import { ReportDialog, type ReportTarget } from "@/app/(platform)/_components/ReportDialog";

type AteneoTopicDiscussionProps = {
  groupId: string;
  topicId: string;
};

const COMMENTS_POLLING_INTERVAL_MS = 15000;
const RECENTLY_REVEALED_HIGHLIGHT_MS = 2500;
const NEW_ROOT_THREADS_KEY = "__new-root-threads__";

function NewCommentsButton({ label, onClick, className = "" }: { label: string; onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-2 rounded-full border border-[var(--brand-500)] bg-[color:color-mix(in_srgb,var(--brand-100)_42%,var(--surface))] px-3 py-1.5 text-scale-2 font-semibold text-[var(--brand-700)] transition hover:brightness-95 ${className}`}
    >
      <span aria-hidden="true">↓</span>
      {label}
    </button>
  );
}

function FlagIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
      <path d="M6 4.5v15" />
      <path d="M6 5.5h9l-1.2 3 1.2 3H6" />
    </svg>
  );
}

function fullName(comment: AteneoComment, deletedLabel: string): string {
  if (comment.isDeletedPlaceholder) {
    return deletedLabel;
  }

  return [comment.author.firstName, comment.author.lastName].filter(Boolean).join(" ").trim() || "Usuario";
}

function mentionFromContent(content: string): string | null {
  const match = content.match(/^@(\S+)/);
  return match?.[1] ?? null;
}

export function AteneoTopicDiscussion({ groupId, topicId }: AteneoTopicDiscussionProps) {
  const router = useRouter();
  const { t } = useTranslation("ateneo");
  const deletedCommentLabel = t("discussion.deletedComment");
  const [group, setGroup] = useState<AteneoGroup | null>(null);
  const [topic, setTopic] = useState<AteneoTopic | null>(null);
  const [topicComments, setTopicComments] = useState<AteneoComment[]>([]);
  // New comments found by polling, shown only when the user asks for them.
  const [pendingComments, setPendingComments] = useState<AteneoComment[]>([]);
  const [recentlyRevealedIds, setRecentlyRevealedIds] = useState<Set<string>>(() => new Set());
  const topicCommentsRef = useRef<AteneoComment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [sessionUserId, setSessionUserId] = useState<string | null>(null);
  const [isDeletingTopic, setIsDeletingTopic] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState<number | null>(null);
  const [imagePreviewUrlById, setImagePreviewUrlById] = useState<Record<string, string>>({});
  const previewUrlsRef = useRef<string[]>([]);
  const [replyDraft, setReplyDraft] = useState<Record<string, string>>({});
  const [openReplyFor, setOpenReplyFor] = useState<string | null>(null);
  const replyTextareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [reportOpenFor, setReportOpenFor] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTarget | null>(null);
  const [groupMembersByUserId, setGroupMembersByUserId] = useState<Record<string, AteneoGroupMember>>({});
  const [kickTarget, setKickTarget] = useState<{ userId: string; name: string; sourceContext: "TOPIC" | "COMMENT"; sourceCommentId?: string } | null>(null);
  const [isKicking, setIsKicking] = useState(false);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [moderationTarget, setModerationTarget] = useState<{ kind: "topic" | "comment"; commentId?: string; authorName: string } | null>(null);
  const [isModeratingContent, setIsModeratingContent] = useState(false);

  useEffect(() => {
    if (!reportOpenFor) {
      return;
    }

    const handleDocumentMouseDown = (event: MouseEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) {
        return;
      }

      if (target instanceof Element && target.closest("[data-ateneo-overflow-root='true']")) {
        return;
      }

      setReportOpenFor(null);
    };

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setReportOpenFor(null);
      }
    };

    document.addEventListener("mousedown", handleDocumentMouseDown);
    document.addEventListener("keydown", handleDocumentKeyDown);

    return () => {
      document.removeEventListener("mousedown", handleDocumentMouseDown);
      document.removeEventListener("keydown", handleDocumentKeyDown);
    };
  }, [reportOpenFor]);

  useEffect(() => {
    let cancelled = false;

    void getSessionUserId().then((userId) => {
      if (!cancelled) {
        setSessionUserId(userId);
      }
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      setIsLoading(true);

      try {
        const [groupRes, topicRes, commentsRes] = await Promise.all([
          getAteneoGroup(groupId),
          getAteneoTopic(groupId, topicId),
          listAteneoTopicComments(groupId, topicId)
        ]);

        if (cancelled) return;

        setGroup(groupRes.data.group);
        setTopic(topicRes.data.topic);
        setTopicComments(commentsRes.data.comments);

        if (groupRes.data.group.isAdmin) {
          const membersRes = await listAteneoGroupMembers(groupId);
          if (!cancelled) {
            const byId: Record<string, AteneoGroupMember> = {};
            membersRes.data.members.forEach((member) => {
              byId[member.userId] = member;
            });
            setGroupMembersByUserId(byId);
          }
        } else {
          setGroupMembersByUserId({});
        }
      } catch {
        if (cancelled) return;
        setGroup(null);
        setTopic(null);
        setTopicComments([]);
        setGroupMembersByUserId({});
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [groupId, topicId]);

  useEffect(() => {
    topicCommentsRef.current = topicComments;
  }, [topicComments]);

  const isTopicLoaded = Boolean(topic);

  useEffect(() => {
    if (!isTopicLoaded) {
      return;
    }

    let cancelled = false;
    let isRequestInFlight = false;

    const applyPolledComments = (fetched: AteneoComment[]) => {
      const fetchedById = new Map(fetched.map((comment) => [comment.id, comment]));
      const visibleIds = new Set(topicCommentsRef.current.map((comment) => comment.id));

      // Already visible comments are refreshed in place (reactions, moderation placeholders).
      // Visible comments missing from the response are kept: a poll that started before the
      // user's own post resolves without it, and dropping it would make it flicker away.
      setTopicComments((current) => current.map((comment) => fetchedById.get(comment.id) ?? comment));
      setPendingComments(fetched.filter((comment) => !visibleIds.has(comment.id)));
    };

    const poll = async () => {
      if (document.visibilityState !== "visible" || isRequestInFlight) {
        return;
      }

      isRequestInFlight = true;
      try {
        const response = await listAteneoTopicComments(groupId, topicId);
        if (!cancelled) {
          applyPolledComments(response.data.comments);
        }
      } catch {
        // Polling is best-effort; the next tick retries.
      } finally {
        isRequestInFlight = false;
      }
    };

    const intervalId = window.setInterval(() => {
      void poll();
    }, COMMENTS_POLLING_INTERVAL_MS);

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        void poll();
      }
    };

    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [groupId, topicId, isTopicLoaded]);

  const isPostValued = topic?.currentUserReactionValue === "value";
  const canDeleteTopic = Boolean(topic && sessionUserId && topic.author.userId === sessionUserId);
  const canModerateTopic = Boolean(topic && group?.isAdmin && sessionUserId && topic.author.userId !== sessionUserId);
  const topicAuthorName = [topic?.author.firstName, topic?.author.lastName].filter(Boolean).join(" ").trim() || "Usuario";
  // Every group is readable; commenting and valuing need membership (the backend answers 403 otherwise).
  const isGroupMember = Boolean(group?.isMember);
  const canComment = isGroupMember && (group?.commentsMode !== "admins" || Boolean(group?.isAdmin));
  const [isJoiningGroup, setIsJoiningGroup] = useState(false);
  const joinGroupFromTopic = async () => {
    if (isJoiningGroup) return;
    setIsJoiningGroup(true);
    try {
      await joinAteneoGroup(groupId);
      const groupRes = await getAteneoGroup(groupId);
      setGroup(groupRes.data.group);
      toast.success(`Te uniste a ${groupRes.data.group.name}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos unirte al grupo.");
    } finally {
      setIsJoiningGroup(false);
    }
  };
  const isModerator = Boolean(group?.isAdmin);
  const valuedComments = useMemo(
    () =>
      topicComments.reduce<Record<string, boolean>>((acc, comment) => {
        acc[comment.id] = comment.currentUserReactionValue === "value";
        return acc;
      }, {}),
    [topicComments]
  );

  const commentsById = useMemo(() => {
    const map = new Map<string, AteneoComment>();
    topicComments.forEach((comment) => {
      map.set(comment.id, comment);
    });
    return map;
  }, [topicComments]);

  const orderedComments = useMemo(() => {
    const roots = topicComments.filter((comment) => !comment.parentCommentId);
    const byParent = new Map<string, AteneoComment[]>();

    topicComments.forEach((comment) => {
      if (!comment.parentCommentId) {
        return;
      }

      const topLevelParentId = commentsById.get(comment.parentCommentId)?.parentCommentId ?? comment.parentCommentId;
      const current = byParent.get(topLevelParentId) ?? [];
      current.push(comment);
      byParent.set(topLevelParentId, current);
    });

    const result: AteneoComment[] = [];

    roots.forEach((root) => {
      result.push(root);
      const replies = byParent.get(root.id) ?? [];
      replies.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      result.push(...replies);
    });

    return result;
  }, [commentsById, topicComments]);

  // Pending comments grouped by where they will be inserted: an existing thread root, or the end of the list.
  const pendingByInsertionPoint = useMemo(() => {
    const allById = new Map<string, AteneoComment>();
    [...topicComments, ...pendingComments].forEach((comment) => allById.set(comment.id, comment));

    const resolveRootId = (comment: AteneoComment) => {
      let cursor = comment;
      const visited = new Set<string>();

      while (cursor.parentCommentId && !visited.has(cursor.id)) {
        visited.add(cursor.id);
        const parent = allById.get(cursor.parentCommentId);
        if (!parent) {
          return cursor.parentCommentId;
        }
        cursor = parent;
      }

      return cursor.id;
    };

    const grouped = new Map<string, AteneoComment[]>();
    pendingComments
      .filter((comment) => !commentsById.has(comment.id))
      .forEach((comment) => {
        const rootId = resolveRootId(comment);
        const key = commentsById.has(rootId) ? rootId : NEW_ROOT_THREADS_KEY;
        grouped.set(key, [...(grouped.get(key) ?? []), comment]);
      });

    return grouped;
  }, [commentsById, pendingComments, topicComments]);

  const pendingCommentsCount = useMemo(
    () => Array.from(pendingByInsertionPoint.values()).reduce((total, items) => total + items.length, 0),
    [pendingByInsertionPoint]
  );

  // Index of the last rendered comment of each thread -> that thread root id.
  const threadEndRootIdByIndex = useMemo(() => {
    const result = new Map<number, string>();
    let currentRootId: string | null = null;

    orderedComments.forEach((comment, index) => {
      if (!comment.parentCommentId) {
        currentRootId = comment.id;
      }

      const next = orderedComments[index + 1];
      if (currentRootId && (!next || !next.parentCommentId)) {
        result.set(index, currentRootId);
      }
    });

    return result;
  }, [orderedComments]);

  const revealPendingComments = (insertionKeys: string[] | "all") => {
    const toReveal =
      insertionKeys === "all"
        ? Array.from(pendingByInsertionPoint.values()).flat()
        : insertionKeys.flatMap((key) => pendingByInsertionPoint.get(key) ?? []);

    if (toReveal.length === 0) {
      return;
    }

    const revealedIds = new Set(toReveal.map((comment) => comment.id));
    const sortedToReveal = [...toReveal].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );

    setTopicComments((current) => [...current, ...sortedToReveal.filter((comment) => !current.some((item) => item.id === comment.id))]);
    setPendingComments((current) => current.filter((comment) => !revealedIds.has(comment.id)));
    setRecentlyRevealedIds(revealedIds);
    window.setTimeout(() => {
      setRecentlyRevealedIds((current) => (current === revealedIds ? new Set() : current));
    }, RECENTLY_REVEALED_HIGHLIGHT_MS);
  };

  const topicImageAttachments = useMemo(
    () =>
      (topic?.attachments ?? [])
        .filter((attachment) => isImageMimeType(attachment.mimeType))
        .map((attachment) => ({
          id: attachment.id,
          fileName: attachment.fileName,
        })),
    [topic?.attachments]
  );

  useEffect(() => {
    let cancelled = false;

    const load = async () => {
      if (!topic || topicImageAttachments.length === 0) {
        revokeObjectUrls(previewUrlsRef.current);
        previewUrlsRef.current = [];
        setImagePreviewUrlById({});
        return;
      }

      const loaded = await Promise.all(
        topicImageAttachments.map(async (attachment) => {
          try {
            const payload = await downloadAteneoTopicAttachment(groupId, topic.id, attachment.id);
            const previewUrl = await createRenderableImageUrlFromBlob(payload.blob);
            return [attachment.id, previewUrl] as const;
          } catch {
            return [attachment.id, ""] as const;
          }
        })
      );

      if (cancelled) {
        revokeObjectUrls(loaded.map(([, url]) => url).filter(Boolean));
        return;
      }

      revokeObjectUrls(previewUrlsRef.current);
      previewUrlsRef.current = loaded.map(([, url]) => url).filter(Boolean);

      const nextRecord: Record<string, string> = {};
      loaded.forEach(([attachmentId, url]) => {
        if (url) {
          nextRecord[attachmentId] = url;
        }
      });

      setImagePreviewUrlById(nextRecord);
    };

    void load();

    return () => {
      cancelled = true;
    };
  }, [groupId, topic, topicImageAttachments]);

  useEffect(() => {
    return () => {
      revokeObjectUrls(previewUrlsRef.current);
    };
  }, []);

  useEffect(() => {
    if (!openReplyFor || openReplyFor === "new-comment") {
      return;
    }

    const textarea = replyTextareaRefs.current[openReplyFor];
    if (!textarea) {
      return;
    }

    textarea.focus();
    const end = textarea.value.length;
    textarea.setSelectionRange(end, end);
  }, [openReplyFor]);

  const carouselImages = useMemo(
    () =>
      topicImageAttachments
        .map((attachment) => {
          const src = imagePreviewUrlById[attachment.id];
          if (!src) {
            return null;
          }

          return {
            id: attachment.id,
            src,
            alt: `Vista previa de ${attachment.fileName}`,
            caption: attachment.fileName,
          };
        })
        .filter((item): item is { id: string; src: string; alt: string; caption: string } => Boolean(item)),
    [imagePreviewUrlById, topicImageAttachments]
  );

  const resolveReplyParentId = (commentId: string): string | undefined => {
    if (commentId === "new-comment") {
      return undefined;
    }

    const target = commentsById.get(commentId);
    if (!target) {
      return commentId;
    }

    return target.parentCommentId ?? target.id;
  };

  const handleReplySubmit = async (commentId: string) => {
    if (!topic) {
      return;
    }

    const value = (replyDraft[commentId] ?? "").trim();

    if (!value) {
      toast.info("Escribí tu comentario antes de publicar.");
      return;
    }

    const targetComment = topicComments.find((comment) => comment.id === commentId);

    try {
      const response = await createAteneoTopicComment(groupId, topic.id, {
        content: value,
        parentCommentId: resolveReplyParentId(commentId),
        mentionUserId: targetComment?.isDeletedPlaceholder ? undefined : targetComment?.author.userId
      });

      setTopicComments((current) => [...current, response.data.comment]);
      setTopic((current) => (current ? { ...current, comments: current.comments + 1 } : current));
    } catch {
      toast.error("No pudimos publicar tu comentario.");
      return;
    }

    const mentioned = mentionFromContent(value);
    if (mentioned) {
      toast.success(`Comentario enviado. Se notificará a @${mentioned}.`);
    } else {
      toast.success("Comentario enviado");
    }

    setReplyDraft((current) => ({ ...current, [commentId]: "" }));
    setOpenReplyFor(null);
  };

  const toggleCommentValue = async (commentId: string) => {
    if (!topic) {
      return;
    }

    try {
      const response = await toggleAteneoCommentReaction(groupId, topic.id, commentId);
      setTopicComments((current) =>
        current.map((comment) => (comment.id === commentId ? response.data.comment : comment))
      );
    } catch {
      toast.error("No pudimos actualizar la valoración.");
    }
  };

  const startReplyFor = (commentId: string, author: string) => {
    setOpenReplyFor(commentId);
    setReplyDraft((current) => ({
      ...current,
      [commentId]: buildReplyMentionPrefill(author),
    }));
  };

  const toggleTopicValue = async () => {
    if (!topic) {
      return;
    }

    try {
      const response = await toggleAteneoTopicReaction(groupId, topic.id);
      setTopic(response.data.topic);
    } catch {
      toast.error("No pudimos actualizar la valoración.");
    }
  };

  const handleTopicDelete = async () => {
    if (!topic || isDeletingTopic) {
      return;
    }

    const confirmed = window.confirm("¿Querés eliminar esta publicación? Esta acción no se puede deshacer.");
    if (!confirmed) {
      return;
    }

    setIsDeletingTopic(true);

    try {
      await deleteAteneoTopic(groupId, topic.id);
      toast.success("Publicación eliminada");
      setReportOpenFor(null);
      router.push(`/ateneo/groups/${encodeURIComponent(groupId)}`);
    } catch {
      toast.error("No pudimos eliminar la publicación.");
    } finally {
      setIsDeletingTopic(false);
    }
  };

  const handleCommentDelete = async (commentId: string) => {
    if (!topic || deletingCommentId) {
      return;
    }

    const confirmed = window.confirm(t("discussion.deleteCommentConfirm"));
    if (!confirmed) {
      return;
    }

    setDeletingCommentId(commentId);

    try {
      await deleteAteneoTopicComment(groupId, topic.id, commentId);
      // Full reload: the comment disappears, or becomes a placeholder if it has replies.
      const commentsResponse = await listAteneoTopicComments(groupId, topic.id);
      setTopicComments(commentsResponse.data.comments);
      setTopic((current) => (current ? { ...current, comments: Math.max(0, current.comments - 1) } : current));
      setReportOpenFor(null);
      toast.success(t("discussion.commentDeleted"));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t("discussion.deleteCommentError"));
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleModerationConfirm = async (reason: string | undefined) => {
    if (!topic || !moderationTarget || isModeratingContent) {
      return;
    }

    setIsModeratingContent(true);
    try {
      if (moderationTarget.kind === "topic") {
        await moderateRemoveAteneoTopic(groupId, topic.id, {
          ...(reason ? { reason } : {})
        });

        toast.success("Publicación retirada por moderación");
        setReportOpenFor(null);
        setModerationTarget(null);
        router.push(`/ateneo/groups/${encodeURIComponent(groupId)}`);
        return;
      }

      if (!moderationTarget.commentId) {
        return;
      }

      await moderateRemoveAteneoComment(groupId, topic.id, moderationTarget.commentId, {
        ...(reason ? { reason } : {})
      });

      const commentsResponse = await listAteneoTopicComments(groupId, topic.id);
      setTopicComments(commentsResponse.data.comments);
      setTopic((current) => (current ? { ...current, comments: Math.max(0, current.comments - 1) } : current));

      toast.success("Comentario retirado por moderación");
      setReportOpenFor(null);
      setModerationTarget(null);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos eliminar el contenido.");
    } finally {
      setIsModeratingContent(false);
    }
  };

  const canKickTarget = (targetUserId: string) => {
    if (!isModerator || !sessionUserId || targetUserId === sessionUserId) {
      return false;
    }

    const targetMember = groupMembersByUserId[targetUserId];
    if (!targetMember) {
      return false;
    }

    if (targetMember.isOwner) {
      return false;
    }

    if (targetMember.isAdmin && !group?.isOwner) {
      return false;
    }

    return true;
  };

  const handleKickConfirm = async (reason: string | undefined) => {
    if (!topic || !kickTarget) {
      return;
    }

    setIsKicking(true);

    try {
      await kickAteneoGroupMember(groupId, kickTarget.userId, {
        sourceContext: kickTarget.sourceContext,
        sourceTopicId: topic.id,
        ...(kickTarget.sourceCommentId ? { sourceCommentId: kickTarget.sourceCommentId } : {}),
        ...(reason ? { reason } : {})
      });

      if (kickTarget.sourceContext === "TOPIC") {
        toast.success("Usuario expulsado. Esta publicación se mantiene sin cambios.");
      } else {
        toast.success("Usuario expulsado. Este comentario se mantiene sin cambios.");
      }

      setKickTarget(null);
      setReportOpenFor(null);

      const membersRes = await listAteneoGroupMembers(groupId);
      const byId: Record<string, AteneoGroupMember> = {};
      membersRes.data.members.forEach((member) => {
        byId[member.userId] = member;
      });
      setGroupMembersByUserId(byId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "No pudimos expulsar al usuario.");
    } finally {
      setIsKicking(false);
    }
  };

  if (isLoading) {
    return (
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <p className="text-scale-3 text-[var(--text-secondary)]">Cargando tema...</p>
      </section>
    );
  }

  if (!group || !topic) {
    return (
      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <p className="text-scale-3 text-[var(--text-secondary)]">No pudimos cargar este tema.</p>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      <article className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--navy-900)] text-[var(--brand-500)]">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true">
                <path d="M4 18.5c1.5-2.3 4.1-3.5 7-3.5s5.5 1.2 7 3.5" />
                <circle cx="12" cy="8" r="3.4" />
              </svg>
            </div>

            <div className="min-w-0">
              <p className="truncate text-scale-3 font-medium text-[var(--text-secondary)]">{group.name}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Guardar tema"
              onClick={() => toast.info("Coming soon")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)]"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M6 4.5h12a1 1 0 0 1 1 1v14l-7-5-7 5v-14a1 1 0 0 1 1-1Z" />
              </svg>
            </button>

            <div className="relative" data-ateneo-overflow-root="true">
              <button
                type="button"
                aria-label="Más opciones del tema"
                onClick={() => setReportOpenFor((current) => (current === "post" ? null : "post"))}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-xl leading-none text-[var(--text-secondary)] transition hover:bg-[var(--surface-2)]"
              >
                ⋯
              </button>

              {reportOpenFor === "post" && (
                <div className="absolute right-0 top-12 z-10 min-w-[210px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-sm">
                  {canDeleteTopic ? (
                    <button
                      type="button"
                      onClick={handleTopicDelete}
                      disabled={isDeletingTopic}
                      className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] transition hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span aria-hidden="true">🗑</span>
                      <span>{isDeletingTopic ? "Eliminando..." : "Eliminar publicación"}</span>
                    </button>
                  ) : null}

                  {canModerateTopic ? (
                    <button
                      type="button"
                      onClick={() => {
                        setModerationTarget({ kind: "topic", authorName: topicAuthorName });
                      }}
                      className="mb-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] transition hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                    >
                      <span aria-hidden="true">🗑</span>
                      <span>Retirar publicación</span>
                    </button>
                  ) : null}

                  {/* Reporting your own topic makes no sense, so it is hidden for the author. */}
                  {!canDeleteTopic ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReportOpenFor(null);
                        setReportTarget({ type: "ATENEO_TOPIC", id: topic.id });
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                    >
                      <span className="text-[var(--danger-500)]">
                        <FlagIcon />
                      </span>
                      <span className="text-[var(--danger-500)]">Denunciar publicación</span>
                    </button>
                  ) : null}

                  {canKickTarget(topic.author.userId) ? (
                    <button
                      type="button"
                      onClick={() => {
                        setKickTarget({
                          userId: topic.author.userId,
                          name: topicAuthorName,
                          sourceContext: "TOPIC"
                        });
                      }}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                    >
                      <span>Expulsar usuario</span>
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <UserAvatar
            imageUrl={topic.author.profileImageUrl}
            initials={topic.author.initials}
            label={`Foto de perfil de ${topicAuthorName}`}
            className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-900)]"
            initialsClassName="text-lg font-bold text-[var(--surface)]"
          />

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-scale-5 font-semibold text-[var(--heading-primary)]">
              <UserProfileLink userId={topic.author.isDeleted ? null : topic.author.userId}>{topicAuthorName}</UserProfileLink>
            </h2>
          </div>

          <span className="text-scale-2 text-[var(--text-secondary)]"><AteneoRelativeTime value={topic.createdAt} fallback={topic.timeLabel} /></span>
        </div>

        <h3 className="mt-5 text-[1.3rem] font-semibold leading-snug text-[var(--heading-primary)] sm:text-[1.6rem]">
          {topic.title}
        </h3>

        <LinkifiedText
          text={topic.description}
          className="mt-4 whitespace-pre-wrap text-scale-3 leading-8 text-[var(--text-primary)]"
          linkClassName="sophium-link-accent underline underline-offset-2"
        />
        <LinkPreviewList text={topic.description} className="mt-4 grid gap-2 sm:grid-cols-2" />

        {topic.attachments.length > 0 ? (
          <div className="mt-4 space-y-2">
            {carouselImages.length > 0 ? (
              <AteneoImageMosaic
                images={carouselImages.map((image) => ({
                  id: image.id,
                  src: image.src,
                  alt: image.alt,
                }))}
                onOpenImage={(index) => setActiveImageIndex(index)}
              />
            ) : null}

            {topic.attachments
              .filter((attachment) => !isImageMimeType(attachment.mimeType))
              .map((attachment) => (
                <PdfAttachmentCard
                  key={attachment.id}
                  fileName={attachment.fileName}
                  sizeBytes={attachment.sizeBytes}
                  href={resolveAteneoAttachmentUrl(attachment.downloadUrl)}
                  openLabel="Abrir PDF"
                />
              ))}
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <span className="rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-scale-2 font-semibold text-[var(--brand-700)]">
            {topic.tone}
          </span>
        </div>

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-scale-2 font-semibold text-[var(--text-secondary)]"
          >
            <span aria-hidden="true">💬</span>
            <span>{topic.comments}</span>
          </button>

          {canComment ? (
            <button
              type="button"
              onClick={() => setOpenReplyFor((current) => (current === "new-comment" ? null : "new-comment"))}
              className="inline-flex items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface-2)] px-3 py-1.5 text-scale-2 font-semibold text-[var(--text-secondary)]"
            >
              <span aria-hidden="true">💬</span>
              <span>Comentar</span>
            </button>
          ) : null}

          {isGroupMember ? (
            <button
              type="button"
              onClick={toggleTopicValue}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-scale-2 font-semibold ${
                isPostValued
                  ? "border-[var(--brand-700)] bg-[var(--brand-700)] text-[var(--surface)]"
                  : "border-[var(--line)] bg-[var(--surface-2)] text-[var(--brand-700)]"
              }`}
            >
              <span aria-hidden="true">▲</span>
              <span>{isPostValued ? "Valorado" : "Valorar"}</span>
            </button>
          ) : null}
        </div>

        {group && !isGroupMember ? (
          <div className="mt-5 flex flex-col gap-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-scale-2 text-[var(--text-secondary)]">
              Este tema es de <span className="font-semibold text-[var(--text-primary)]">{group.name}</span>, un grupo al
              que todavía no pertenecés. Unite para comentar y valorar.
            </p>
            <button
              type="button"
              onClick={() => void joinGroupFromTopic()}
              disabled={isJoiningGroup || group.isJoinBlockedByExpulsion}
              className="shrink-0 rounded-full bg-[var(--brand-500)] px-5 py-2 text-scale-2 font-semibold sophium-on-brand transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {isJoiningGroup ? "Uniéndote..." : "Unirme al grupo"}
            </button>
          </div>
        ) : null}
      </article>

      <section className="rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-display text-scale-4 font-semibold text-[var(--heading-primary)]">
            Comentarios
          </h4>
          {pendingCommentsCount > 0 ? (
            <NewCommentsButton
              label={pendingCommentsCount === 1 ? "1 comentario nuevo" : `${pendingCommentsCount} comentarios nuevos`}
              onClick={() => revealPendingComments("all")}
            />
          ) : null}
        </div>

        {canComment && openReplyFor === "new-comment" && (
          <div className="mt-4 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
            <textarea
              value={replyDraft["new-comment"] ?? ""}
              onChange={(event) =>
                setReplyDraft((current) => ({
                  ...current,
                  "new-comment": event.target.value,
                }))
              }
              rows={3}
              placeholder="Escribí tu comentario…"
              className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-scale-3 text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-secondary)]"
            />
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={() => handleReplySubmit("new-comment")}
                className="rounded-full bg-[var(--brand-700)] px-4 py-2 text-scale-2 font-semibold text-[var(--surface)]"
              >
                Publicar
              </button>
            </div>
          </div>
        )}

        <div className="mt-4 space-y-3">
          {orderedComments.map((comment, index) => {
            const threadEndRootId = threadEndRootIdByIndex.get(index);
            const pendingThreadReplies = threadEndRootId ? pendingByInsertionPoint.get(threadEndRootId) ?? [] : [];

            return (
              <Fragment key={comment.id}>
                <div
                  className={`rounded-xl border bg-[var(--surface-2)] p-3 transition-colors duration-700 ${
                    recentlyRevealedIds.has(comment.id) ? "border-[var(--brand-500)]" : "border-[var(--line)]"
                  } ${comment.parentCommentId ? "ml-6" : ""}`}
                >
                  <div className="flex items-start gap-3">
                    <div className="w-full text-left">
                      <div className="flex items-start gap-3">
                        <UserAvatar
                          imageUrl={comment.isDeletedPlaceholder ? null : comment.author.profileImageUrl}
                          initials={comment.isDeletedPlaceholder ? "?" : comment.author.initials}
                          label={`Foto de perfil de ${fullName(comment, deletedCommentLabel)}`}
                          className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--navy-900)]"
                          initialsClassName="text-xs font-bold text-[var(--surface)]"
                        />

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <p className={`font-semibold ${comment.isDeletedPlaceholder ? "text-[var(--text-secondary)]" : "text-[var(--heading-primary)]"}`}>
                              <UserProfileLink userId={comment.isDeletedPlaceholder || comment.author.isDeleted ? null : comment.author.userId}>
                                {fullName(comment, deletedCommentLabel)}
                              </UserProfileLink>
                            </p>
                            <span className="text-scale-1 text-[var(--text-secondary)]"><AteneoRelativeTime value={comment.createdAt} fallback={comment.timeLabel} /></span>
                          </div>
                          <LinkifiedText
                            text={comment.isDeletedPlaceholder ? deletedCommentLabel : comment.content}
                            className={`mt-1 whitespace-pre-wrap text-scale-3 leading-7 ${comment.isDeletedPlaceholder ? "italic text-[var(--text-secondary)]" : "text-[var(--text-primary)]"}`}
                            linkClassName="sophium-link-accent underline underline-offset-2"
                          />
                          {!comment.isDeletedPlaceholder ? <LinkPreviewList text={comment.content} className="mt-3 grid gap-2" /> : null}
                        </div>
                      </div>
                    </div>

                    {!comment.isDeletedPlaceholder ? (
                      <div className="relative shrink-0" data-ateneo-overflow-root="true">
                        <button
                          type="button"
                          aria-label="Más opciones para comentario"
                          onClick={() => setReportOpenFor((current) => (current === comment.id ? null : comment.id))}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[var(--line)] bg-[var(--surface)] text-lg text-[var(--text-secondary)]"
                        >
                          ⋯
                        </button>

                        {reportOpenFor === comment.id && (
                          <div className="absolute right-0 top-10 z-10 min-w-[120px] rounded-xl border border-[var(--line)] bg-[var(--surface)] p-2 shadow-sm">
                            {/* Own comments can be deleted; reporting yourself makes no sense, so it is hidden. */}
                            {sessionUserId && comment.author.userId === sessionUserId ? (
                              <button
                                type="button"
                                onClick={() => {
                                  void handleCommentDelete(comment.id);
                                }}
                                disabled={deletingCommentId === comment.id}
                                className="flex w-full items-center gap-2 whitespace-nowrap rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)] disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                <span aria-hidden="true">🗑</span>
                                <span>
                                  {deletingCommentId === comment.id ? t("discussion.deletingComment") : t("discussion.deleteComment")}
                                </span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  setReportOpenFor(null);
                                  setReportTarget({ type: "ATENEO_COMMENT", id: comment.id });
                                }}
                                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                              >
                                <span className="text-[var(--danger-500)]">
                                  <FlagIcon />
                                </span>
                                <span className="text-[var(--danger-500)]">Denunciar</span>
                              </button>
                            )}

                            {canKickTarget(comment.author.userId) ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setKickTarget({
                                    userId: comment.author.userId,
                                    name: fullName(comment, deletedCommentLabel),
                                    sourceContext: "COMMENT",
                                    sourceCommentId: comment.id
                                  });
                                }}
                                className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                              >
                                <span>Expulsar usuario</span>
                              </button>
                            ) : null}

                            {group?.isAdmin ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setModerationTarget({
                                    kind: "comment",
                                    commentId: comment.id,
                                    authorName: fullName(comment, deletedCommentLabel)
                                  });
                                }}
                                className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-scale-2 font-medium text-[var(--danger-500)] hover:bg-[color:color-mix(in_srgb,var(--danger-500)_12%,transparent)]"
                              >
                                <span>Retirar comentario</span>
                              </button>
                            ) : null}
                          </div>
                        )}
                      </div>
                    ) : null}
                  </div>

                  {!comment.isDeletedPlaceholder ? (
                    <div className="mt-3 flex items-center gap-2">
                      {canComment ? (
                        <button
                          type="button"
                          onClick={() => startReplyFor(comment.id, fullName(comment, deletedCommentLabel))}
                          className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-scale-2 font-semibold text-[var(--text-secondary)]"
                        >
                          Responder
                        </button>
                      ) : null}

                      {isGroupMember ? (
                        <button
                          type="button"
                          onClick={() => toggleCommentValue(comment.id)}
                          className={`rounded-full border px-3 py-1.5 text-scale-2 font-semibold ${
                            valuedComments[comment.id]
                              ? "border-[var(--brand-700)] bg-[var(--brand-700)] text-[var(--surface)]"
                              : "border-[var(--line)] bg-[var(--surface)] text-[var(--brand-700)]"
                          }`}
                        >
                          {valuedComments[comment.id] ? "Valorado" : "Valorar"}
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {canComment && !comment.isDeletedPlaceholder && openReplyFor === comment.id && (
                    <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] p-3">
                      <textarea
                        autoFocus
                        ref={(element) => {
                          replyTextareaRefs.current[comment.id] = element;
                        }}
                        value={replyDraft[comment.id] ?? ""}
                        onChange={(event) =>
                          setReplyDraft((current) => ({
                            ...current,
                            [comment.id]: event.target.value,
                          }))
                        }
                        rows={3}
                        placeholder="Responder a este comentario…"
                        className="w-full resize-none rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3 py-2 text-scale-3 text-[var(--text-primary)] outline-none ring-0 placeholder:text-[var(--text-secondary)]"
                      />
                      <div className="mt-3 flex justify-end">
                        <button
                          type="button"
                          onClick={() => handleReplySubmit(comment.id)}
                          className="rounded-full bg-[var(--brand-700)] px-4 py-2 text-scale-2 font-semibold text-[var(--surface)]"
                        >
                          Publicar
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {threadEndRootId && pendingThreadReplies.length > 0 ? (
                  <div className="ml-6">
                    <NewCommentsButton
                      label={pendingThreadReplies.length === 1 ? "Ver 1 respuesta nueva" : `Ver ${pendingThreadReplies.length} respuestas nuevas`}
                      onClick={() => revealPendingComments([threadEndRootId])}
                    />
                  </div>
                ) : null}
              </Fragment>
            );
          })}

          {(pendingByInsertionPoint.get(NEW_ROOT_THREADS_KEY)?.length ?? 0) > 0 ? (
            <div className="flex justify-center">
              <NewCommentsButton
                label={(() => {
                  const count = pendingByInsertionPoint.get(NEW_ROOT_THREADS_KEY)?.length ?? 0;
                  return count === 1 ? "Ver 1 comentario nuevo" : `Ver ${count} comentarios nuevos`;
                })()}
                onClick={() => revealPendingComments([NEW_ROOT_THREADS_KEY])}
              />
            </div>
          ) : null}
        </div>
      </section>

      <AteneoImageCarouselModal
        images={carouselImages}
        activeIndex={activeImageIndex}
        onClose={() => setActiveImageIndex(null)}
        onChangeIndex={setActiveImageIndex}
      />

      {kickTarget ? (
        <AteneoKickMemberModal
          isOpen
          userName={kickTarget.name}
          isSubmitting={isKicking}
          onClose={() => {
            if (!isKicking) {
              setKickTarget(null);
            }
          }}
          onConfirm={handleKickConfirm}
        />
      ) : null}

      {moderationTarget ? (
        <AteneoContentModerationModal
          isOpen
          title={moderationTarget.kind === "topic" ? "Retirar publicación" : "Retirar comentario"}
          description={
            moderationTarget.kind === "topic"
              ? `Vas a eliminar una publicación de ${moderationTarget.authorName}. Esta acción no modifica el estado del usuario en el grupo.`
              : `Vas a eliminar un comentario de ${moderationTarget.authorName}. Esta acción no modifica el estado del usuario en el grupo.`
          }
          confirmLabel={moderationTarget.kind === "topic" ? "Retirar publicación" : "Retirar comentario"}
          isSubmitting={isModeratingContent}
          onClose={() => {
            if (!isModeratingContent) {
              setModerationTarget(null);
            }
          }}
          onConfirm={handleModerationConfirm}
        />
      ) : null}

      <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
    </div>
  );
}
