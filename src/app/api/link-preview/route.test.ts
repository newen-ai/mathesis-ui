import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "./route";
import { MAX_PROVIDER_RESPONSE_BYTES } from "@/lib/link-preview/providers";

function callPreview(url: string) {
  return GET(new Request(`http://localhost/api/link-preview?url=${encodeURIComponent(url)}`));
}

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

function stubFetch(impl: (url: string, init?: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => impl(String(input), init));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("GET /api/link-preview", () => {
  it.each([
    "https://example.com/article",
    "http://[::1]/",
    "http://127.0.0.1/",
    "http://127.0.0.1.nip.io/",
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost:3000/",
    // A public short link that could redirect to a private IP: it is never requested.
    "https://bit.ly/redirige-a-interno",
    "https://youtube.com.evil.test/watch?v=abc",
    "file:///etc/passwd",
  ])("rejects %s without making any request", async (url) => {
    const fetchMock = stubFetch(async () => jsonResponse({}));

    const response = await callPreview(url);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a missing or invalid url", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({}));

    expect((await GET(new Request("http://localhost/api/link-preview"))).status).toBe(400);
    expect((await callPreview("no es una url")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("builds a YouTube card from its oEmbed endpoint, without following redirects", async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ title: "Video", author_name: "Canal", thumbnail_url: "https://i.ytimg.com/vi/abc/mq.jpg" })
    );

    const response = await callPreview("https://youtu.be/abc");
    const { data } = await response.json();

    expect(response.status).toBe(200);
    expect(data).toMatchObject({
      url: "https://www.youtube.com/watch?v=abc",
      title: "Video",
      description: "Canal",
      imageUrl: "https://i.ytimg.com/vi/abc/mq.jpg",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [calledUrl, init] = fetchMock.mock.calls[0];
    expect(new URL(String(calledUrl)).origin).toBe("https://www.youtube.com");
    expect(init?.redirect).toBe("error");
  });

  it("keeps the YouTube card when the provider fails", async () => {
    stubFetch(async () => {
      throw new TypeError("redirect not allowed");
    });

    const { data } = await (await callPreview("https://www.youtube.com/shorts/xyz")).json();

    expect(data).toMatchObject({ title: "YouTube", imageUrl: "https://i.ytimg.com/vi/xyz/hqdefault.jpg" });
  });

  it.each([
    ["https://vimeo.com/123", "https://vimeo.com"],
    ["https://www.tiktok.com/@user/video/1", "https://www.tiktok.com"],
  ])("builds a card for %s from the provider oEmbed", async (url, providerOrigin) => {
    const fetchMock = stubFetch(async () => jsonResponse({ title: "Clip", author_name: "Autora" }));

    const { data } = await (await callPreview(url)).json();

    expect(data).toMatchObject({ url, title: "Clip", description: "Autora", imageUrl: null });
    expect(new URL(String(fetchMock.mock.calls[0][0])).origin).toBe(providerOrigin);
  });

  it("falls back to the hostname when Vimeo answers with an error", async () => {
    stubFetch(async () => new Response("nope", { status: 500 }));

    const { data } = await (await callPreview("https://vimeo.com/123")).json();

    expect(data).toMatchObject({ title: "vimeo.com", description: null });
  });

  it("builds an X card from the syndication endpoint", async () => {
    const fetchMock = stubFetch(async () =>
      jsonResponse({ user: { name: "Ana" }, text: "Hola", photos: [{ url: "https://pbs.twimg.com/a.jpg" }] })
    );

    const { data } = await (await callPreview("https://x.com/ana/status/42")).json();

    expect(data).toMatchObject({ title: "Ana en X", description: "Hola", imageUrl: "https://pbs.twimg.com/a.jpg" });
    expect(new URL(String(fetchMock.mock.calls[0][0])).hostname).toBe("cdn.syndication.twimg.com");
  });

  it("drops non-http image urls from provider payloads", async () => {
    stubFetch(async () => jsonResponse({ user: { name: "Ana" }, video: { poster: "javascript:alert(1)" } }));

    const { data } = await (await callPreview("https://twitter.com/ana/status/42")).json();

    expect(data.imageUrl).toBeNull();
  });

  it("answers 404 for provider links that are not a video or post", async () => {
    const fetchMock = stubFetch(async () => jsonResponse({}));

    expect((await callPreview("https://www.youtube.com/@canal")).status).toBe(404);
    expect((await callPreview("https://x.com/ana")).status).toBe(404);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("stops reading provider responses above the size cap", async () => {
    const huge = JSON.stringify({ title: "x".repeat(MAX_PROVIDER_RESPONSE_BYTES) });
    stubFetch(async () => new Response(huge, { status: 200 }));

    const { data } = await (await callPreview("https://vimeo.com/123")).json();

    expect(data.title).toBe("vimeo.com");
  });

  it("rejects oversized responses by declared length", async () => {
    stubFetch(
      async () =>
        new Response("{}", { status: 200, headers: { "content-length": String(MAX_PROVIDER_RESPONSE_BYTES + 1) } })
    );

    const { data } = await (await callPreview("https://www.tiktok.com/@u/video/1")).json();

    expect(data.title).toBe("www.tiktok.com");
  });
});
