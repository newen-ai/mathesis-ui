import { apiRequest, getApiBaseUrl, parseDataResponse } from "@/lib/api/client";
import { traceUiAction } from "@/lib/observability/spans";

export type AteneoTabKey = "mine" | "discover" | "admin";
export type AteneoTone = "LIBRE" | "SERIO" | "MIX";
export type AteneoReactionValue = "value";

export type AteneoUserSummary = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  initials: string;
  // Deleted account (shown as "Usuario eliminado"): render the name without a profile link. Optional while older backends are deployed.
  isDeleted?: boolean;
};

export type AteneoGroup = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  createTopicsMode: "free" | "admins";
  commentsMode: "free" | "admins";
  // Spanish labels from the backend; prefer memberCount / activityStatus (optional while older
  // backends are still deployed).
  subtitle: string;
  activity: string;
  memberCount?: number;
  activityStatus?: "new" | "active" | "inactive";
  icon: string;
  isOfficial: boolean;
  isMember: boolean;
  isJoinBlockedByExpulsion: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  isPinned: boolean;
};

export type AteneoGroupDetail = {
  group: AteneoGroup;
  rules: string[];
};

export type AteneoGroupMember = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  initials: string;
  // Deleted account (shown as "Usuario eliminado"): render the name without a profile link. Optional while older backends are deployed.
  isDeleted?: boolean;
  isAdmin: boolean;
  isOwner: boolean;
  isPinned: boolean;
  joinedAt: string;
};

export type AteneoGroupExpulsion = {
  userId: string;
  firstName: string | null;
  lastName: string | null;
  profileImageUrl: string | null;
  initials: string;
  // Deleted account (shown as "Usuario eliminado"): render the name without a profile link. Optional while older backends are deployed.
  isDeleted?: boolean;
  reason: string | null;
  kickedAt: string;
  kickedBy: AteneoUserSummary;
  sourceContext: "MEMBERS_LIST" | "TOPIC" | "COMMENT" | "ADMIN_PANEL";
  sourceTopicId: string | null;
  sourceCommentId: string | null;
  targetWasAdmin: boolean;
};

export type AteneoTopic = {
  id: string;
  groupId: string;
  groupLabel: string;
  author: AteneoUserSummary;
  timeLabel: string;
  title: string;
  description: string;
  tone: AteneoTone;
  reactions: number;
  comments: number;
  isRecommended: boolean;
  hotScore?: number;
  createdAt: string;
  updatedAt: string;
  currentUserReactionValue: AteneoReactionValue | null;
  attachments: AteneoTopicAttachment[];
  /** False for topics of groups the viewer has not joined: readable, but joining is needed to participate. */
  viewerIsGroupMember?: boolean;
};

export type AteneoTopicAttachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  downloadUrl: string;
};

export type AteneoComment = {
  id: string;
  topicId: string;
  author: AteneoUserSummary;
  content: string;
  isDeletedPlaceholder: boolean;
  timeLabel: string;
  createdAt: string;
  parentCommentId: string | null;
  mentionUserId: string | null;
  reactions: number;
  currentUserReactionValue: AteneoReactionValue | null;
};

export type ListAteneoGroupsData = {
  tab: AteneoTabKey;
  groups: AteneoGroup[];
};

export type CreateAteneoGroupData = {
  group: AteneoGroup;
};

export type UpdateAteneoGroupData = {
  group: AteneoGroup;
};

export type ListAteneoGroupMembersData = {
  members: AteneoGroupMember[];
  // Present when a `limit` was sent: userId to pass as `cursor` for the next page, null on the last one.
  nextCursor?: string | null;
};

export type ListAteneoGroupExpulsionsData = {
  expulsions: AteneoGroupExpulsion[];
};

// Who removed an item and the reason they wrote (latest moderation removal). Optional while older backends are deployed.
export type AteneoRemovalInfo = {
  removedBy?: AteneoUserSummary | null;
  reason?: string | null;
};

export type AteneoRemovedTopic = AteneoRemovalInfo & {
  topicId: string;
  title: string;
  author: AteneoUserSummary;
  deletedAt: string;
};

export type AteneoRemovedComment = AteneoRemovalInfo & {
  commentId: string;
  topicId: string;
  contentPreview: string;
  author: AteneoUserSummary;
  deletedAt: string;
};

export type ListAteneoRemovedContentData = {
  topics: AteneoRemovedTopic[];
  comments: AteneoRemovedComment[];
};

export type ListAteneoFeedData = {
  topics: AteneoTopic[];
};

export type ListAteneoTopicsData = {
  topics: AteneoTopic[];
};

export type GetAteneoTopicData = {
  topic: AteneoTopic;
};

export type GetRemovedAteneoTopicPreviewData = AteneoRemovalInfo & {
  topic: AteneoTopic;
  deletedAt: string;
};

