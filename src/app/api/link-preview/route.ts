import { NextResponse } from "next/server";
import { resolveProviderPreview } from "@/lib/link-preview/providers";
import { getLinkPreviewProvider } from "@/lib/utils/link-preview-hosts";

// Cards only for known providers (YouTube, Vimeo, TikTok, X), built from their fixed public
// endpoints. The link itself is never fetched, so this route can't be used as an open proxy
// (security audit S-03).
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const rawUrl = searchParams.get("url")?.trim();

  if (!rawUrl) {
    return NextResponse.json({ message: "Missing url" }, { status: 400 });
  }

  let targetUrl: URL;
  try {
    targetUrl = new URL(rawUrl);
  } catch {
    return NextResponse.json({ message: "Invalid url" }, { status: 400 });
  }

  if (!getLinkPreviewProvider(targetUrl)) {
    return NextResponse.json({ message: "Unsupported host" }, { status: 400 });
  }

  const data = await resolveProviderPreview(targetUrl);
  if (!data) {
    return NextResponse.json({ message: "Preview unavailable" }, { status: 404 });
  }

  return NextResponse.json({ data }, { status: 200, headers: { "Cache-Control": "public, max-age=600" } });
}
