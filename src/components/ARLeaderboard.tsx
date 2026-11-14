import React, { useState } from 'react';
import { Award, Trash2, Trophy } from 'lucide-react';

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  score: number;
  wave: number;
  walkedMeters: number;
  createdAt: number;
}

const LEADERBOARD_KEY = 'aether_ar_leaderboard_v1';
const PLAYER_NAME_KEY = 'aether_ar_player_name_v1';
const MAX_ENTRIES = 8;

export function loadSavedPlayerName(): string {
  if (typeof window === 'undefined') return 'Savunmacı';
  try {
    const saved = localStorage.getItem(PLAYER_NAME_KEY);
    return saved && saved.trim() ? saved.trim() : 'Savunmacı';
  } catch {
    return 'Savunmacı';
  }
}

export function savePlayerName(name: string): string {
  const cleaned = name.trim().slice(0, 18) || 'Savunmacı';
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(PLAYER_NAME_KEY, cleaned);
    } catch {
      // Ignore storage errors
    }
  }
  return cleaned;
}

export function loadLeaderboard(): LeaderboardEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is LeaderboardEntry =>
          item &&
          typeof item.id === 'string' &&
          typeof item.playerName === 'string' &&
          typeof item.score === 'number' &&
          typeof item.wave === 'number',
      )
      .sort((a, b) => b.score - a.score || b.wave - a.wave || b.createdAt - a.createdAt)
      .slice(0, MAX_ENTRIES);
  } catch {
    return [];
  }
}

export function recordLeaderboardRun(input: {
  playerName: string;
  score: number;
  wave: number;
  walkedMeters: number;
}): { entries: LeaderboardEntry[]; entryId: string } {
  const existing = loadLeaderboard();
  const entryId = `run_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const newEntry: LeaderboardEntry = {
    id: entryId,
    playerName: input.playerName.trim().slice(0, 18) || 'Savunmacı',
    score: Math.max(0, Math.round(input.score)),
    wave: Math.max(1, Math.round(input.wave)),
    walkedMeters: Math.max(0, Math.round(input.walkedMeters)),
    createdAt: Date.now(),
  };

  const next = [...existing, newEntry]
    .sort((a, b) => b.score - a.score || b.wave - a.wave || b.createdAt - a.createdAt)
    .slice(0, MAX_ENTRIES);

  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return { entries: next, entryId };
}

export function updateLeaderboardEntryName(
  entryId: string,
  playerName: string,
): LeaderboardEntry[] {
  const cleaned = savePlayerName(playerName);
  const existing = loadLeaderboard();
  const next = existing.map((item) =>
    item.id === entryId ? { ...item, playerName: cleaned } : item,
  );
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  }
  return next;
}

export function clearLeaderboardStorage(): LeaderboardEntry[] {
  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(LEADERBOARD_KEY);
    } catch {
      // Ignore storage errors
    }
  }
  return [];
}

interface ARLeaderboardProps {
  entries: LeaderboardEntry[];
  currentEntryId: string | null;
  playerName: string;
  onRenameCurrentEntry: (nextName: string) => void;
  onClearLeaderboard: () => void;
}

export const ARLeaderboard: React.FC<ARLeaderboardProps> = ({
  entries,
  currentEntryId,
  playerName,
  onRenameCurrentEntry,
  onClearLeaderboard,
}) => {
  const [draftName, setDraftName] = useState(playerName);

  const bestScore = entries.length > 0 ? entries[0].score : 0;
  const bestWave =
    entries.length > 0 ? Math.max(...entries.map((e) => e.wave)) : 1;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onRenameCurrentEntry(draftName);
  };

  return (
    <div className="space-y-3 pt-1">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-500" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-700">
            Liderlik Tablosu
          </h3>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-mono-tabular text-zinc-500">
          <span>
            Rekor <strong className="text-zinc-900">{bestScore.toLocaleString('tr-TR')}</strong>
          </span>
          <span>·</span>
          <span>
            Max Dalga <strong className="text-zinc-900">{bestWave}</strong>
          </span>
          {entries.length > 0 && (
            <button
              type="button"
              onClick={onClearLeaderboard}
              aria-label="Liderlik Tablosunu Temizle"
              title="Kayıtları Temizle"
              className="p-1 rounded-lg hover:bg-zinc-100 text-zinc-400 hover:text-zinc-700 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Player Callsign Input for Current Run */}
      {currentEntryId && (
        <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
          <input
            type="text"
            value={draftName}
            maxLength={18}
            onChange={(e) => setDraftName(e.target.value)}
            placeholder="Oyuncu adınız..."
            aria-label="Oyuncu Adı"
            className="flex-1 min-w-0 px-2.5 py-1.5 rounded-xl bg-zinc-50 border border-zinc-200 text-xs font-medium text-zinc-900 outline-none focus:border-zinc-900"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-xl bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-800 transition-colors whitespace-nowrap"
          >
            Kaydet
          </button>
        </form>
      )}

      {/* Ranked Leaderboard Rows */}
      <div className="max-h-44 overflow-y-auto rounded-xl border border-zinc-200 divide-y divide-zinc-100 bg-zinc-50/50">
        {entries.length === 0 ? (
          <div className="py-5 text-center text-xs text-zinc-500">
            Henüz kayıtlı skor bulunmuyor.
          </div>
        ) : (
          entries.map((entry, idx) => {
            const isCurrent = entry.id === currentEntryId;
            return (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                  isCurrent ? 'bg-sky-50/90 font-semibold' : 'bg-white'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-5 h-5 rounded-md flex items-center justify-center text-[11px] font-mono-tabular font-bold shrink-0 ${
                      idx === 0
                        ? 'bg-amber-100 text-amber-800 border border-amber-200'
                        : idx === 1
                          ? 'bg-zinc-200 text-zinc-800'
                          : idx === 2
                            ? 'bg-orange-100 text-orange-800'
                            : 'bg-zinc-100 text-zinc-500'
                    }`}
                  >
                    {idx === 0 ? <Award className="w-3 h-3" /> : idx + 1}
                  </span>
                  <span className="text-zinc-900 truncate">
                    {entry.playerName}
                    {isCurrent && (
                      <span className="ml-1.5 text-[10px] font-semibold text-sky-600">
                        (Bu Oyun)
                      </span>
                    )}
                  </span>
                </div>

                <div className="flex items-center gap-3 shrink-0 font-mono-tabular">
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-semibold text-zinc-700">
                    Dalga {entry.wave}
                  </span>
                  <span className="font-bold text-zinc-900 min-w-[3.2rem] text-right">
                    {entry.score.toLocaleString('tr-TR')}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
