// Hosts with a link-preview card. Shared by the client (to skip unsupported links) and by
// /api/link-preview (which only calls these providers' fixed endpoints, never the link itself).
export type LinkPreviewProvider = "youtube" | "vimeo" | "tiktok" | "x";

const PROVIDER_HOSTS: Record<LinkPreviewProvider, ReadonlySet<string>> = {
  youtube: new Set([
    "youtube.com",
    "www.youtube.com",
    "m.youtube.com",
    "youtu.be",
    "www.youtu.be",
    "youtube-nocookie.com",
    "www.youtube-nocookie.com",
  ]),
  vimeo: new Set(["vimeo.com", "www.vimeo.com", "player.vimeo.com"]),
  tiktok: new Set(["tiktok.com", "www.tiktok.com", "m.tiktok.com", "vm.tiktok.com"]),
  x: new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com", "mobile.twitter.com"]),
};

export function getLinkPreviewProvider(url: URL): LinkPreviewProvider | null {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return null;
  }

  const hostname = url.hostname.toLowerCase();
  for (const [provider, hosts] of Object.entries(PROVIDER_HOSTS) as Array<[LinkPreviewProvider, ReadonlySet<string>]>) {
    if (hosts.has(hostname)) {
      return provider;
    }
  }

  return null;
}

export function isLinkPreviewSupported(rawUrl: string): boolean {
  try {
    return getLinkPreviewProvider(new URL(rawUrl)) !== null;
  } catch {
    return false;
  }
}
