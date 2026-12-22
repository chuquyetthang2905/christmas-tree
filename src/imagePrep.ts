/**
 * Nén ảnh ngay trên trình duyệt trước khi tải lên: xoay theo EXIF, thu về ≤2048px, xuất JPEG.
 * Vẽ lại qua canvas nên EXIF/GPS cũng bị bỏ từ phía máy người dùng.
 * HEIC mà trình duyệt không đọc được thì gửi nguyên file, máy chủ sẽ tự chuyển đổi.
 */
const MAX_SIDE = 2048;
export const MAX_RAW_BYTES = 20 * 1024 * 1024;

export const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name);

export async function prepareImage(file: File): Promise<{ blob: Blob; name: string }> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.9));
    canvas.width = canvas.height = 0;
    if (blob && blob.size > 0) return { blob, name: 'photo.jpg' };
  } catch {
    /* trình duyệt không giải mã được (thường là HEIC trên Chrome/Android) */
  }
  if (file.size > MAX_RAW_BYTES) throw new Error('too_large');
  return { blob: file, name: isHeic(file) ? 'photo.heic' : 'photo' };
}
