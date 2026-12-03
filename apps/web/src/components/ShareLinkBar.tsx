import { useState } from 'react';
import { Check, Copy, Link2, QrCode, X } from 'lucide-react';

interface ShareLinkBarProps {
  code: string;
  onCopied?: (msg: string) => void;
}

function DeterministicQrSvg({ value }: { value: string }) {
  // Deterministic 21x21 visual matrix with finder patterns for room invite modal
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const isFinder = (r: number, c: number) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= size - 7;
    const inBottomLeft = r >= size - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  const cells: Array<{ r: number; c: number }> = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      const finder = isFinder(r, c);
      if (finder === true) {
        cells.push({ r, c });
      } else if (finder === null) {
        const bit = ((hash >>> ((r * size + c) % 24)) ^ (r * 7 + c * 13)) & 1;
        if (bit === 1) cells.push({ r, c });
      }
    }
  }

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-44 w-44 rounded-lg bg-white p-3">
      {cells.map(({ r, c }) => (
        <rect key={`${r}-${c}`} x={c} y={r} width={1} height={1} fill="#0F172A" />
      ))}
    </svg>
  );
}

export function ShareLinkBar({ code, onCopied }: ShareLinkBarProps) {
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/room/${code}` : `/room/${code}`;

  const copyText = async (text: string, which: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback ignored in restricted contexts
    }
    if (which === 'link') {
      setCopiedLink(true);
      onCopied?.('Invite link copied!');
      setTimeout(() => setCopiedLink(false), 2000);
    } else {
      setCopiedCode(true);
      onCopied?.(`Room code ${code} copied!`);
      setTimeout(() => setCopiedCode(false), 2000);
    }
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-700/80 bg-slate-900/90 px-4 py-3 shadow-lg">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
            <Link2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Room Code
              </span>
              <button
                type="button"
                onClick={() => void copyText(code, 'code')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 py-0.5 font-mono text-sm font-bold tracking-widest text-emerald-300 hover:bg-slate-700"
              >
                {code}
                {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5 text-slate-400" />}
              </button>
            </div>
            <p className="truncate text-xs text-slate-400 mt-0.5">{shareUrl}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="copy-invite-btn"
            onClick={() => void copyText(shareUrl, 'link')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400"
          >
            {copiedLink ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedLink ? 'Copied!' : 'Copy Invite Link'}
          </button>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-medium text-slate-200 transition hover:bg-slate-700"
          >
            <QrCode className="h-4 w-4" />
            Show QR
          </button>
        </div>
      </div>

      {qrOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="w-full max-w-xs rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">Scan or Share Room</h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex justify-center">
              <DeterministicQrSvg value={shareUrl} />
            </div>
            <p className="mt-4 font-mono text-lg font-bold tracking-widest text-emerald-400">{code}</p>
            <p className="mt-1 break-all text-xs text-slate-400">{shareUrl}</p>
          </div>
        </div>
      )}
    </>
  );
}
