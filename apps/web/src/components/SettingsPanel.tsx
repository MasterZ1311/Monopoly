import { MEGA_MODE_OPTIONS, type MegaVariant, type RoomSettings } from '@monopoly/shared';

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
  const megaVariant: MegaVariant = settings.megaVariant ?? 'POLYGON_81';
  const isUltimate = isMega && megaVariant === 'ULTIMATE_120';
  const maxPlayerOptions = isMega
    ? [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]
    : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  const handleVariantChange = (nextVariant: MegaVariant) => {
    if (!isHost) return;
    onUpdate({
      megaVariant: nextVariant,
      startingCash: nextVariant === 'ULTIMATE_120' ? 2500 : 10000,
    });
  };

  return (
    <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
          {isUltimate ? 'Ultimate Mega Rules & Timers' : isMega ? 'Mega Rules & Timers' : 'House Rules & Timers'}
        </h2>
        {!isHost && (
          <span className="rounded-full bg-slate-800 px-2.5 py-0.5 text-[11px] text-slate-400">
            Host Only
          </span>
        )}
      </div>

      {isMega && (
        <div className="space-y-1.5">
          <div className="text-xs font-medium text-slate-400">Mega Map Edition</div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            {MEGA_MODE_OPTIONS.map((opt) => {
              const selected = megaVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  disabled={!isHost}
                  onClick={() => handleVariantChange(opt.id)}
                  className={`rounded-xl border px-3 py-2 text-left transition-colors disabled:opacity-65 ${
                    selected
                      ? 'border-amber-400 bg-amber-500/15 text-amber-100'
                      : 'border-slate-700 bg-slate-950/60 text-slate-400 hover:border-slate-600'
                  }`}
                >
                  <div className="font-semibold">{opt.name}</div>
                  <div className="text-[10px] text-slate-400">{opt.spaceCount} Spaces · {opt.trackCount} Tracks</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 text-xs">
        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Starting Cash</span>
          <select
            disabled={!isHost}
            value={settings.startingCash}
            onChange={(e) => onUpdate({ startingCash: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            {isUltimate ? (
              <>
                <option value={1500}>₹1,500 (Tight Ultimate)</option>
                <option value={2500}>₹2,500 (Ultimate Default)</option>
                <option value={5000}>₹5,000 (Fast Ultimate)</option>
                <option value={10000}>₹10,000 (High Roller)</option>
              </>
            ) : isMega ? (
              <>
                <option value={5000}>₹5,000 (Tight Mega)</option>
                <option value={10000}>₹10,000 (Mega Default)</option>
                <option value={25000}>₹25,000 (Crorepati)</option>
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
            <option value={45}>45s (Brisk)</option>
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

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Auction Timer</span>
          <select
            disabled={!isHost}
            value={settings.auctionTimerSeconds}
            onChange={(e) => onUpdate({ auctionTimerSeconds: Number(e.target.value) })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            <option value={5}>5s (Blitz)</option>
            <option value={10}>10s (Default)</option>
            <option value={15}>15s</option>
            <option value={20}>20s</option>
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-slate-400">Luxury Tax</span>
          <select
            disabled={!isHost}
            value={settings.luxuryTaxAmount}
            onChange={(e) => onUpdate({ luxuryTaxAmount: Number(e.target.value) as 75 | 100 })}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            <option value={75}>{isMega ? '₹75' : '$75'} (1x Base)</option>
            <option value={100}>{isMega ? '₹100' : '$100'} (Official)</option>
          </select>
        </label>

        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-slate-400">Income Tax Rule</span>
          <select
            disabled={!isHost}
            value={settings.incomeTaxMode}
            onChange={(e) =>
              onUpdate({ incomeTaxMode: e.target.value as RoomSettings['incomeTaxMode'] })
            }
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-2 text-slate-100 disabled:opacity-60"
          >
            <option value="flat_200">Flat Tax ({isMega ? '₹200' : '$200'})</option>
            <option value="choice_10_percent">Player Choice ({isMega ? '₹200' : '$200'} or 10% Net Worth)</option>
          </select>
        </label>
      </div>

      <div className="space-y-2 pt-1 text-xs">
        {(
          [
            ['auctionsEnabled', 'Auctions on Declined Property', 'Official rule: declined deeds go to auction'],
            [
              'freeParkingPot',
              isMega && !isUltimate ? 'Mega Vault / Free Parking Pot' : 'Free Parking Pot',
              'Taxes & fines collect in center jackpot',
            ],
            [
              'doubleGoOnExactLanding',
              isMega && !isUltimate
                ? 'Double GO (₹1,000) on Exact Landing'
                : isUltimate
                  ? 'Double GO (₹400) on Exact Landing'
                  : 'Double GO ($400) on Exact Landing',
              'Landing directly on GO pays 2x salary',
            ],
            [
              'doubleRentOnFullSet',
              'Double Rent on Full Monopoly',
              'Unimproved full sets charge 2x base rent',
            ],
            ['collectRentInJail', 'Collect Rent While in Jail', 'Owners still collect rent in Jail'],
            ['evenBuildRule', 'Even Building & Selling Rule', 'Must build and sell evenly across set'],
            ['unlimitedBuildings', 'Unlimited Bank Buildings', 'Ignore bank house & hotel stock limits'],
            ['randomizeTurnOrder', 'Randomize Turn Order', 'Shuffle player seat order when game starts'],
            ['botTakeoverOnDisconnect', 'Bot Takeover on Disconnect', 'Bot plays turns if player drops >45s'],
            ['spectatorsAllowed', 'Allow Spectators', 'Let observers join via room link'],
            ['chatEnabled', 'Enable Table Chat', 'Allow players to chat during the match'],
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
