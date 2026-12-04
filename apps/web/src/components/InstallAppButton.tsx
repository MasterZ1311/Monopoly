import { useEffect, useState } from 'react';
import { Download, MonitorDown } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

/**
 * Renders a button that installs Monopoly Online as a standalone desktop/mobile webapp
 * when the browser exposes `beforeinstallprompt`, or shows a concise install hint.
 */
export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [showHint, setShowHint] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    setIsStandalone(standalone);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      setShowHint(false);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (isStandalone) return null;

  const handleClick = async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === 'accepted') {
        setDeferredPrompt(null);
      }
      return;
    }
    setShowHint((prev) => !prev);
  };

  return (
    <div className="flex flex-col items-center gap-2">
      <button
        type="button"
        onClick={() => void handleClick()}
        className="btn-tactile inline-flex items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-900/90 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:border-emerald-500/50 hover:text-emerald-300"
      >
        {deferredPrompt ? (
          <Download className="h-3.5 w-3.5 text-emerald-400" />
        ) : (
          <MonitorDown className="h-3.5 w-3.5 text-emerald-400" />
        )}
        Create Desktop App Shortcut
      </button>

      {showHint && (
        <div className="max-w-sm rounded-xl border border-slate-800 bg-slate-950/90 px-3.5 py-2 text-center text-[11px] text-slate-400">
          In Chrome/Edge, click the <span className="font-semibold text-slate-200">Install</span> icon in the address bar (or Menu &rarr; Cast, save, and share &rarr; Install page as app).
        </div>
      )}
    </div>
  );
}