export type DeleteAteneoTopicData = {
  topicId: string;
};

export type ModerateRemoveAteneoTopicData = {
  topicId: string;
};

export type ModerateRestoreAteneoTopicData = {
  topicId: string;
};

export type KickAteneoGroupMemberData = {
  removedUserId: string;
};

export type RestoreAteneoGroupMemberData = {
  restoredUserId: string;
};

export type AteneoTopicAttachmentDownloadData = {
  blob: Blob;
  fileName: string | null;
};

export type ModerateRemoveAteneoCommentData = {
  commentId: string;
};

export type ModerateRestoreAteneoCommentData = {
  commentId: string;
};

export function resolveAteneoAttachmentUrl(path: string): string {
  const apiBaseUrl = getApiBaseUrl();

  if (!apiBaseUrl) {
    return path;
  }

  return new URL(path, apiBaseUrl).toString();
}

export function isImageMimeType(mimeType: string): boolean {
  return mimeType.startsWith("image/");
}

export type CreateAteneoTopicData = {
  topic: AteneoTopic;
};

export type ListAteneoTopicCommentsData = {
  comments: AteneoComment[];
};

const ATENEO_GROUPS_CHANGED_EVENT = "sophium:ateneo-groups-changed";

/**
 * Announces that group membership or group data changed (join, kick, restore, create, edit), so
 * views that list groups, such as the left rail with member counts, can refetch. Emitted by
 * the API functions themselves, so every caller triggers it.
 */
export function emitAteneoGroupsChanged() {
  invalidateAteneoFeedViewCache();
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(ATENEO_GROUPS_CHANGED_EVENT));
}

export function onAteneoGroupsChanged(handler: () => void) {
  if (typeof window === "undefined") return () => undefined;
  window.addEventListener(ATENEO_GROUPS_CHANGED_EVENT, handler);
  return () => window.removeEventListener(ATENEO_GROUPS_CHANGED_EVENT, handler);
}

export async function listAteneoGroups(tab: AteneoTabKey, limit = 20, signal?: AbortSignal) {
  const query = new URLSearchParams({ tab, limit: String(limit) });
  const response = await apiRequest(`/ateneo/groups?${query.toString()}`, { signal });
  return parseDataResponse<ListAteneoGroupsData>(response, "Invalid Ateneo groups response");
}

export async function createAteneoGroup(
  payload: {
    name: string;
    description?: string;
    icon: string;
    isOfficial?: boolean;
    rules?: string[];
    createTopicsMode?: "free" | "admins";
    commentsMode?: "free" | "admins";
  },
  signal?: AbortSignal
) {
  const response = await apiRequest("/ateneo/groups", {
    method: "POST",
    body: payload,
    signal
  });

  const result = await parseDataResponse<CreateAteneoGroupData>(response, "Invalid Ateneo group create response");
  emitAteneoGroupsChanged();
  return result;
}

export async function getAteneoGroup(groupId: string, signal?: AbortSignal) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}`, { signal });
  return parseDataResponse<AteneoGroupDetail>(response, "Invalid Ateneo group response");
}

// Without `limit` the backend returns every member (used where the full map is needed, e.g. kick permissions).
export async function listAteneoGroupMembers(
  groupId: string,
  options: { limit?: number; cursor?: string | null; signal?: AbortSignal } = {}
) {
  const query = new URLSearchParams();
  if (options.limit) query.set("limit", String(options.limit));
  if (options.cursor) query.set("cursor", options.cursor);
  const search = query.size > 0 ? `?${query.toString()}` : "";
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/members${search}`, {
    signal: options.signal
  });
  return parseDataResponse<ListAteneoGroupMembersData>(response, "Invalid Ateneo group members response");
}

export async function listAteneoGroupExpulsions(groupId: string, signal?: AbortSignal) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/expulsions`, { signal });
  return parseDataResponse<ListAteneoGroupExpulsionsData>(response, "Invalid Ateneo group expulsions response");
}

export async function listAteneoRemovedContent(groupId: string, signal?: AbortSignal) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/moderation/removed-content`, { signal });
  return parseDataResponse<ListAteneoRemovedContentData>(response, "Invalid Ateneo removed-content response");
}

export async function kickAteneoGroupMember(
  groupId: string,
  targetUserId: string,
  payload: {
    reason?: string;
    sourceContext: "MEMBERS_LIST" | "TOPIC" | "COMMENT";
    sourceTopicId?: string;
    sourceCommentId?: string;
  },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}/kick`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  const result = await parseDataResponse<KickAteneoGroupMemberData>(response, "Invalid Ateneo kick-member response");
  emitAteneoGroupsChanged();
  return result;
}

export async function restoreAteneoGroupMember(groupId: string, targetUserId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/members/${encodeURIComponent(targetUserId)}/restore`,
    {
      method: "POST",
      signal
    }
  );

  const result = await parseDataResponse<RestoreAteneoGroupMemberData>(response, "Invalid Ateneo restore-member response");
  emitAteneoGroupsChanged();
  return result;
}

