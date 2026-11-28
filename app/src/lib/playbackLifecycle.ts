export function onPlaybackExit(stop: (event: Event) => void): () => void {
  const onVisibility = (event: Event) => {
    if (document.hidden) stop(event);
  };

  // Cancel the playback session before any engine-level handler settles pending audio.
  document.addEventListener('visibilitychange', onVisibility, true);
  window.addEventListener('pagehide', stop, true);
  return () => {
    document.removeEventListener('visibilitychange', onVisibility, true);
    window.removeEventListener('pagehide', stop, true);
  };
}
