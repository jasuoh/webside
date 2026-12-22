/**
 * Sun over Heilbronn on 15 July: [hour, elevation, azimuth] in degrees.
 * 08-20 h are the values the shade-routing pipeline computed with pvlib;
 * the rows outside that range are approximate and only steer the light.
 */
const TABLE = [
  [4, -10, 38], [5.6, 0, 55], [6.5, 7.5, 65], [8, 21.1, 81], [9, 30.8, 92.1], [10, 40.5, 104.5], [11, 49.6, 119.6],
  [12, 57.2, 139.4], [13, 61.7, 165.6], [14, 61.7, 195.3], [15, 57, 221.2], [16, 49.3, 240.8], [17, 40.2, 255.8],
  [18, 30.5, 268.1], [19, 20.8, 279.2], [20, 11.3, 289.9], [21.4, 0, 304], [23, -13, 322], [24, -18, 335],
  [28, -10, 398], [29.6, 0, 415], [30.5, 7.5, 425], [32, 21.1, 441],
];

export function sunAt(hour) {
  let i = 1;
  while (i < TABLE.length - 1 && TABLE[i][0] < hour) i++;
  const [h0, e0, a0] = TABLE[i - 1], [h1, e1, a1] = TABLE[i];
  const t = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
  return { elevation: e0 + (e1 - e0) * t, azimuth: a0 + (a1 - a0) * t };
}