export async function updateAteneoGroup(
  groupId: string,
  payload: {
    name: string;
    description?: string;
    icon: string;
    isOfficial?: boolean;
    rules?: string[];
    createTopicsMode?: "free" | "admins";
    commentsMode?: "free" | "admins";
  },
  signal?: AbortSignal
) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}`, {
    method: "PATCH",
    body: payload,
    signal
  });

  const result = await parseDataResponse<UpdateAteneoGroupData>(response, "Invalid Ateneo group update response");
  emitAteneoGroupsChanged();
  return result;
}

export async function joinAteneoGroup(groupId: string, signal?: AbortSignal) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/join`, {
    method: "POST",
    signal
  });

  const result = await parseDataResponse<{ group: AteneoGroup }>(response, "Invalid Ateneo group join response");
  emitAteneoGroupsChanged();
  return result;
}

// The group owner cannot leave (403 ATENEO_OWNER_CANNOT_LEAVE). Leaving a group you are not in succeeds.
export async function leaveAteneoGroup(groupId: string, signal?: AbortSignal) {
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/leave`, {
    method: "POST",
    signal
  });

  const result = await parseDataResponse<{ group: AteneoGroup }>(response, "Invalid Ateneo group leave response");
  emitAteneoGroupsChanged();
  return result;
}

export async function listAteneoFeed(limit = 20, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: String(limit) });
  const response = await apiRequest(`/ateneo/feed?${query.toString()}`, { signal });
  return parseDataResponse<ListAteneoFeedData>(response, "Invalid Ateneo feed response");
}

/** How long the feed view reuses its last response during in-app navigation. */
const FEED_VIEW_CACHE_TTL_MS = 3 * 60 * 1000;
let feedViewCache: { expiresAt: number; limit: number; data: Awaited<ReturnType<typeof listAteneoFeed>> } | null = null;

/**
 * Feed for the Ateneo home view. The backend reshuffles the feed on every request, which is what
 * makes reloads varied, but going back from a topic should show the same feed, so the last response
 * is reused for a few minutes. It lives in memory: a full page reload starts fresh. Creating or
 * deleting a topic and joining a group invalidate it.
 */
export async function listAteneoFeedForView(limit = 20) {
  if (feedViewCache && feedViewCache.limit === limit && feedViewCache.expiresAt > Date.now()) {
    return feedViewCache.data;
  }
  const data = await listAteneoFeed(limit);
  feedViewCache = { expiresAt: Date.now() + FEED_VIEW_CACHE_TTL_MS, limit, data };
  return data;
}

export function invalidateAteneoFeedViewCache() {
  feedViewCache = null;
}

export async function listAteneoTopics(groupId: string, limit = 20, signal?: AbortSignal) {
  const query = new URLSearchParams({ limit: String(limit) });
  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/topics?${query.toString()}`, { signal });
  return parseDataResponse<ListAteneoTopicsData>(response, "Invalid Ateneo topics response");
}

export async function getAteneoTopic(groupId: string, topicId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}`,
    { signal }
  );
  return parseDataResponse<GetAteneoTopicData>(response, "Invalid Ateneo topic response");
}

export async function getAteneoRemovedTopicPreview(groupId: string, topicId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/moderation/preview`,
    { signal }
  );

  return parseDataResponse<GetRemovedAteneoTopicPreviewData>(response, "Invalid removed Ateneo topic preview response");
}

export async function deleteAteneoTopic(groupId: string, topicId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}`,
    {
      method: "DELETE",
      signal
    }
  );

  const result = await parseDataResponse<DeleteAteneoTopicData>(response, "Invalid Ateneo topic delete response");
  invalidateAteneoFeedViewCache();
  return result;
}

export type DeleteAteneoTopicCommentData = {
  commentId: string;
};

// Author-only delete of an own comment. Replies stay, under a "deleted comment" placeholder.
export async function deleteAteneoTopicComment(groupId: string, topicId: string, commentId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments/${encodeURIComponent(commentId)}`,
    {
      method: "DELETE",
      signal
    }
  );

  return parseDataResponse<DeleteAteneoTopicCommentData>(response, "Invalid Ateneo comment delete response");
}

export async function moderateRemoveAteneoTopic(
  groupId: string,
  topicId: string,
  payload: { reason?: string },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/moderation/remove`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  return parseDataResponse<ModerateRemoveAteneoTopicData>(response, "Invalid Ateneo moderated topic remove response");
}

export async function moderateRestoreAteneoTopic(
  groupId: string,
  topicId: string,
  payload: { reason?: string },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/moderation/restore`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  return parseDataResponse<ModerateRestoreAteneoTopicData>(response, "Invalid Ateneo moderated topic restore response");
}

