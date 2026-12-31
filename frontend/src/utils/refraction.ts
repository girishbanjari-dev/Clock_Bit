/**
 * Displacement maps that bend what is behind a pane of glass at its rim.
 *
 * Red moves the backdrop sideways and green up and down; 128 leaves it in place.
 */

/** Width of the curved rim, in pixels. */
const RIM = 18;

/** Distance to the outline of a rounded rectangle, negative inside, and which way is out. */
function toOutline(x: number, y: number, width: number, height: number, radius: number) {
  const px = x - width / 2;
  const py = y - height / 2;
  const qx = Math.abs(px) - (width / 2 - radius);
  const qy = Math.abs(py) - (height / 2 - radius);
  const distance = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - radius;
  let nx = 0;
  let ny = 0;
  if (qx > 0 && qy > 0) {
    const length = Math.hypot(qx, qy) || 1;
    nx = qx / length;
    ny = qy / length;
  } else if (qx > qy) nx = 1;
  else ny = 1;
  return { distance, nx: nx * Math.sign(px), ny: ny * Math.sign(py) };
}

/** RGBA pixels of the map for a pane of this size. */
export function displacementMap(width: number, height: number, radius: number): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const { distance, nx, ny } = toOutline(x + 0.5, y + 0.5, width, height, radius);
      // Flat in the middle, and steeper towards the outline like the edge of a drop
      const depth = Math.min(1, Math.max(0, 1 + distance / RIM));
      const bend = depth ** 2.4;
      const i = (y * width + x) * 4;
      // Inwards, so the rim shows what lies further inside
      pixels[i] = 128 - 127 * bend * nx;
      pixels[i + 1] = 128 - 127 * bend * ny;
      pixels[i + 2] = 128;
      pixels[i + 3] = 255;
    }
  }
  return pixels;
}
