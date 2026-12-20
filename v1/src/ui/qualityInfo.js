// FRUIT MY V1 — graphics presets (UI preferences only; saved locally on this device).
//   low       Battery Saver: 30 FPS cap, no shadows, lite scenery, 1× resolution
//   balanced  60 FPS target: lite scenery on phones, soft shadows, resolution adapts if the phone struggles
//   high      maximum detail: full scenery, 2048 shadows, up to 2× resolution
export const QUALITY_INFO = {
  low: { label: 'Battery Saver', desc: '30 FPS · no shadows · lower resolution', fps: 30 },
  balanced: { label: 'Balanced', desc: '60 FPS target · adapts resolution automatically', fps: 60 },
  high: { label: 'High', desc: 'Maximum detail · sharp shadows · full resolution', fps: 0 },
};
