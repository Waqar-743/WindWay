import { useState } from 'react';

/**
 * A light YouTube facade: only a thumbnail image loads with the page. The
 * player (about a megabyte of scripts) loads when the visitor presses play,
 * so the site opens as fast as before.
 */
export default function YouTubeTrailer({ id, title }: { id: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  const warm = () => {
    // Open the connection while the pointer is on its way, so playback starts sooner.
    if (document.querySelector('link[data-yt-warm]')) return;
    for (const href of ['https://www.youtube-nocookie.com', 'https://i.ytimg.com']) {
      const link = document.createElement('link');
      link.rel = 'preconnect'; link.href = href; link.dataset.ytWarm = '';
      document.head.append(link);
    }
  };
  return <div className="wl-trailer-frame">
    {playing
      ? <iframe src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`} title={title} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      : <button type="button" className="wl-trailer-play" onPointerEnter={warm} onFocus={warm} onClick={() => { warm(); setPlaying(true); }} aria-label={`Play video: ${title}`}>
        <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" width="480" height="360" loading="lazy" decoding="async" onError={(event) => { event.currentTarget.hidden = true; }} />
        <span className="wl-trailer-button" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m8 5 11 7-11 7Z" /></svg></span>
        <span className="wl-trailer-note">Plays from YouTube</span>
      </button>}
  </div>;
}
