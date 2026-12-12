/**
 * The gameplay video shown on the website. Paste a YouTube link here
 * (youtu.be/…, youtube.com/watch?v=…, /shorts/… or /embed/…). While it is
 * empty, the trailer section is not shown.
 */
export const TRAILER_URL = 'https://youtu.be/GLRhjHzN4CA';

/** The 11-character video id from any common YouTube link, or null. */
export function youTubeId(url: string): string | null {
  const text = url.trim();
  if (!text) return null;
  let parsed: URL;
  try { parsed = new URL(text.includes('://') ? text : `https://${text}`); } catch { return null; }
  const host = parsed.hostname.replace(/^(www|m|music)\./, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = parsed.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, kind, value] = parsed.pathname.split('/');
    id = kind === 'watch' ? parsed.searchParams.get('v') : ['shorts', 'embed', 'live', 'v'].includes(kind) ? value ?? null : null;
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}
