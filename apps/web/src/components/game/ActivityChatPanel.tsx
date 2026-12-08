import { useState, type FormEvent } from 'react';
import { Building2, Handshake, MessageSquare, ScrollText, Send } from 'lucide-react';
import { getSpace, type Player, type PublicGameView } from '@monopoly/shared';
import type { ChatMessage } from '../../store/roomStore';
import { COLOR_GROUP_STYLE } from '../../utils/tokens';

interface ActivityChatPanelProps {
  game: PublicGameView;
  players: Player[];
  youPlayerId: string | null;
  chatMessages: ChatMessage[];
  onSendChat: (text: string) => Promise<boolean>;
  onOpenProperties: () => void;
  onOpenTrade: () => void;
}

export function ActivityChatPanel({
  game,
  youPlayerId,
  chatMessages,
  onSendChat,
  onOpenProperties,
  onOpenTrade,
}: ActivityChatPanelProps) {
  const [tab, setTab] = useState<'log' | 'chat' | 'props'>('props');
  const [text, setText] = useState('');

  const myProps = youPlayerId
    ? Object.values(game.properties).filter((p) => p.ownerId === youPlayerId)
    : [];

  const pendingIncoming = youPlayerId
    ? game.activeTrades.filter((t) => t.status === 'PENDING' && t.toPlayerId === youPlayerId).length
    : 0;

  const handleChatSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    const ok = await onSendChat(text);
    if (ok) setText('');
  };

  return (
    <div className="flex h-full flex-col rounded-2xl border border-slate-800 bg-slate-900/80 overflow-hidden">
      {/* Quick Action Buttons */}
      {youPlayerId && (
        <div className="grid grid-cols-2 gap-2 border-b border-slate-800 p-3">
          <button
            type="button"
            data-testid="trade-open-btn"
            onClick={onOpenTrade}
            className="relative inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3 py-2 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25"
          >
            <Handshake className="h-4 w-4" />
            Propose Trade
            {pendingIncoming > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[10px] font-black text-slate-950">
                {pendingIncoming}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenProperties}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
          >
            <Building2 className="h-4 w-4" />
            Manage ({myProps.length})
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/50 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('log')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'log' ? 'border-b-2 border-emerald-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <ScrollText className="h-3.5 w-3.5" />
          Activity
        </button>
        <button
          type="button"
          onClick={() => setTab('chat')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'chat' ? 'border-b-2 border-emerald-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <MessageSquare className="h-3.5 w-3.5" />
          Chat ({chatMessages.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('props')}
          className={`flex items-center justify-center gap-1 py-2.5 transition ${
            tab === 'props' ? 'border-b-2 border-emerald-400 text-white' : 'text-slate-400 hover:text-slate-200'
          }`}
        >
          <Building2 className="h-3.5 w-3.5" />
          Deeds
        </button>
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto thin-scrollbar p-3 space-y-2 text-xs">
        {tab === 'log' && (
          <>
            {[...game.log].reverse().map((entry) => (
              <div
                key={entry.id}
                className="rounded-xl border border-slate-800/80 bg-slate-950/50 px-3 py-2 text-[11px] text-slate-300"
              >
                <span className="mr-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-400">
                  {entry.type}
                </span>
                {entry.message}
              </div>
            ))}
          </>
        )}

        {tab === 'chat' && (
          <>
            {chatMessages.length === 0 && (
              <p className="text-center text-[11px] text-slate-500 py-6">
                No chat messages yet. Say hi!
              </p>
            )}
            {chatMessages.map((msg) => (
              <div key={msg.id} className="rounded-xl bg-slate-950/60 px-3 py-2 text-[11px]">
                <span className="font-bold text-emerald-400">{msg.senderName}: </span>
                <span className="text-slate-200 break-words">{msg.text}</span>
              </div>
            ))}
          </>
        )}

        {tab === 'props' && (
          <>
            {myProps.length === 0 && (
              <p className="text-center text-[11px] text-slate-500 py-6">
                You own 0 properties.
              </p>
            )}
            {myProps.map((prop) => {
              const sp = getSpace(prop.spaceIndex);
              return (
                <div
                  key={prop.spaceIndex}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/60 px-3 py-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {sp.type === 'PROPERTY' && (
                      <span
                        className="h-3 w-2 rounded-xs shrink-0"
                        style={{ backgroundColor: COLOR_GROUP_STYLE[sp.colorGroup].hex }}
                      />
                    )}
                    <span className="truncate font-medium text-slate-200">{sp.name}</span>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0">
                    {prop.mortgaged ? 'Mortgaged' : prop.houses === 5 ? 'Hotel' : `${prop.houses}H`}
                  </span>
                </div>
              );
            })}
          </>
        )}
      </div>

      {/* Chat Input */}
      {tab === 'chat' && (
        <form onSubmit={(e) => void handleChatSubmit(e)} className="flex gap-2 border-t border-slate-800 p-2.5">
          <input
            type="text"
            maxLength={240}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message room..."
            className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-xl bg-emerald-500 p-2 text-slate-950 hover:bg-emerald-400"
          >
            <Send className="h-3.5 w-3.5" />
          </button>
        </form>
      )}
    </div>
  );
}
