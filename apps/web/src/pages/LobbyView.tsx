import { Bot, CheckCircle2, Crown, Lock, LogOut, Play, RefreshCw, Shuffle, Trash2, Unlock, UserCheck } from 'lucide-react';
import type { PublicRoomView, RoomSettings, TokenId } from '@monopoly/shared';
import { ShareLinkBar } from '../components/ShareLinkBar';
import { SettingsPanel } from '../components/SettingsPanel';
import { BotControls } from '../components/BotControls';
import { TokenPicker } from '../components/TokenPicker';
import { TokenIconBadge } from '../components/TokenIconBadge';
import { ThemePicker } from '../components/ThemePicker';
import { ColorModeToggle } from '../components/ColorModeToggle';
import { TOKEN_META } from '../utils/tokens';

interface LobbyViewProps {
  room: PublicRoomView;
  youPlayerId: string | null;
  onCopyToast: (msg: string) => void;
  onSelectToken: (token: TokenId) => void;
  onSelectColor: (colorHex: string) => void;
  onToggleReady: (ready: boolean) => void;
  onUpdateSettings: (patch: Partial<RoomSettings>) => void;
  onAddBot: (difficulty: 'EASY' | 'BALANCED') => void;
  onRemovePlayer: (targetPlayerId: string) => void;
  onAssignTeam: (playerId: string, teamId: string | null) => void;
  onToggleLock: (locked: boolean) => void;
  onRandomizeSeats: () => void;
  onRegenerateCode: () => void;
  onLeaveRoom: () => void;
  onStartGame: () => void;
}

