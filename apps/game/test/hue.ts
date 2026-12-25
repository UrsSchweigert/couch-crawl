/** In degrees round the colour circle. */
function hue(color: number): number {
  const [r, g, b] = [color >> 16, (color >> 8) & 255, color & 255];
  const most = Math.max(r!, g!, b!);
  const range = most - Math.min(r!, g!, b!);
  const sixth =
    most === r ? (g! - b!) / range : most === g ? 2 + (b! - r!) / range : 4 + (r! - g!) / range;
  return (sixth * 60 + 360) % 360;
}
/** Degrees between the hues of two colours. */
export const hueApart = (a: number, b: number): number =>
  180 - Math.abs(Math.abs(hue(a) - hue(b)) - 180);
