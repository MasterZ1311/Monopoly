import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Compass, ArrowRight } from 'lucide-react';
import { extractRoomCode } from '../utils/tokens';

export function NotFoundPage() {
  const navigate = useNavigate();
  const [codeInput, setCodeInput] = useState('');
  const [err, setErr] = useState<string | null>(null);

  const handleGo = (e: FormEvent) => {
    e.preventDefault();
    const code = extractRoomCode(codeInput);
    if (code.length !== 6) {
      setErr('Enter a valid 6-character room code or invite link.');
      return;
    }
    navigate(`/room/${code}`);
  };

  return (
    <div className="min-h-dvh bg-[#0F172A] text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/95 p-7 text-center shadow-2xl space-y-5">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-800 text-emerald-400">
          <Compass className="h-7 w-7" />
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-bold uppercase tracking-widest text-emerald-400">404</div>
          <h1 className="text-2xl font-extrabold text-white">Page Not Found</h1>
          <p className="text-sm text-slate-400">
            The page you’re looking for doesn’t exist. If you have a room code, enter it below.
          </p>
        </div>

        <form onSubmit={handleGo} className="space-y-2.5 text-left">
          <div className="flex gap-2">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                setErr(null);
              }}
              placeholder="Room code (e.g. K7M9P2)"
              className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm font-mono uppercase text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400"
            >
              Join
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
          {err && <p className="text-xs text-rose-400">{err}</p>}
        </form>

        <Link
          to="/"
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800 py-3 text-sm font-semibold text-slate-200 hover:bg-slate-700"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    </div>
  );
}
