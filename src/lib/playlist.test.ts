import { describe, expect, it, vi } from 'vitest';
import { INVALID_LINK_MSG, parseSpotifyUrl, resolvePlaylist } from './playlist';

const ID = '37i9dQZF1DWWQRwui0ExPn';

describe('parseSpotifyUrl', () => {
  it('parses a playlist URL with query', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/playlist/${ID}?si=abc`)).toEqual({
      kind: 'playlist',
      id: ID,
      uri: `spotify:playlist:${ID}`,
    });
  });
  it('parses album URLs', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/album/${ID}`)).toEqual({
      kind: 'album',
      id: ID,
      uri: `spotify:album:${ID}`,
    });
  });
  it('parses intl URLs', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/intl-de/playlist/${ID}`)?.id).toBe(ID);
  });
  it('parses raw URIs', () => {
    expect(parseSpotifyUrl(`spotify:playlist:${ID}`)).toEqual({
      kind: 'playlist',
      id: ID,
      uri: `spotify:playlist:${ID}`,
    });
  });
  it('rejects tracks, non-Spotify URLs and empty input', () => {
    expect(parseSpotifyUrl(`https://open.spotify.com/track/${ID}`)).toBeNull();
    expect(parseSpotifyUrl(`spotify:track:${ID}`)).toBeNull();
    expect(parseSpotifyUrl('https://example.com/playlist/abc')).toBeNull();
    expect(parseSpotifyUrl('')).toBeNull();
    expect(parseSpotifyUrl('   ')).toBeNull();
  });
});

describe('resolvePlaylist', () => {
  const url = `https://open.spotify.com/playlist/${ID}?si=abc`;
  const canonical = `https://open.spotify.com/playlist/${ID}`;

  it('uses oEmbed title and thumbnail', async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ title: 'Lofi', thumbnail_url: 'https://i.scdn.co/x' }),
    });
    const r = await resolvePlaylist(url, fetchFn as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.playlist.title).toBe('Lofi');
    expect(r.playlist.coverUrl).toBe('https://i.scdn.co/x');
    expect(r.playlist.spotifyUrl).toBe(canonical);
    expect(r.playlist.uri).toBe(`spotify:playlist:${ID}`);
    expect(r.playlist.id).toBeTruthy();
    expect(fetchFn).toHaveBeenCalledWith(
      `https://open.spotify.com/oembed?url=${encodeURIComponent(canonical)}`,
    );
  });

  it('falls back when fetch rejects', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new Error('offline'));
    const r = await resolvePlaylist(`  ${url}  `, fetchFn as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.playlist.title).toBe(url);
    expect(r.playlist.coverUrl).toBeNull();
  });

  it('falls back on non-ok response', async () => {
    const fetchFn = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) });
    const r = await resolvePlaylist(url, fetchFn as unknown as typeof fetch);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.playlist.title).toBe(url);
    expect(r.playlist.coverUrl).toBeNull();
  });

  it('rejects invalid links without fetching', async () => {
    const fetchFn = vi.fn();
    const r = await resolvePlaylist('https://example.com', fetchFn as unknown as typeof fetch);
    expect(r).toEqual({ ok: false, error: INVALID_LINK_MSG });
    expect(fetchFn).not.toHaveBeenCalled();
  });
});

import { turntableLabel } from './playlist'
describe('turntableLabel', () => {
  it('passes the full title, blanks URL-like titles', () => {
    expect(turntableLabel('Deep Focus Classics')).toBe('Deep Focus Classics')
    expect(turntableLabel('https://open.spotify.com/x')).toBe('')
    expect(turntableLabel('spotify:playlist:x')).toBe('')
    expect(turntableLabel(undefined)).toBe('')
  })
})
