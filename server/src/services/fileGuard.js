// فحص نوع الملف من البايتات نفسها (magic bytes) مش من الـ Content-Type اللي بيجي من العميل.
const SIGNATURES = [
  { kind: 'audio', type: 'audio/webm', bytes: [0x1a, 0x45, 0xdf, 0xa3] },
  { kind: 'audio', type: 'audio/ogg', bytes: [0x4f, 0x67, 0x67, 0x53] },
  { kind: 'audio', type: 'audio/mpeg', bytes: [0x49, 0x44, 0x33] },
  { kind: 'image', type: 'image/png', bytes: [0x89, 0x50, 0x4e, 0x47] },
  { kind: 'image', type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
  { kind: 'image', type: 'image/gif', bytes: [0x47, 0x49, 0x46, 0x38] },
];

function startsWith(buf, bytes) {
  if (buf.length < bytes.length) return false;
  return bytes.every((b, i) => buf[i] === b);
}

function hasAscii(buf, offset, text) {
  if (buf.length < offset + text.length) return false;
  return buf.slice(offset, offset + text.length).toString('latin1') === text;
}

export function sniffFile(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return { kind: 'unknown', type: null };

  for (const sig of SIGNATURES) {
    if (startsWith(buffer, sig.bytes)) return { kind: sig.kind, type: sig.type };
  }
  if (hasAscii(buffer, 4, 'ftyp')) return { kind: 'audio', type: 'audio/mp4' };
  if (hasAscii(buffer, 0, 'RIFF') && hasAscii(buffer, 8, 'WAVE')) return { kind: 'audio', type: 'audio/wav' };
  if (hasAscii(buffer, 0, 'RIFF') && hasAscii(buffer, 8, 'WEBP')) return { kind: 'image', type: 'image/webp' };
  if (buffer[0] === 0xff && (buffer[1] === 0xfb || buffer[1] === 0xf3 || buffer[1] === 0xf2)) return { kind: 'audio', type: 'audio/mpeg' };

  return { kind: 'unknown', type: null };
}

export const MAX_AUDIO_BYTES = 15 * 1024 * 1024; // ١٥ ميجا ≈ أكتر من ٣ دقايق webm
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
