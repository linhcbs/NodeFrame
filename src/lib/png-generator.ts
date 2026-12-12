import zlib from 'node:zlib';

// Precompute CRC32 table for valid PNG chunks
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width: number, height: number, rgba: Uint8Array): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter none
    const srcStart = y * width * 4;
    raw.set(rgba.subarray(srcStart, srcStart + width * 4), rowStart + 1);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });

  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function blendPixel(
  rgba: Uint8Array,
  idx: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  const alpha = clamp(a, 0, 1);
  if (alpha <= 0) return;
  const inv = 1 - alpha;
  const curA = rgba[idx + 3] / 255;
  const outA = alpha + curA * inv;
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * alpha + rgba[idx] * curA * inv) / outA);
  rgba[idx + 1] = Math.round((g * alpha + rgba[idx + 1] * curA * inv) / outA);
  rgba[idx + 2] = Math.round((b * alpha + rgba[idx + 2] * curA * inv) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

export type StarterFrameVariant = 'paic-ring' | 'finalist-gold' | 'noders-grid' | 'cohort-arc';

export function generateStarterFramePng(variant: StarterFrameVariant, size = 800): Buffer {
  const rgba = new Uint8Array(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const idx = (y * size + x) * 4;

      if (variant === 'paic-ring') {
        const innerR = size * 0.41;
        const outerR = size * 0.5;
        // Solid outer deep navy bezel outside innerR
        const bezelAlpha = smoothstep(innerR - 1.5, innerR + 1.5, dist);
        if (bezelAlpha > 0) {
          // Subtle radial shading between #0C0F14 and #172F57
          const t = clamp((dist - innerR) / (outerR - innerR), 0, 1);
          const r = 16 + t * 12;
          const g = 34 + t * 18;
          const b = 68 + t * 28;
          blendPixel(rgba, idx, r, g, b, bezelAlpha);
        }
        // Crisp inner cobalt ring (#91B3F5)
        const ring1 = 1 - smoothstep(1.5, 4.5, Math.abs(dist - (innerR + 6)));
        blendPixel(rgba, idx, 145, 179, 245, ring1 * 0.95);

        // Outer hairline (#C5D2E8)
        const ring2 = 1 - smoothstep(0.8, 2.2, Math.abs(dist - (size * 0.475)));
        blendPixel(rgba, idx, 197, 210, 232, ring2 * 0.45);

        // Geometric directional ticks at 45 deg intervals
        const deg = ((angle * 180) / Math.PI + 360) % 45;
        if ((deg < 1.2 || deg > 43.8) && dist > innerR + 14 && dist < size * 0.465) {
          blendPixel(rgba, idx, 255, 255, 255, 0.85);
        }

        // Bottom solid badge band
        if (y > size * 0.84 && dist > innerR - 8) {
          const bandMask = smoothstep(size * 0.84, size * 0.845, y);
          blendPixel(rgba, idx, 12, 15, 20, bandMask * 0.92);
        }
      } else if (variant === 'finalist-gold') {
        const innerR = size * 0.405;
        const bezelAlpha = smoothstep(innerR - 1.5, innerR + 1.5, dist);
        if (bezelAlpha > 0) {
          blendPixel(rgba, idx, 12, 15, 20, bezelAlpha * 0.96);
        }
        // Double warm gold accent rings (#E6C47A)
        const gold1 = 1 - smoothstep(2, 5, Math.abs(dist - (innerR + 5)));
        const gold2 = 1 - smoothstep(1, 3, Math.abs(dist - (innerR + 18)));
        blendPixel(rgba, idx, 230, 196, 122, gold1);
        blendPixel(rgba, idx, 230, 196, 122, gold2 * 0.7);

        // 4 subtle corner chevrons
        const edgeDist = Math.min(x, size - 1 - x, y, size - 1 - y);
        const cornerDist = Math.max(Math.abs(dx), Math.abs(dy));
        if (edgeDist > 18 && edgeDist < 24 && cornerDist > size * 0.36) {
          blendPixel(rgba, idx, 230, 196, 122, 0.85);
        }
      } else if (variant === 'noders-grid') {
        // Rounded square cutout with architectural navy frame
        const halfBox = size * 0.405;
        const cornerR = 44;
        const qx = Math.max(Math.abs(dx) - (halfBox - cornerR), 0);
        const qy = Math.max(Math.abs(dy) - (halfBox - cornerR), 0);
        const boxDist = Math.hypot(qx, qy) - cornerR;

        const frameAlpha = smoothstep(-1.5, 1.5, boxDist);
        if (frameAlpha > 0) {
          blendPixel(rgba, idx, 23, 47, 87, frameAlpha);
        }
        // Crisp inner white border
        const borderAlpha = 1 - smoothstep(1.2, 3.2, Math.abs(boxDist - 4));
        blendPixel(rgba, idx, 255, 255, 255, borderAlpha * 0.9);

        // Soft blue outer architectural stripe
        const outerBorder = 1 - smoothstep(1.5, 4, Math.abs(boxDist - 22));
        blendPixel(rgba, idx, 145, 179, 245, outerBorder * 0.65);

        // Corner registration crosshairs
        const nearCorner = Math.abs(dx) > size * 0.42 && Math.abs(dy) > size * 0.42;
        if (nearCorner && (Math.abs(Math.abs(dx) - size * 0.455) < 1.5 || Math.abs(Math.abs(dy) - size * 0.455) < 1.5)) {
          blendPixel(rgba, idx, 255, 255, 255, 0.7);
        }
      } else {
        // cohort-arc: deep navy bezel with sweeping ice-blue lower arc
        const innerR = size * 0.415;
        const bezelAlpha = smoothstep(innerR - 1.5, innerR + 1.5, dist);
        if (bezelAlpha > 0) {
          blendPixel(rgba, idx, 16, 36, 71, bezelAlpha);
        }
        const arcRing = 1 - smoothstep(1.5, 4.5, Math.abs(dist - (innerR + 5)));
        blendPixel(rgba, idx, 197, 210, 232, arcRing * 0.95);

        if (dy > size * 0.14) {
          const lowerBand = 1 - smoothstep(4, 14, Math.abs(dist - (innerR + 24)));
          blendPixel(rgba, idx, 145, 179, 245, lowerBand * 0.92);
        }
      }
    }
  }

  return encodeRgbaPng(size, size, rgba);
}
