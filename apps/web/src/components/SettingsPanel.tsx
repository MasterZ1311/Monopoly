import type { RoomSettings } from '@monopoly/shared';

interface SettingsPanelProps {
  settings: RoomSettings;
  isHost: boolean;
  onUpdate: (patch: Partial<RoomSettings>) => void;
}

export function SettingsPanel({ settings, isHost, onUpdate }: SettingsPanelProps) {
  const toggle = (key: keyof RoomSettings, value: boolean) => {
    if (!isHost) return;
    onUpdate({ [key]: value });
  };

  const isMega = settings.mode === 'MEGA';
  const maxPlayerOptions = isMega
    ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
    : [2, 3, 4, 5, 6, 7, 8];

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          {isMega ? 'Mega Rules & Timers' : 'House Rules & Timers'}
        </h2>
        {!isHost && (
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-400">
            Host Only
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Starting Cash</span>
          <select
            disabled={!isHost}
            value={settings.startingCash}
            onChange={(e) => onUpdate({ startingCash: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            {isMega ? (
              <>
                <option value={5000}>$5,000 (Tight Mega)</option>
                <option value={10000}>$10,000 (Mega Default)</option>
                <option value={25000}>$25,000 (Billionaire)</option>
              </>
            ) : (
              <>
                <option value={1000}>$1,000 (Tight)</option>
                <option value={1500}>$1,500 (Official)</option>
                <option value={2000}>$2,000 (Fast)</option>
                <option value={2500}>$2,500 (Rich)</option>
              </>
            )}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Max Players</span>
          <select
            disabled={!isHost}
            value={settings.maxPlayers}
            onChange={(e) => onUpdate({ maxPlayers: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            {maxPlayerOptions.map((n) => (
              <option key={n} value={n}>
                {n} Players
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Turn Timer</span>
          <select
            disabled={!isHost}
            value={settings.turnTimerSeconds}
            onChange={(e) => onUpdate({ turnTimerSeconds: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            <option value={0}>Disabled</option>
            <option value={30}>30s (Blitz)</option>
            <option value={60}>60s (Standard)</option>
            <option value={90}>90s (Relaxed)</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Time Bank</span>
          <select
            disabled={!isHost}
            value={settings.timeBankSeconds}
            onChange={(e) => onUpdate({ timeBankSeconds: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            <option value={0}>None</option>
            <option value={60}>60s</option>
            <option value={120}>120s (Default)</option>
            <option value={180}>180s</option>
          </select>
        </label>
      </div>

      <div className="space-y-2 pt-1 text-xs">
        {(
          [
            ['auctionsEnabled', 'Auctions on Declined Property', 'Official rule: declined deeds go to auction'],
            ['freeParkingPot', 'Free Parking Pot', 'Taxes & fines collect in center pot'],
            ['doubleGoOnExactLanding', 'Double GO ($400) on Exact Landing', 'Landing directly on GO pays $400'],
            ['collectRentInJail', 'Collect Rent While in Jail', 'Owners still collect rent in Jail'],
            ['evenBuildRule', 'Even Building Rule', 'Must build/sell houses evenly across set'],
            ['botTakeoverOnDisconnect', 'Bot Takeover on Disconnect', 'Bot plays turns if player drops >45s'],
          ] as Array<[keyof RoomSettings, string, string]>
        ).map(([key, title, desc]) => {
          const checked = Boolean(settings[key]);
          return (
            <label
              key={key}
              className={`flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 ${
                isHost ? 'cursor-pointer hover:border-slate-700' : 'opacity-75'
              }`}
            >
              <div>
                <div className="font-medium text-slate-200">{title}</div>
                <div className="text-[11px] text-slate-500">{desc}</div>
              </div>
              <input
                type="checkbox"
                disabled={!isHost}
                checked={checked}
                onChange={(e) => toggle(key, e.target.checked)}
                className="h-4 w-4 accent-emerald-500"
              />
            </label>
          );
        })}
      </div>
    </div>
  );
}
