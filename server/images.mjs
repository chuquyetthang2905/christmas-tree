// Kiểm tra nội dung thật của file ảnh và chuẩn hoá: xoay đúng chiều, thu nhỏ, mã hoá lại, bỏ toàn bộ metadata.
import sharp from 'sharp';

sharp.concurrency(1);
sharp.cache(false);

const MAX_PIXELS = 50_000_000; // chặn "bom giải nén"
const FULL_MAX = 1600;
const THUMB_MAX = 512;

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1']);

/** Nhận diện định dạng qua magic bytes, không tin tên file hay Content-Type. */
export function sniffImageType(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 16) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const major = buf.toString('ascii', 8, 12);
    if (HEIF_BRANDS.has(major)) return 'heic';
    // kiểm tra compatible brands
    const boxSize = buf.readUInt32BE(0);
    for (let o = 16; o + 4 <= Math.min(boxSize, buf.length, 64); o += 4) {
      if (HEIF_BRANDS.has(buf.toString('ascii', o, o + 4))) return 'heic';
    }
  }
  return null;
}

async function heicToSharp(buf) {
  // Nạp chậm: thư viện libheif (wasm) chỉ dùng khi có ảnh HEIC
  const { default: decode } = await import('heic-decode');
  const images = await decode.all({ buffer: buf });
  if (!images.length) throw new Error('heic_empty');
  const img = images[0];
  if (img.width * img.height > MAX_PIXELS) throw new Error('too_large');
  const { width, height, data } = await img.decode();
  // libheif đã áp dụng irot/imir nên ảnh đã đúng chiều
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), {
    raw: { width, height, channels: 4 },
    limitInputPixels: MAX_PIXELS,
  });
}

/**
 * @returns {Promise<{ full: Buffer, thumb: Buffer, width: number, height: number }>}
 */
export async function processImage(buf) {
  const type = sniffImageType(buf);
  if (!type) {
    const err = new Error('unsupported_type');
    err.status = 415;
    throw err;
  }

  let base;
  if (type === 'heic') {
    base = await heicToSharp(buf);
  } else {
    const meta = await sharp(buf, { limitInputPixels: MAX_PIXELS }).metadata();
    if (!meta.width || !meta.height || meta.width * meta.height > MAX_PIXELS) throw Object.assign(new Error('too_large'), { status: 413 });
    if ((meta.pages || 1) > 1) throw Object.assign(new Error('animated_not_supported'), { status: 415 });
    // .rotate() không tham số = xoay theo EXIF Orientation rồi bỏ tag
    base = sharp(buf, { limitInputPixels: MAX_PIXELS, failOn: 'error' }).rotate();
  }

  // Mặc định sharp KHÔNG giữ EXIF/GPS/XMP/ICC khi xuất; không gọi withMetadata()/keepMetadata()
  const fullPipe = base
    .clone()
    .resize({ width: FULL_MAX, height: FULL_MAX, fit: 'inside', withoutEnlargement: true })
    .flatten({ background: '#ffffff' })
    .toColourspace('srgb')
    .jpeg({ quality: 84, mozjpeg: true, progressive: true });
  const { data: full, info } = await fullPipe.toBuffer({ resolveWithObject: true });

  const thumb = await sharp(full)
    .resize({ width: THUMB_MAX, height: THUMB_MAX, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toBuffer();

  return { full, thumb, width: info.width, height: info.height };
}
