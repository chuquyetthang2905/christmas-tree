/** Nhạc nền: ưu tiên file /audio/music.mp3 (nếu có), nếu không thì phát âm thanh từ trình phát YouTube nhúng (ẩn hình). */
export const YOUTUBE_ID = 'F074LkX6zr4'; // MIN x VINCOM - Hòa nhập Giáng sinh

/** Giao diện tối thiểu giống HTMLAudioElement để App dùng chung. */
export interface MusicPlayer {
  readonly paused: boolean;
  play(): Promise<void>;
  pause(): void;
}

interface YTPlayer {
  playVideo(): void;
  pauseVideo(): void;
  seekTo(s: number, allowSeekAhead: boolean): void;
  setVolume(v: number): void;
  destroy(): void;
}
interface YTApi {
  Player: new (el: HTMLElement, opts: unknown) => YTPlayer;
  PlayerState: { ENDED: number; PLAYING: number };
}
declare global {
  interface Window {
    YT?: YTApi;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiPromise: Promise<YTApi> | null = null;
function loadYouTubeApi(): Promise<YTApi> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise<YTApi>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve(window.YT as YTApi);
    };
    const s = document.createElement('script');
    s.src = 'https://www.youtube.com/iframe_api';
    s.async = true;
    s.onerror = () => {
      apiPromise = null;
      reject(new Error('Không tải được YouTube API'));
    };
    document.head.appendChild(s);
  });
  return apiPromise;
}

export function createYouTubeMusic(videoId: string, volume = 55): MusicPlayer {
  // iframe tự tạo để đặt referrerpolicy (server gửi Referrer-Policy: no-referrer, YouTube sẽ từ chối nhúng nếu không có origin)
  const holder = document.createElement('div');
  holder.setAttribute('aria-hidden', 'true');
  holder.style.cssText = 'position:fixed;left:-9999px;top:0;width:200px;height:200px;overflow:hidden;pointer-events:none;opacity:0';
  const frame = document.createElement('iframe');
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  frame.allow = 'autoplay; encrypted-media';
  frame.title = 'Nhạc nền';
  frame.src =
    `https://www.youtube-nocookie.com/embed/${videoId}?enablejsapi=1&autoplay=1&controls=0&playsinline=1&rel=0` +
    `&origin=${encodeURIComponent(location.origin)}`;
  holder.appendChild(frame);
  document.body.appendChild(holder);

  let player: YTPlayer | null = null;
  let ready = false;
  let wantPlay = true;
  let paused = false;
  let destroyed = false;

  loadYouTubeApi()
    .then((YT) => {
      if (destroyed) return;
      player = new YT.Player(frame, {
        events: {
          onReady: () => {
            ready = true;
            player?.setVolume(volume);
            if (wantPlay) player?.playVideo();
          },
          onStateChange: (e: { data: number }) => {
            if (e.data === YT.PlayerState.ENDED) {
              player?.seekTo(0, true);
              player?.playVideo();
            }
          },
        },
      });
    })
    .catch(() => {
      paused = true;
    });

  return {
    get paused() {
      return paused;
    },
    play() {
      wantPlay = true;
      paused = false;
      if (ready) player?.playVideo();
      return Promise.resolve();
    },
    pause() {
      wantPlay = false;
      paused = true;
      if (ready) player?.pauseVideo();
    },
  };
}
