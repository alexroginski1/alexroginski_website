/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Step-by-step replay of a finished game, from the log saved on this device.
 * Arrows show who targeted whom; the table view lists every logged action.
 */
'use client'

import { useState } from 'react'
import { ROLES } from '../_lib/roles'
import type { SavedGame } from '../_lib/storage'
import { Board, type Arrow, type BoardPlayer } from './Board'
import { Btn } from './ui'

export function Replay({ game, onClose }: { game: SavedGame; onClose: () => void }) {
  const log = game.log
  const [i, setI] = useState(0)
  const [table, setTable] = useState(false)
  const e = log[i]

  const players: BoardPlayer[] = game.players.map((p, s) => ({
    seat: s,
    name: p.name,
    x: p.x,
    y: p.y,
    alive: e?.alive?.[s] ?? true,
  }))
  const arrows: Arrow[] =
    e && e.seat != null ? e.targets.filter((t) => t !== e.seat || e.targets.length === 1).map((t) => ({ from: e.seat!, to: t })) : []
  const highlight = e ? [...(e.seat != null ? [e.seat] : []), ...(e.seat == null ? e.targets : [])] : []
  const roles = e?.roles ?? game.players.map((p) => p.role)
  const shown = game.players.map((p) => p.shownRole)
  const t0 = log[0]?.ts ?? 0
  const fmt = (ts: number) => {
    const s = Math.round((ts - t0) / 1000)
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }

  return (
    <div className="fixed inset-0 z-[85] bg-stone-900 text-white flex flex-col">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/10" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}>
        <div className="text-sm">
          <span className="font-bold">Replay · Game {game.code}</span>
          <span className="text-stone-400"> · {new Date(game.savedAt).toLocaleDateString()} · {game.winner ? `${game.winner === 'good' ? 'Good' : 'Evil'} won` : 'Ended'}</span>
        </div>
        <div className="flex gap-2">
          <Btn kind="ghost" onClick={() => setTable((t) => !t)}>{table ? 'Board' : 'Table'}</Btn>
          <Btn kind="ghost" onClick={onClose}>✕</Btn>
        </div>
      </div>

      {table ? (
        <div className="flex-1 overflow-auto p-2">
          <table className="w-full text-xs border-collapse min-w-[720px]">
            <thead className="sticky top-0 bg-stone-900">
              <tr className="text-left text-stone-400 uppercase">
                <th className="p-1">#</th><th className="p-1">Time</th><th className="p-1">When</th><th className="p-1">Device ID</th>
                <th className="p-1">Player</th><th className="p-1">Character</th><th className="p-1">Action</th><th className="p-1">Details</th>
              </tr>
            </thead>
            <tbody>
              {log.map((x) => (
                <tr
                  key={x.i}
                  className={`border-t border-white/10 cursor-pointer hover:bg-white/5 ${x.i === i ? 'bg-amber-500/20' : ''}`}
                  onClick={() => {
                    setI(x.i)
                    setTable(false)
                  }}
                >
                  <td className="p-1">{x.i + 1}</td>
                  <td className="p-1 whitespace-nowrap">{fmt(x.ts)}</td>
                  <td className="p-1 whitespace-nowrap">{x.when}</td>
                  <td className="p-1 font-mono text-[10px] text-stone-400">{x.deviceId ?? '—'}</td>
                  <td className="p-1">{x.name}</td>
                  <td className="p-1">{x.role ? ROLES[x.role].name : '—'}</td>
                  <td className="p-1 font-bold">{x.action}</td>
                  <td className="p-1 text-stone-300">{x.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="flex-1 min-h-0 flex items-center justify-center p-2">
            <Board players={players} arrows={arrows} roles={roles} shownRoles={shown} highlight={highlight} maxHeight="calc(100dvh - 250px)" />
          </div>
          {e && (
            <div className="px-4 py-2 text-center border-t border-white/10 min-h-[84px]">
              <div className="text-xs text-amber-300 uppercase tracking-wider">{e.when} · {fmt(e.ts)}</div>
              <div className="text-lg font-bold">
                {e.name}
                {e.role ? <span className="text-stone-400 font-normal"> ({ROLES[e.role].name})</span> : null}: {e.action}
              </div>
              {e.detail && <div className="text-stone-300 text-sm">{e.detail}</div>}
            </div>
          )}
        </>
      )}

      <div className="flex items-center justify-between gap-3 px-4 py-3 border-t border-white/10" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}>
        <Btn big kind="ghost" disabled={i <= 0} onClick={() => setI((x) => Math.max(0, x - 1))} className="w-20">←</Btn>
        <input type="range" min={0} max={Math.max(0, log.length - 1)} value={i} onChange={(ev) => setI(Number(ev.target.value))} className="flex-1" aria-label="Step" />
        <div className="text-sm w-16 text-center">{i + 1}/{log.length}</div>
        <Btn big kind="ghost" disabled={i >= log.length - 1} onClick={() => setI((x) => Math.min(log.length - 1, x + 1))} className="w-20">→</Btn>
      </div>
    </div>
  )
}
