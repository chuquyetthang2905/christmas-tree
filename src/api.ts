export type Role = 'viewer' | 'admin';

export interface Me {
  role: Role;
  name: string;
  from: string;
  wish: string;
  maxPhotos: number;
}

export interface Photo {
  id: string;
  w: number;
  h: number;
  message: string;
  createdAt: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

const HEADERS = { 'X-Requested-With': 'xmas' };

async function call<T>(method: string, url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body !== undefined ? { ...HEADERS, 'Content-Type': 'application/json' } : HEADERS,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* không phải JSON */
  }
  if (!res.ok) throw new ApiError(res.status, String(data.error ?? 'error'), data);
  return data as T;
}

export const api = {
  me: () => call<Me>('GET', '/api/me'),
  login: (code: string) => call<{ role: Role }>('POST', '/api/login', { code }),
  logout: () => call<{ ok: true }>('POST', '/api/logout', {}),
  photos: () => call<{ photos: Photo[] }>('GET', '/api/photos').then((r) => r.photos),
  updatePhoto: (id: string, message: string) =>
    call<{ photo: Photo }>('PATCH', `/api/photos/${id}`, { message }).then((r) => r.photo),
  deletePhoto: (id: string) => call<void>('DELETE', `/api/photos/${id}`),
};

export const photoUrl = (id: string, size: 'thumb' | 'full') => `/api/photos/${id}/${size}`;

/** Upload bằng XHR để có tiến trình. */
export function uploadPhoto(blob: Blob, filename: string, message: string, onProgress?: (p: number) => void): Promise<Photo> {
  return new Promise((resolve, reject) => {
    const fd = new FormData();
    fd.append('message', message);
    fd.append('photo', blob, filename);
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/photos');
    xhr.setRequestHeader('X-Requested-With', 'xmas');
    xhr.withCredentials = true;
    xhr.responseType = 'json';
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      const data = (xhr.response ?? {}) as { photo?: Photo; error?: string };
      if (xhr.status === 201 && data.photo) resolve(data.photo);
      else reject(new ApiError(xhr.status, data.error ?? 'upload_failed'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'network'));
    xhr.send(fd);
  });
}

export function errorText(e: unknown): string {
  if (!(e instanceof ApiError)) return 'Có lỗi xảy ra, thử lại nhé.';
  const map: Record<string, string> = {
    wrong_code: 'Mã chưa đúng rồi.',
    locked: 'Thử sai quá nhiều lần. Đợi một lát nhé.',
    unsupported_type: 'Chỉ nhận ảnh JPEG, PNG, WebP hoặc HEIC.',
    invalid_image: 'File ảnh bị hỏng hoặc không đọc được.',
    too_large: 'Ảnh quá lớn.',
    limit_file_size: 'Ảnh vượt quá dung lượng cho phép.',
    too_many_photos: 'Đã đạt số ảnh tối đa.',
    too_many_requests: 'Thao tác quá nhanh, đợi chút nhé.',
    busy: 'Máy chủ đang bận xử lý ảnh, thử lại sau vài giây.',
    unauthorized: 'Phiên đã hết hạn, hãy nhập lại mã.',
    forbidden: 'Bạn không có quyền làm việc này.',
    network: 'Mất kết nối mạng.',
  };
  return map[e.code] ?? `Lỗi (${e.code}).`;
}
