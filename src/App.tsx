import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import { api, ApiError, type Me, type Photo, type Role } from './api';
import { probeAssets, type AssetInfo } from './assets';
import { motion, setScatter, startGrow } from './motion';
import { detectTier, lowerTier, QUALITY, type Tier } from './quality';
import { Login } from './ui/Login';
import { Intro, WishCard } from './ui/Intro';
import { PhotoModal } from './ui/PhotoModal';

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
  const [scattered, setScattered] = useState(false);
  const [selected, setSelected] = useState<Photo | null>(null);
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
      const [ps, as] = await Promise.all([api.photos(), probeAssets()]);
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

  const q = QUALITY[tier];
  const isAdmin = me?.role === 'admin';
  const portrait = typeof window !== 'undefined' && window.innerWidth / window.innerHeight < 0.8;

  if (phase === 'loading') {
    return (
      <div className="screen center">
        <div className="spinner" aria-label="Đang tải" />
      </div>
    );
  }
  if (phase === 'login' || !me || !assets) return <Login onDone={onLogin} />;

  return (
    <>
      <div className="canvas-wrap">
        <Canvas
          dpr={q.dpr}
          camera={{ position: [0, 5.5, portrait ? 29 : 20], fov: 50, near: 0.1, far: 300 }}
          gl={{ antialias: !q.bloom, powerPreference: 'high-performance', alpha: false, stencil: false }}
          onCreated={({ gl }) => {
            gl.toneMapping = THREE.ACESFilmicToneMapping;
            gl.toneMappingExposure = 1.05;
            setSceneReady(true);
          }}
        >
          <Suspense fallback={null}>
            <Experience key={tier} q={q} assets={assets} photos={photos} onSelectPhoto={setSelected} onDecline={onDecline} />
          </Suspense>
        </Canvas>
      </div>

      {phase === 'intro' && <Intro name={me.name} ready={sceneReady} onOpen={open} />}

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

      {selected && (
        <PhotoModal
          photo={selected}
          isAdmin={isAdmin}
          onClose={() => setSelected(null)}
          onUpdated={(p) => {
            setPhotos((ps) => ps.map((x) => (x.id === p.id ? p : x)));
            setSelected(p);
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
        {gestureOn && <GesturePanel onClose={() => setGestureOn(false)} />}
      </Suspense>
    </>
  );
}
