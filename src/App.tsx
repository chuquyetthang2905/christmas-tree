import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { api, ApiError, type Me, type Photo, type Role } from './api';
import { probeAssets, type AssetInfo } from './assets';
import { dropGift, gallery, motion, setCursor, setDay, setPhotoMode, setScatter, startGrow, stepPhoto } from './motion';
import { detectTier, lowerTier, QUALITY, type Tier } from './quality';
import { Login } from './ui/Login';
import { Intro, WishCard } from './ui/Intro';
import { PhotoModal } from './ui/PhotoModal';
import { Loading } from './ui/Loading';
import { PhotoMenu, useGallery } from './ui/PhotoMenu';
import { Slideshow } from './ui/Slideshow';

const Experience = lazy(() => import('./scene/Experience').then((m) => ({ default: m.Experience })));
const AdminPanel = lazy(() => import('./ui/AdminPanel').then((m) => ({ default: m.AdminPanel })));
const GesturePanel = lazy(() => import('./ui/GesturePanel').then((m) => ({ default: m.GesturePanel })));

type Phase = 'loading' | 'login' | 'intro' | 'main';

export default function App() {
  const [phase, setPhase] = useState<Phase>('loading');
  const [me, setMe] = useState<Me | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [assets, setAssets] = useState<AssetInfo | null>(null);
  const [tier, setTier] = useState<Tier>(() => detectTier());
  const [sceneReady, setSceneReady] = useState(false);
  const [progress, setProgress] = useState({ v: 0.08, label: 'Đang mở hộp quà…' });
  const [hidden, setHidden] = useState(() => document.hidden);
  const [scattered, setScattered] = useState(false);
  const [isDay, setIsDay] = useState(() => motion.dayTarget === 1);
  const [selected, setSelected] = useState<{ id: string; x: number; y: number } | null>(null);
  const [showMenu, setShowMenu] = useState(false);
  const g = useGallery();
  const [showWish, setShowWish] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [gestureOn, setGestureOn] = useState(false);
  const [musicOn, setMusicOn] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  const lastDecline = useRef(0);

  const loadSession = useCallback(async () => {
    try {
      const m = await api.me();
      setMe(m);
      setProgress({ v: 0.25, label: 'Đang chuẩn bị ảnh…' });
      const [ps, as] = await Promise.all([api.photos(), probeAssets()]);
      setProgress({ v: 0.45, label: 'Đang dựng làng tuyết…' });
      setPhotos(ps);
      setAssets(as);
      setPhase(motion.growing ? 'main' : 'intro');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) setPhase('login');
      else setPhase('login');
    }
  }, []);

  useEffect(() => {
    loadSession();
  }, [loadSession]);

  const onLogin = (_role: Role) => {
    setPhase('loading');
    loadSession();
  };

  const open = () => {
    if (assets?.music) {
      const a = new Audio(assets.music);
      a.loop = true;
      a.volume = 0.55;
      audio.current = a;
      a.play().then(() => setMusicOn(true)).catch(() => setMusicOn(false));
    }
    startGrow();
    setPhase('main');
    window.setTimeout(() => setShowWish(true), 6500);
  };

  const toggleMusic = () => {
    const a = audio.current ?? (assets?.music ? new Audio(assets.music) : null);
    if (!a) return;
    audio.current = a;
    a.loop = true;
    if (a.paused) a.play().then(() => setMusicOn(true)).catch(() => setMusicOn(false));
    else {
      a.pause();
      setMusicOn(false);
    }
  };

  const toggleDay = () => {
    const next = !isDay;
    setIsDay(next);
    setDay(next);
  };

  const toggleScatter = () => {
    const next = !scattered;
    setScattered(next);
    setScatter(next);
  };

  // đồng bộ nút Tung/Ghép khi điều khiển bằng cử chỉ
  useEffect(() => {
    if (!gestureOn) return;
    const id = window.setInterval(() => setScattered(motion.scatterTarget === 1), 300);
    return () => window.clearInterval(id);
  }, [gestureOn]);

  const onDecline = useCallback(() => {
    if (new URLSearchParams(location.search).has('lock')) return; // ?lock=1: giữ nguyên mức chất lượng
    const now = performance.now();
    if (now - lastDecline.current < 5000) return;
    lastDecline.current = now;
    setTier((t) => lowerTier(t));
  }, []);

  const logout = async () => {
    await api.logout().catch(() => undefined);
    audio.current?.pause();
    location.reload();
  };

  useEffect(() => () => audio.current?.pause(), []);

  // Tab ẩn: dừng render và tạm dừng nhạc để tiết kiệm pin
  useEffect(() => {
    let resume = false;
    const onVis = () => {
      setHidden(document.hidden);
      const a = audio.current;
      if (!a) return;
      if (document.hidden) {
        resume = !a.paused;
        a.pause();
      } else if (resume) a.play().catch(() => undefined);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const onSelectPhoto = useCallback((p: Photo, x: number, y: number) => setSelected({ id: p.id, x, y }), []);
  const onSlideStep = useCallback((d: number) => stepPhoto(d), []);
  const closeSlides = useCallback(() => setPhotoMode('tree'), []);

  const onSceneReady = useCallback(() => {
    setProgress({ v: 1, label: 'Sẵn sàng!' });
    window.setTimeout(() => setSceneReady(true), 350);
  }, []);

  const q = QUALITY[tier];
  const shown = photos.slice(-q.photos);
  const selIndex = selected ? shown.findIndex((p) => p.id === selected.id) : -1;
  // con trỏ ảnh 3D đi theo ảnh đang xem
  useEffect(() => {
    if (selIndex >= 0 && gallery.cursor !== selIndex) setCursor(selIndex);
  }, [selIndex]);
  // ...và ngược lại: vuốt bằng cử chỉ khi đang mở ảnh thì ảnh phóng to cũng đổi theo
  useEffect(() => {
    const p = shown[g.cursor];
    setSelected((s) => (s && p && s.id !== p.id ? { ...s, id: p.id } : s));
  }, [g.cursor]); // eslint-disable-line react-hooks/exhaustive-deps
  const gestureOpenPhoto = useCallback(() => {
    const p = shown[gallery.cursor];
    if (p) setSelected({ id: p.id, x: window.innerWidth / 2, y: window.innerHeight / 2 });
  }, [shown]);
  const gestureClosePhoto = useCallback(() => setSelected(null), []);
  const gestureDay = useCallback((v: boolean) => {
    setIsDay(v);
    setDay(v);
  }, []);
  const isAdmin = me?.role === 'admin';
  const portrait = typeof window !== 'undefined' && window.innerWidth / window.innerHeight < 0.8;

  if (phase === 'loading') return <Loading progress={progress.v} label={progress.label} done={false} />;
  if (phase === 'login' || !me || !assets) return <Login onDone={onLogin} />;

  return (
    <>
      <div className="canvas-wrap">
        <Canvas
          frameloop={hidden ? 'never' : 'always'}
          shadows={q.shadows ? 'percentage' : false}
          dpr={q.dpr}
          camera={{ position: [0, 7, portrait ? 34 : 24], fov: 50, near: 0.1, far: 1000 }}
          gl={{ antialias: !q.bloom, powerPreference: 'high-performance', alpha: false, stencil: false }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
            setProgress((p) => (p.v < 0.65 ? { v: 0.65, label: 'Đang biên dịch hiệu ứng…' } : p));
          }}
        >
          <Suspense fallback={null}>
            <Experience key={tier} q={q} houses={assets.houses} photos={photos} onSelectPhoto={onSelectPhoto} onDecline={onDecline} onReady={onSceneReady} />
          </Suspense>
        </Canvas>
      </div>

      {phase === 'intro' && sceneReady && <Intro name={me.name} ready onOpen={open} />}
      {phase === 'intro' && <Loading progress={progress.v} label={progress.label} done={sceneReady} />}

      {phase === 'main' && (
        <>
          <div className="hud top">
            <span className="chip" title="Chất lượng hiển thị (tự giảm nếu máy yếu)">
              {tier === 'high' ? '✨ Cao' : tier === 'medium' ? '⚡ Vừa' : '🍃 Nhẹ'}
            </span>
            <button className="chip" onClick={logout}>
              Thoát
            </button>
          </div>
          <nav className="hud bottom" aria-label="Điều khiển">
            <button className="btn primary" onClick={toggleScatter}>
              {scattered ? '✨ Ghép' : '💫 Tung'}
            </button>
            <button className="btn icon" onClick={toggleDay} aria-label={isDay ? 'Chuyển sang đêm' : 'Chuyển sang ngày'} title={isDay ? 'Đêm' : 'Ngày'}>
              {isDay ? '🌙' : '☀️'}
            </button>
            <button className="btn icon" onClick={dropGift} aria-label="Ông già Noel thả quà" title="Thả quà">
              🎁
            </button>
            <button className="btn icon" onClick={() => setShowWish(true)} aria-label="Lời chúc">
              💌
            </button>
            {assets.music && (
              <button className="btn icon" onClick={toggleMusic} aria-label={musicOn ? 'Tắt nhạc' : 'Bật nhạc'}>
                {musicOn ? '🔊' : '🔇'}
              </button>
            )}
            {assets.gestureModel && (
              <button className={`btn icon ${gestureOn ? 'on' : ''}`} onClick={() => setGestureOn((v) => !v)} aria-label="Điều khiển bằng cử chỉ tay">
                ✋
              </button>
            )}
            {shown.length > 0 && (
              <button className={`btn icon ${showMenu ? 'on' : ''}`} onClick={() => setShowMenu((v) => !v)} aria-label="Khung & trưng bày ảnh" title="Khung & trưng bày ảnh">
                📸
              </button>
            )}
            {isAdmin && (
              <button className="btn icon" onClick={() => setShowAdmin(true)} aria-label="Thêm ảnh">
                🖼️
              </button>
            )}
          </nav>
          {photos.length === 0 && isAdmin && <p className="hint">Bấm 🖼️ để treo ảnh lên cây</p>}
        </>
      )}

      {showWish && <WishCard name={me.name} from={me.from} wish={me.wish} onClose={() => setShowWish(false)} />}

      {phase === 'main' && showMenu && <PhotoMenu onClose={() => setShowMenu(false)} />}
      {phase === 'main' && g.mode === 'slideshow' && shown.length > 0 && (
        <Slideshow photos={shown} index={Math.min(g.cursor, shown.length - 1)} onStep={onSlideStep} onClose={closeSlides} />
      )}

      {selected && selIndex >= 0 && (
        <PhotoModal
          photos={shown}
          index={selIndex}
          origin={selected}
          isAdmin={isAdmin}
          onIndex={(i) => setSelected((s) => (s && shown[i] ? { ...s, id: shown[i].id } : s))}
          onClose={() => setSelected(null)}
          onUpdated={(p) => {
            setPhotos((ps) => ps.map((x) => (x.id === p.id ? p : x)));
          }}
          onDeleted={(id) => {
            setPhotos((ps) => ps.filter((x) => x.id !== id));
            setSelected(null);
          }}
        />
      )}

      <Suspense fallback={null}>
        {showAdmin && isAdmin && (
          <AdminPanel
            photos={photos}
            maxPhotos={me.maxPhotos}
            onAdded={(p) => setPhotos((ps) => [...ps, p])}
            onDeleted={(id) => setPhotos((ps) => ps.filter((x) => x.id !== id))}
            onClose={() => setShowAdmin(false)}
          />
        )}
        {gestureOn && (
          <GesturePanel
            onClose={() => setGestureOn(false)}
            onOpenPhoto={gestureOpenPhoto}
            onClosePhoto={gestureClosePhoto}
            onDay={gestureDay}
            onScatter={setScattered}
          />
        )}
      </Suspense>
    </>
  );
}
