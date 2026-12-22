/**
 * Average July temperature in Heilbronn for each hour, 0 to 23 h local time, in °C.
 * Hourly readings of the Schwäbisch Hall station, 2016 to 2025 (NOAA Global Hourly, station 10745),
 * plus 1.6 °C because Heilbronn lies 240 m lower (0.65 °C per 100 m).
 */
const STATION = [16.8, 15.9, 15.2, 14.6, 14.2, 13.6, 13.8, 14.9, 16.8, 18.6, 20.1, 21.2, 22.1, 22.6, 23.2, 23.5, 23.6, 23.7, 23.6, 23.1, 22.3, 20.9, 19, 17.4];
const LOWER = 1.6;

export function temperatureAt(hour) {
  const h = ((hour % 24) + 24) % 24, i = Math.floor(h);
  return STATION[i] + (STATION[(i + 1) % 24] - STATION[i]) * (h - i) + LOWER;
}
