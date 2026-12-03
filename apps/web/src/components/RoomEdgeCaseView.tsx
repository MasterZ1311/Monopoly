import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Clock,
  Eye,
  Lock,
  RefreshCw,
  SearchX,
  Users,
  WifiOff,
} from 'lucide-react';
import type { RoomEdgeState } from '../store/roomStore';

interface RoomEdgeCaseViewProps {
  code: string;
  state: Exclude<RoomEdgeState, 'NONE'>;
  message?: string | null;
  spectatorsAllowed?: boolean;
  onRetry?: () => void;
  onSpectate?: () => void;
}

const EDGE_CONFIG: Record<
  Exclude<RoomEdgeState, 'NONE'>,
  {
    title: string;
    description: string;
    icon: typeof Lock;
    accentClass: string;
    canRetry: boolean;
  }
> = {
  NOT_FOUND: {
    title: 'Room Not Found',
    description: 'This room code does not exist or has expired. Double-check the 6-character code or ask your friend for a fresh invite link.',
    icon: SearchX,
    accentClass: 'bg-slate-800 text-slate-300',
    canRetry: true,
  },
  LOCKED: {
    title: 'Room Is Locked',
    description: 'The host has locked this lobby so no new players can join right now. Ask the host to unlock the room, then try again.',
    icon: Lock,
    accentClass: 'bg-amber-500/20 text-amber-400',
    canRetry: true,
  },
  FULL: {
    title: 'Room Is Full',
    description: 'All player seats in this lobby are currently taken. You can retry if someone leaves, or watch the game as a spectator.',
    icon: Users,
    accentClass: 'bg-sky-500/20 text-sky-400',
    canRetry: true,
  },
  SPECTATORS_DISABLED: {
    title: 'Spectators Disabled',
    description: 'This game is already underway (or full) and the host has disabled spectator mode for this room.',
    icon: Ban,
    accentClass: 'bg-rose-500/20 text-rose-400',
    canRetry: false,
  },
  KICKED: {
    title: 'Removed From Room',
    description: 'You were removed from this room by the host.',
    icon: Ban,
    accentClass: 'bg-rose-500/20 text-rose-400',
    canRetry: false,
  },
  CLOSED: {
    title: 'Room Closed',
    description: 'This room has expired or was closed due to inactivity.',
    icon: Clock,
    accentClass: 'bg-slate-800 text-slate-300',
    canRetry: false,
  },
  OFFLINE: {
    title: 'Connection Error',
    description: 'Could not reach the game server. Check your internet connection and try again.',
    icon: WifiOff,
    accentClass: 'bg-rose-500/20 text-rose-400',
    canRetry: true,
  },
};

export function RoomEdgeCaseView({
  code,
  state,
  message,
  spectatorsAllowed,
  onRetry,
  onSpectate,
}: RoomEdgeCaseViewProps) {
  const cfg = EDGE_CONFIG[state];
  const Icon = cfg.icon;

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-200 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 text-center shadow-2xl space-y-5">
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-2xl ${cfg.accentClass}`}>
          <Icon className="h-7 w-7" />
        </div>

        <div className="space-y-2">
          {code && (
            <div className="inline-block rounded-lg bg-slate-800 px-2.5 py-0.5 font-mono text-xs font-bold tracking-widest text-slate-300">
              {code}
            </div>
          )}
          <h1 className="text-2xl font-bold text-white">{cfg.title}</h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            {message || cfg.description}
          </p>
        </div>

        <div className="space-y-2.5 pt-1">
          {state === 'FULL' && spectatorsAllowed && onSpectate && (
            <button
              type="button"
              onClick={onSpectate}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-sky-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-sky-400"
            >
              <Eye className="h-4 w-4" />
              Watch as Spectator
            </button>
          )}

          {cfg.canRetry && onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              <RefreshCw className="h-4 w-4" />
              Try Again
            </button>
          )}

          <Link
            to="/"
            className={`flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold transition ${
              cfg.canRetry && onRetry
                ? 'border border-slate-700 bg-slate-800 text-slate-200 hover:bg-slate-700'
                : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
            }`}
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Home
          </Link>
        </div>
      </div>
    </div>
  );
}
