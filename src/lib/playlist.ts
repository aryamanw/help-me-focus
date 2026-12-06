import type { Playlist } from './types';

export const INVALID_LINK_MSG = "That doesn't look like a Spotify playlist or album link.";

type Kind = 'playlist' | 'album';
const ID_RE = /^[A-Za-z0-9]+$/;

export function parseSpotifyUrl(
  input: string,
): { kind: Kind; id: string; uri: string } | null {
  const s = input.trim();
  if (!s) return null;

  let kind: string | undefined;
  let id: string | undefined;

  const uriMatch = /^spotify:(playlist|album):([A-Za-z0-9]+)$/.exec(s);
  if (uriMatch) {
    [, kind, id] = uriMatch;
  } else {
    let url: URL;
    try {
      url = new URL(s);
    } catch {
      return null;
    }
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (url.hostname !== 'open.spotify.com') return null;
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts[0]?.startsWith('intl-')) parts.shift();
    [kind, id] = parts;
  }

  if ((kind !== 'playlist' && kind !== 'album') || !id || !ID_RE.test(id)) return null;
  return { kind, id, uri: `spotify:${kind}:${id}` };
}

export async function resolvePlaylist(
  input: string,
  fetchFn: typeof fetch = fetch,
): Promise<{ ok: true; playlist: Playlist } | { ok: false; error: string }> {
  const parsed = parseSpotifyUrl(input);
  if (!parsed) return { ok: false, error: INVALID_LINK_MSG };

  const spotifyUrl = `https://open.spotify.com/${parsed.kind}/${parsed.id}`;
  let title = input.trim();
  let coverUrl: string | null = null;

  try {
    const res = await fetchFn(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`,
    );
    if (res.ok) {
      const data = (await res.json()) as { title?: string; thumbnail_url?: string };
      if (data.title) title = data.title;
      coverUrl = data.thumbnail_url ?? null;
    }
  } catch {
    // oEmbed is best-effort; keep fallback title and no cover.
  }

  return {
    ok: true,
    playlist: { id: crypto.randomUUID(), spotifyUrl, uri: parsed.uri, title, coverUrl },
  };
}

/** Label for the record: the full title (CSS clamps it), or '' when it is really a link. */
export function turntableLabel(title: string | undefined): string {
  if (!title || /^(https?|spotify:)/i.test(title)) return '';
  return title;
}
