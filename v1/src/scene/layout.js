// FRUIT MY V1 — garden layout (world units). Pure data, no Three.js objects.
//
// Camera looks from +Z toward the centre. Angles are measured from +X toward +Z,
// so 90° is the side closest to the default camera.
//   Plots 1–4 (starting plots) sit in front of the plaza,
//   plots 5–8 wrap around the sides, plot 9 (most expensive) sits behind it.

export const PLAZA_RADIUS = 3.35;
export const PLOT_RING = 7.0;       // distance from centre to each plot centre
export const SOCKET_RADIUS = 1.78;  // pedestal ring around each fruit platform
export const PLATFORM_SCALE = 1.12; // rarity platform size inside the pedestal
export const FRUIT_SCALE = 1.4;     // fruits shown bigger than in the gallery for readability
export const ISLAND_RADIUS = 14.2;
export const WATER_Y = -0.55;
export const PLAZA_TOP = 0.2;

const PLOT_ANGLES_DEG = { 1: 110, 2: 70, 3: 150, 4: 30, 5: 190, 6: -10, 7: 230, 8: 310, 9: 270 };

export const PLOTS = Object.entries(PLOT_ANGLES_DEG).map(([n, deg]) => {
  const a = (deg * Math.PI) / 180;
  return { plot: +n, angle: a, x: Math.cos(a) * PLOT_RING, z: Math.sin(a) * PLOT_RING };
}).sort((a, b) => a.plot - b.plot);

export const getPlotLayout = (n) => PLOTS[n - 1];
