/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * The circle of player tokens ("town square"). Token / shroud / vote art from
 * bra1n/townsquare: https://github.com/bra1n/townsquare/tree/develop/src/assets
 */
'use client'

import { useRef, useState } from 'react'
import { ROLES, iconSrc, type RoleId } from '../_lib/roles'
import type { Seat } from '../_lib/types'

export interface BoardPlayer {
  seat: Seat
  name: string
  x: number
  y: number
  alive: boolean
  voteToken?: boolean
  connected?: boolean
  hasNominated?: boolean
  wasNominated?: boolean
  votesOnMe?: number | null
  onBlock?: boolean
}

export interface Arrow {
  from: Seat
  to: Seat
  color?: string
}

export function Board({
  players,
  me = null,
  mode = 'view',
  selected = [],
  disabledReason,
  onTap,
  onDrag,
  arrows = [],
  clockHand = null,
  roles,
  shownRoles,
  highlight = [],
  maxHeight = 'calc(100dvh - 220px)',
}: {
  players: BoardPlayer[]
  me?: Seat | null
  mode?: 'view' | 'select' | 'move'
  selected?: Seat[]
  disabledReason?: (seat: Seat) => string | null
  onTap?: (seat: Seat) => void
  onDrag?: (seat: Seat, x: number, y: number, done: boolean) => void
  arrows?: Arrow[]
  clockHand?: Seat | null
  roles?: (RoleId | null)[]
  shownRoles?: (RoleId | null)[]
  highlight?: Seat[]
  maxHeight?: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragPos, setDragPos] = useState<Record<number, { x: number; y: number }>>({})
  const n = players.length
  const tokenPct = n <= 6 ? 17 : n <= 9 ? 15 : n <= 12 ? 13 : 11.5

  const pos = (s: Seat) => dragPos[s] ?? players[s] ?? { x: 0.5, y: 0.5 }

  const relXY = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }
  }

  const arrowLine = (a: Arrow, i: number) => {
    const p1 = pos(a.from)
    const p2 = pos(a.to)
    const color = a.color ?? '#facc15'
    if (a.from === a.to) {
      return (
        <circle key={i} cx={p1.x * 100} cy={p1.y * 100 - tokenPct * 0.62} r={tokenPct * 0.22} fill="none" stroke={color} strokeWidth={0.9} markerEnd={`url(#ah-${i})`} />
      )
    }
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    const len = Math.hypot(dx, dy) || 1
    const r = tokenPct / 200 + 0.012
    const x1 = (p1.x + (dx / len) * r) * 100
    const y1 = (p1.y + (dy / len) * r) * 100
    const x2 = (p2.x - (dx / len) * (r + 0.01)) * 100
    const y2 = (p2.y - (dy / len) * (r + 0.01)) * 100
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke={color} strokeWidth={1.1} strokeLinecap="round" markerEnd={`url(#ah-${i})`} />
  }

  return (
    <div
      ref={ref}
      className="relative mx-auto select-none touch-none"
      style={{ aspectRatio: '1 / 1', width: `min(100%, ${maxHeight})` }}
    >
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-10">
        <defs>
          {arrows.map((a, i) => (
            <marker key={i} id={`ah-${i}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" fill={a.color ?? '#facc15'} />
            </marker>
          ))}
        </defs>
        {clockHand != null && players[clockHand] && (
          <g>
            <line x1={50} y1={50} x2={pos(clockHand).x * 100} y2={pos(clockHand).y * 100} stroke="#fde68a" strokeWidth={1.6} strokeLinecap="round" />
            <circle cx={50} cy={50} r={2.2} fill="#fde68a" />
          </g>
        )}
        {arrows.map(arrowLine)}
      </svg>

      {players.map((p) => {
        const { x, y } = pos(p.seat)
        const reason = mode === 'select' ? disabledReason?.(p.seat) ?? null : null
        const isSel = selected.includes(p.seat)
        const role = roles?.[p.seat] ?? null
        const shown = shownRoles?.[p.seat] ?? null
        return (
          <div
            key={p.seat}
            className="absolute flex flex-col items-center"
            style={{
              left: `${x * 100}%`,
              top: `${y * 100}%`,
              width: `${tokenPct}%`,
              transform: 'translate(-50%, -50%)',
              zIndex: isSel ? 5 : 2,
              cursor: mode === 'move' ? 'grab' : reason ? 'not-allowed' : 'pointer',
              opacity: reason ? 0.35 : 1,
            }}
            onPointerDown={(e) => {
              if (mode !== 'move') return
              ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
              setDragPos((d) => ({ ...d, [p.seat]: relXY(e) }))
            }}
            onPointerMove={(e) => {
              if (mode !== 'move' || !dragPos[p.seat]) return
              const xy = relXY(e)
              setDragPos((d) => ({ ...d, [p.seat]: xy }))
              onDrag?.(p.seat, xy.x, xy.y, false)
            }}
            onPointerUp={(e) => {
              if (mode === 'move') {
                if (dragPos[p.seat]) {
                  const xy = relXY(e)
                  onDrag?.(p.seat, xy.x, xy.y, true)
                  setDragPos((d) => {
                    const c = { ...d }
                    delete c[p.seat]
                    return c
                  })
                }
                return
              }
              onTap?.(p.seat)
            }}
          >
            <div
              className="relative w-full rounded-full"
              style={{
                aspectRatio: '1 / 1',
                boxShadow: isSel
                  ? '0 0 0 4px #22c55e, 0 0 18px #22c55e'
                  : p.onBlock
                    ? '0 0 0 3px #dc2626, 0 0 14px #dc2626'
                    : highlight.includes(p.seat)
                      ? '0 0 0 3px #facc15, 0 0 14px #facc15'
                      : p.seat === me
                        ? '0 0 0 3px #fbbf24'
                        : '0 2px 6px rgba(0,0,0,0.5)',
              }}
            >
              {/* the token itself greys out when dead; badges below stay in colour */}
              <div
                className="absolute inset-0 rounded-full"
                style={{
                  backgroundImage: 'url(/botc/token.png)',
                  backgroundSize: 'cover',
                  filter: p.alive ? undefined : 'grayscale(1) brightness(0.6)',
                }}
              >
                {role && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={iconSrc(role)} alt={ROLES[role].name} className="absolute inset-0 w-full h-full" draggable={false} />
                )}
                {!role && (
                  <div className="absolute inset-0 flex items-center justify-center font-bold text-stone-700" style={{ fontSize: 'clamp(12px, 3.2vmin, 26px)' }}>
                    {p.name.slice(0, 2).toUpperCase()}
                  </div>
                )}
              </div>
              {!p.alive && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/botc/shroud.png" alt="dead" className="absolute left-1/2 -translate-x-1/2 -top-[6%] w-[40%] opacity-90" draggable={false} />
              )}
              {!p.alive && (
                <div
                  title={p.voteToken ? 'Has their ghost vote' : 'Ghost vote used'}
                  className="absolute -bottom-[4%] -right-[6%] w-[38%] rounded-full"
                  style={{ aspectRatio: '1 / 1' }}
                >
                  {p.voteToken ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src="/botc/vote.png" alt="vote token" className="w-full h-full drop-shadow" draggable={false} />
                  ) : (
                    <div className="w-full h-full rounded-full border-2 border-dashed border-stone-400/80" />
                  )}
                </div>
              )}
              {p.votesOnMe != null && (
                <div className="absolute -top-[10%] -left-[10%] bg-stone-950 text-white rounded-full px-1.5 py-0.5 text-[10px] sm:text-xs font-bold shadow" title="Votes received">
                  💀{p.votesOnMe}
                </div>
              )}
              {p.hasNominated && (
                <div className="absolute -top-[10%] -right-[10%] bg-sky-700 text-white rounded-full px-1 text-[10px] sm:text-xs shadow" title="Has nominated today">
                  ☝
                </div>
              )}
              {p.wasNominated && p.votesOnMe == null && (
                <div className="absolute -top-[10%] -left-[10%] bg-stone-950 text-white rounded-full px-1 text-[10px] sm:text-xs shadow" title="Nominated today">
                  🎯
                </div>
              )}
              {p.connected === false && (
                <div className="absolute bottom-0 left-0 bg-stone-800 text-white rounded px-1 text-[9px]">offline</div>
              )}
            </div>
            <div
              className={`mt-0.5 max-w-[140%] truncate text-center font-bold leading-tight px-1 rounded ${p.alive ? 'text-white' : 'text-stone-400 line-through'}`}
              style={{ fontSize: 'clamp(10px, 2.4vmin, 16px)', textShadow: '0 1px 3px #000' }}
            >
              {p.name}
            </div>
            {role && (
              <div className="text-center leading-tight text-amber-200" style={{ fontSize: 'clamp(9px, 1.9vmin, 13px)', textShadow: '0 1px 2px #000' }}>
                {ROLES[role].name}
                {shown ? ` (thinks ${ROLES[shown].name})` : ''}
              </div>
            )}
            {reason && <div className="text-[9px] text-center text-stone-200 leading-tight">{reason}</div>}
          </div>
        )
      })}
    </div>
  )
}
