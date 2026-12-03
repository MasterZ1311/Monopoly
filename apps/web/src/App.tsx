import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { WifiOff } from 'lucide-react';
import { HomePage } from './pages/HomePage';
import { RoomPage } from './pages/RoomPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { useRoomStore } from './store/roomStore';
import './utils/theme';

function ReconnectingBanner() {
  const { room, connected } = useRoomStore();
  if (!room || connected) return null;

  return (
    <div className="fixed top-3 left-1/2 z-[65] -translate-x-1/2 flex items-center gap-2 rounded-full border border-amber-500/50 bg-amber-950/95 px-4 py-1.5 text-xs font-semibold text-amber-200 shadow-xl backdrop-blur">
      <WifiOff className="h-3.5 w-3.5 animate-pulse text-amber-400" />
      Connection lost — reconnecting...
    </div>
  );
}

function GlobalToast() {
  const { toast, clearToast } = useRoomStore();
  if (!toast) return null;

  const colors =
    toast.type === 'error'
      ? 'border-rose-500/50 bg-rose-950/95 text-rose-200'
      : toast.type === 'success'
        ? 'border-emerald-500/50 bg-emerald-950/95 text-emerald-200'
        : 'border-slate-700 bg-slate-900/95 text-slate-100';

  return (
    <div
      onClick={clearToast}
      className={`animate-float-pop fixed top-4 right-4 z-[60] cursor-pointer rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur ${colors}`}
    >
      {toast.message}
    </div>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <GlobalToast />
        <ReconnectingBanner />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/room/:code" element={<RoomPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </MotionConfig>
  );
}

export default App;
