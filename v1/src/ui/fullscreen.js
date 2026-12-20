// FRUIT MY V1 — optional fullscreen (Android Chrome + desktop browsers).
// Falls back safely where the Fullscreen API is missing or blocked (e.g. iPhone Safari,
// in-app browsers): the game keeps running normally and the player gets a hint instead.
const el = () => document.documentElement;
export const fullscreen = {
  get supported() {
    const d = el();
    return !!(d.requestFullscreen || d.webkitRequestFullscreen) && (document.fullscreenEnabled ?? document.webkitFullscreenEnabled ?? true) !== false;
  },
  get active() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  /** Resolves to { ok, reason } and never throws. */
  async toggle() {
    if (!this.supported) return { ok: false, reason: 'unsupported' };
    try {
      if (this.active) {
        await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      } else {
        const d = el(), req = d.requestFullscreen || d.webkitRequestFullscreen;
        await req.call(d, { navigationUI: 'hide' });
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: 'blocked' };
    }
  },
};
