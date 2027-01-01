import type { LinkPreviewData } from "@/lib/utils/link-preview";
import { getLinkPreviewProvider } from "@/lib/utils/link-preview-hosts";

const REQUEST_TIMEOUT_MS = 5000;
// Provider oEmbed/syndication payloads are a few KB; anything bigger is not what we expect.
export const MAX_PROVIDER_RESPONSE_BYTES = 64_000;
const USER_AGENT = "SophiumLinkPreviewBot/1.0 (+https://sophium.app)";

type OEmbedPayload = {
  title?: string;
  author_name?: string;
  thumbnail_url?: string;
};

type XSyndicationPayload = {
  user?: { name?: string };
  text?: string;
  photos?: Array<{ url?: string }>;
  video?: { poster?: string };
};

function decodeHtmlEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

export function normalizeText(value: string | null | undefined): string | null {
  if (!value) {
    return null;
  }

  const normalized = decodeHtmlEntities(value).replace(/\s+/g, " ").trim();
  return normalized.length > 0 ? normalized : null;
}

function toHttpUrl(source: string | null, baseUrl: string): string | null {
  if (!source) {
    return null;
  }

  try {
    const resolved = new URL(source, baseUrl);
    return resolved.protocol === "http:" || resolved.protocol === "https:" ? resolved.toString() : null;
  } catch {
    return null;
  }
}

async function readCappedText(response: Response, maxBytes: number): Promise<string | null> {
  const declaredLength = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return null;
  }

  if (!response.body) {
    return "";
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  return new TextDecoder().decode(Buffer.concat(chunks));
}

// Only ever called with the fixed provider endpoints below. Redirects are rejected so a
// provider response can never make the server request another host.
async function fetchProviderJson<T>(endpoint: string): Promise<T | null> {
  try {
    const response = await fetch(endpoint, {
      method: "GET",
      redirect: "error",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      headers: { "User-Agent": USER_AGENT },
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    const text = await readCappedText(response, MAX_PROVIDER_RESPONSE_BYTES);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

export function extractYouTubeVideoId(targetUrl: URL): string | null {
  const hostname = targetUrl.hostname.toLowerCase();
  const segments = targetUrl.pathname.split("/").filter(Boolean);

  if (hostname.endsWith("youtu.be")) {
    return segments[0]?.trim() || null;
  }

  if (segments[0] === "watch") {
    return targetUrl.searchParams.get("v")?.trim() || null;
  }

  if (segments[0] === "shorts" || segments[0] === "embed") {
    return segments[1]?.trim() || null;
  }

  return null;
}

export function extractXStatusId(targetUrl: URL): string | null {
  const segments = targetUrl.pathname.split("/").filter(Boolean);
  const statusIndex = segments.indexOf("status");
  const id = statusIndex >= 0 ? (segments[statusIndex + 1] ?? "") : "";
  return /^\d+$/.test(id) ? id : null;
}

async function resolveYouTube(targetUrl: URL): Promise<LinkPreviewData | null> {
  const videoId = extractYouTubeVideoId(targetUrl);
  if (!videoId) {
    return null;
  }

  const canonicalUrl = `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
  const fallbackImage = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
  const fallback: LinkPreviewData = {
    url: canonicalUrl,
    hostname: "www.youtube.com",
    title: "YouTube",
    description: "www.youtube.com",
    imageUrl: fallbackImage,
    faviconUrl: "https://www.youtube.com/favicon.ico",
  };

  const payload = await fetchProviderJson<OEmbedPayload>(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`
  );
  if (!payload) {
    return fallback;
  }

  return {
    ...fallback,
    title: normalizeText(payload.title) ?? fallback.title,
    description: normalizeText(payload.author_name) ?? fallback.description,
    imageUrl: toHttpUrl(normalizeText(payload.thumbnail_url), canonicalUrl) ?? fallbackImage,
  };
}

async function resolveOEmbed(targetUrl: URL, endpoint: string, faviconUrl: string): Promise<LinkPreviewData> {
  const canonicalUrl = targetUrl.toString();
  const payload = await fetchProviderJson<OEmbedPayload>(`${endpoint}${encodeURIComponent(canonicalUrl)}`);

  return {
    url: canonicalUrl,
    hostname: targetUrl.hostname,
    title: normalizeText(payload?.title) ?? targetUrl.hostname,
    description: normalizeText(payload?.author_name),
    imageUrl: toHttpUrl(normalizeText(payload?.thumbnail_url), canonicalUrl),
    faviconUrl,
  };
}

async function resolveX(targetUrl: URL): Promise<LinkPreviewData | null> {
  const statusId = extractXStatusId(targetUrl);
  if (!statusId) {
    return null;
  }

  const canonicalUrl = targetUrl.toString();
  const fallback: LinkPreviewData = {
    url: canonicalUrl,
    hostname: targetUrl.hostname,
    title: "X",
    description: targetUrl.hostname,
    imageUrl: null,
    faviconUrl: "https://x.com/favicon.ico",
  };

  const payload = await fetchProviderJson<XSyndicationPayload>(
    `https://cdn.syndication.twimg.com/tweet-result?id=${encodeURIComponent(statusId)}&lang=en`
  );
  if (!payload) {
    return fallback;
  }

  const authorName = normalizeText(payload.user?.name);
  return {
    ...fallback,
    title: authorName ? `${authorName} en X` : fallback.title,
    description: normalizeText(payload.text),
    imageUrl:
      toHttpUrl(normalizeText(payload.photos?.[0]?.url), canonicalUrl) ??
      toHttpUrl(normalizeText(payload.video?.poster), canonicalUrl),
  };
}

/** Preview for a known provider link, or null when the link has no card (unknown host or not a video/post). */
export async function resolveProviderPreview(targetUrl: URL): Promise<LinkPreviewData | null> {
  switch (getLinkPreviewProvider(targetUrl)) {
    case "youtube":
      return resolveYouTube(targetUrl);
    case "vimeo":
      return resolveOEmbed(targetUrl, "https://vimeo.com/api/oembed.json?url=", "https://vimeo.com/favicon.ico");
    case "tiktok":
      return resolveOEmbed(targetUrl, "https://www.tiktok.com/oembed?url=", "https://www.tiktok.com/favicon.ico");
    case "x":
      return resolveX(targetUrl);
    default:
      return null;
  }
}