export async function createAteneoTopic(
  groupId: string,
  payload: { title: string; description: string; tone: AteneoTone; attachments?: File[] },
  signal?: AbortSignal
) {
  return traceUiAction("ui.topic.publish", () => requestCreateAteneoTopic(groupId, payload, signal));
}

async function requestCreateAteneoTopic(
  groupId: string,
  payload: { title: string; description: string; tone: AteneoTone; attachments?: File[] },
  signal?: AbortSignal
) {
  const formData = new FormData();

  formData.set("title", payload.title);
  formData.set("description", payload.description);
  formData.set("tone", payload.tone);

  payload.attachments?.forEach((file) => {
    formData.append("attachments", file, file.name);
  });

  const response = await apiRequest(`/ateneo/groups/${encodeURIComponent(groupId)}/topics`, {
    method: "POST",
    body: formData,
    signal
  });

  const result = await parseDataResponse<CreateAteneoTopicData>(response, "Invalid Ateneo topic create response");
  invalidateAteneoFeedViewCache();
  return result;
}

function parseFileNameFromContentDisposition(value: string | null) {
  if (!value) return null;

  const filenameStarMatch = value.match(/filename\*\s*=\s*([^;]+)/i);
  if (filenameStarMatch?.[1]) {
    const rawValue = filenameStarMatch[1].trim().replace(/^"|"$/g, "");
    const encodedPart = rawValue.includes("''") ? rawValue.split("''").slice(1).join("''") : rawValue;

    try {
      return decodeURIComponent(encodedPart);
    } catch {
      return encodedPart;
    }
  }

  const filenameMatch = value.match(/filename\s*=\s*([^;]+)/i);
  if (!filenameMatch?.[1]) {
    return null;
  }

  return filenameMatch[1].trim().replace(/^"|"$/g, "");
}

export async function downloadAteneoTopicAttachment(
  groupId: string,
  topicId: string,
  attachmentId: string,
  signal?: AbortSignal
): Promise<AteneoTopicAttachmentDownloadData> {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/attachments/${encodeURIComponent(attachmentId)}`,
    { signal }
  );

  const blob = await response.blob();
  const fileName = parseFileNameFromContentDisposition(response.headers.get("content-disposition"));

  return { blob, fileName };
}

export async function listAteneoTopicComments(groupId: string, topicId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments`,
    { signal }
  );
  return parseDataResponse<ListAteneoTopicCommentsData>(response, "Invalid Ateneo comments response");
}

export async function createAteneoTopicComment(
  groupId: string,
  topicId: string,
  payload: { content: string; parentCommentId?: string; mentionUserId?: string },
  signal?: AbortSignal
) {
  return traceUiAction("ui.comment.publish", () => requestCreateAteneoTopicComment(groupId, topicId, payload, signal));
}

async function requestCreateAteneoTopicComment(
  groupId: string,
  topicId: string,
  payload: { content: string; parentCommentId?: string; mentionUserId?: string },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  return parseDataResponse<{ comment: AteneoComment }>(response, "Invalid Ateneo comment create response");
}

export async function moderateRemoveAteneoComment(
  groupId: string,
  topicId: string,
  commentId: string,
  payload: { reason?: string },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments/${encodeURIComponent(commentId)}/moderation/remove`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  return parseDataResponse<ModerateRemoveAteneoCommentData>(response, "Invalid Ateneo moderated comment remove response");
}

export async function moderateRestoreAteneoComment(
  groupId: string,
  topicId: string,
  commentId: string,
  payload: { reason?: string },
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments/${encodeURIComponent(commentId)}/moderation/restore`,
    {
      method: "POST",
      body: payload,
      signal
    }
  );

  return parseDataResponse<ModerateRestoreAteneoCommentData>(response, "Invalid Ateneo moderated comment restore response");
}

export async function toggleAteneoTopicReaction(groupId: string, topicId: string, signal?: AbortSignal) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/reactions`,
    {
      method: "POST",
      body: {
        reactionValue: "value"
      },
      signal
    }
  );

  return parseDataResponse<{ topic: AteneoTopic }>(response, "Invalid Ateneo topic reaction response");
}

export async function toggleAteneoCommentReaction(
  groupId: string,
  topicId: string,
  commentId: string,
  signal?: AbortSignal
) {
  const response = await apiRequest(
    `/ateneo/groups/${encodeURIComponent(groupId)}/topics/${encodeURIComponent(topicId)}/comments/${encodeURIComponent(commentId)}/reactions`,
    {
      method: "POST",
      body: {
        reactionValue: "value"
      },
      signal
    }
  );

  return parseDataResponse<{ comment: AteneoComment }>(response, "Invalid Ateneo comment reaction response");
}