export function LobbyView({
  room,
  youPlayerId,
  onCopyToast,
  onSelectToken,
  onSelectColor,
  onToggleReady,
  onUpdateSettings,
  onAddBot,
  onRemovePlayer,
  onAssignTeam,
  onToggleLock,
  onRandomizeSeats,
  onRegenerateCode,
  onLeaveRoom,
  onStartGame,
}: LobbyViewProps) {
  const you = room.players.find((p) => p.id === youPlayerId) ?? null;
  const isHost = you?.isHost ?? false;
  const takenTokens = room.players.map((p) => p.token);
  const canStart = isHost && room.players.length >= 2;
  const emptySlots = Math.max(0, room.settings.maxPlayers - room.players.length);

  return (
    <div
      className="min-h-dvh text-slate-100 flex flex-col transition-colors duration-300"
      style={{ backgroundColor: 'var(--ui-bg)' }}
    >
      <header className="border-b border-slate-800 bg-slate-950/60 px-4 py-3">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onLeaveRoom}
              className="btn-tactile inline-flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
            >
              <LogOut className="h-3.5 w-3.5" />
              Leave
            </button>
            <h1 className="text-base font-bold text-white">Game Lobby</h1>
            {room.settings.mode === 'MEGA' && (
              <span className="rounded-full bg-amber-500/20 border border-amber-400/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                {room.settings.megaVariant === 'ULTIMATE_120'
                  ? 'Ultimate Mega · 120 Spaces · 3 Tracks'
                  : 'Mega · 81 Spaces · 3 Dice'}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400">
              {room.players.length} / {room.settings.maxPlayers} Seats Filled
            </span>
            <ColorModeToggle />
            <ThemePicker />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 p-4 space-y-5">
        {/* Compact 3-Step Room Flow Bar */}
        <ol
          aria-label="Room setup steps"
          className="grid grid-cols-3 gap-2 rounded-xl border border-slate-800/80 bg-slate-900/60 p-2 text-[11px]"
        >
          <li
            className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${
              you ? 'bg-emerald-500/10 text-emerald-300' : 'text-slate-400'
            }`}
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 font-bold text-emerald-300">
              1
            </span>
            <span className="truncate font-semibold">
              <span className="hidden sm:inline">Token &amp; </span>Seats ({room.players.length}/{room.settings.maxPlayers})
            </span>
          </li>
          <li className="flex items-center gap-2 rounded-lg bg-slate-800/50 px-2.5 py-1.5 text-slate-200">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-700 font-bold text-slate-200">
              2
            </span>
            <span className="truncate font-semibold">
              {room.settings.mode === 'MEGA' ? 'Mega Rules' : 'Classic Rules'}
            </span>
          </li>
          <li
            className={`flex items-center gap-2 rounded-lg px-2.5 py-1.5 ${
              room.players.length >= 2
                ? 'bg-amber-500/15 text-amber-300'
                : 'text-slate-500'
            }`}
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-slate-800 font-bold">
              3
            </span>
            <span className="truncate font-semibold">
              {room.players.length >= 2 ? 'Ready to Start' : 'Need 2+ Players'}
            </span>
          </li>
        </ol>

        <ShareLinkBar code={room.code} onCopied={onCopyToast} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Seat Roster */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Players ({room.players.length}/{room.settings.maxPlayers})
                </h2>
                {isHost && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleLock(!room.locked)}
                      className={`btn-tactile inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors duration-150 ${
                        room.locked
                          ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                          : 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {room.locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                      {room.locked ? 'Locked' : 'Lock'}
                    </button>
                    <button
                      type="button"
                      onClick={onRandomizeSeats}
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      <Shuffle className="h-3 w-3" />
                      Shuffle Seats
                    </button>
                    <button
                      type="button"
                      onClick={onRegenerateCode}
                      className="btn-tactile inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700"
                    >
                      <RefreshCw className="h-3 w-3" />
                      New Code
                    </button>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                {room.players.map((player) => {
                  const meta = TOKEN_META[player.token];
                  const isYou = player.id === youPlayerId;
                  return (
                    <div
                      key={player.id}
                      className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 ${
                        isYou
                          ? 'border-emerald-500/40 bg-emerald-500/10'
                          : 'border-slate-800 bg-slate-950/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <TokenIconBadge
                          token={player.token}
                          colorHex={player.colorHex}
                          size="md"
                          title={`${player.name} (${meta.label})`}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="truncate text-sm font-semibold text-white">
                              {player.name}
                            </span>
                            {isYou && (
                              <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                YOU
                              </span>
                            )}
                            {player.isHost && (
                              <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                <Crown className="h-3 w-3" />
                                Host
                              </span>
                            )}
                            {player.isBot && (
                              <span className="inline-flex items-center gap-1 rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                <Bot className="h-3 w-3" />
                                Bot ({player.botDifficulty === 'EASY' ? 'Easy' : 'Balanced'})
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {meta.label} · Seat #{player.seatIndex + 1}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {room.settings.mode === 'MEGA' && (
                          <select
                            disabled={!isHost && !isYou}
                            value={(player as { teamId?: string | null }).teamId ?? ''}
                            onChange={(e) =>
                              onAssignTeam(player.id, e.target.value ? e.target.value : null)
                            }
                            title="Assign Team"
                            className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-200 disabled:opacity-60"
                          >
                            <option value="">Solo</option>
                            <option value="T1">Team 1</option>
                            <option value="T2">Team 2</option>
                            <option value="T3">Team 3</option>
                            <option value="T4">Team 4</option>
                          </select>
                        )}
                        {player.ready || player.isHost || player.isBot ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-400">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Ready
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-800 px-2.5 py-1 text-[11px] text-slate-400">
                            Waiting
                          </span>
                        )}

                        {isHost && !player.isHost && (
                          <button
                            type="button"
                            onClick={() => onRemovePlayer(player.id)}
                            title="Remove from room"
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}

                {Array.from({ length: emptySlots }).map((_, idx) => (
                  <div
                    key={`empty-${idx}`}
                    className="flex items-center justify-center rounded-xl border border-dashed border-slate-800/80 py-3 text-xs text-slate-500"
                  >
                    Open Seat — Share invite link to fill
                  </div>
                ))}
              </div>

              {isHost && room.players.length < room.settings.maxPlayers && (
                <BotControls disabled={false} onAddBot={onAddBot} />
              )}
            </div>

            {you && (
              <div className="rounded-2xl border border-slate-700/80 bg-slate-900/80 p-5 space-y-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Choose Your 3D Piece &amp; Colour
                </h3>
                <TokenPicker
                  selected={you.token}
                  takenTokens={takenTokens}
                  onSelect={onSelectToken}
                  selectedColor={you.colorHex}
                  takenColors={room.players
                    .filter((p) => p.id !== you.id)
                    .map((p) => p.colorHex)}
                  onSelectColor={onSelectColor}
                />
              </div>
            )}
          </div>

          {/* Right Column: Settings */}
          <div className="lg:col-span-5">
            <SettingsPanel
              settings={room.settings}
              isHost={isHost}
              onUpdate={onUpdateSettings}
            />
          </div>
        </div>
      </main>

      {/* Bottom Action Bar */}
      <footer className="sticky bottom-0 border-t border-slate-800 bg-slate-950/90 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <p className="text-xs text-slate-400">
            {isHost
              ? room.players.length < 2
                ? 'Need at least 2 players (or add a Bot) to start.'
                : 'Ready to deal! Click Start Game when everyone is in.'
              : 'Waiting for host to start the game...'}
          </p>

          {isHost ? (
            <button
              type="button"
              data-testid="start-game-btn"
              disabled={!canStart}
              onClick={onStartGame}
              className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 shadow-lg shadow-emerald-500/20 transition-colors duration-150 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Play className="h-4 w-4 fill-current" />
              Start Game
            </button>
          ) : you ? (
            <button
              type="button"
              onClick={() => onToggleReady(!you.ready)}
              className={`btn-tactile inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold transition-colors duration-150 ${
                you.ready
                  ? 'border border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                  : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
              }`}
            >
              <UserCheck className="h-4 w-4" />
              {you.ready ? 'Ready ✓' : 'Mark Ready'}
            </button>
          ) : null}
        </div>
      </footer>
    </div>
  );
}
