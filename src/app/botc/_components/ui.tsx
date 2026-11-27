/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Small shared UI pieces. Token art from bra1n/townsquare:
 * https://github.com/bra1n/townsquare/tree/develop/src/assets
 */
'use client'

import { createContext, useContext, useEffect, useState } from 'react'
import { CCC_BADGE_SRC, NOTICE_TEXT, PROJECT_GITHUB_URL, TOWNSQUARE_URL } from '../_lib/notice'
import { ROLES, TEAM_COLOR, iconSrc, type RoleId } from '../_lib/roles'

/** Server-clock offset (host time − local time), so timers line up on every device. */
export const ClockContext = createContext(0)

export function useNow(fps = 10) {
  const offset = useContext(ClockContext)
  const [now, setNow] = useState(() => Date.now() + offset)
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now() + offset), 1000 / fps)
    return () => clearInterval(id)
  }, [offset, fps])
  return now
}

/** Horizontal bar that shrinks from right to left as time runs out. */
export function TimerBar({ start, until, color = 'rgba(0,0,0,0.55)', label, fixed = true }: {
  start: number
  until: number
  color?: string
  label?: string
  fixed?: boolean
}) {
  const now = useNow(20)
  const total = Math.max(1, until - start)
  const frac = Math.max(0, Math.min(1, (until - now) / total))
  return (
    <div
      className={fixed ? 'fixed left-0 right-0 z-[70]' : 'w-full'}
      style={fixed ? { bottom: 'env(safe-area-inset-bottom, 0px)' } : undefined}
    >
      {label && <div className="text-center text-xs mb-1 opacity-80">{label}</div>}
      <div className="h-3 w-full bg-black/15">
        <div className="h-full" style={{ width: `${frac * 100}%`, background: color, transition: 'width 0.1s linear' }} />
      </div>
    </div>
  )
}

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export function RoleToken({ role, size = 96, showName = true }: { role: RoleId; size?: number; showName?: boolean }) {
  const r = ROLES[role]
  return (
    <div className="flex flex-col items-center">
      <div
        className="relative rounded-full shadow-lg"
        style={{ width: size, height: size, backgroundImage: 'url(/botc/token.png)', backgroundSize: 'cover' }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={iconSrc(role)} alt={r.name} className="absolute inset-0 w-full h-full" draggable={false} />
      </div>
      {showName && (
        <div className="mt-1 font-bold text-center" style={{ color: TEAM_COLOR[r.team], fontSize: Math.max(12, size / 6) }}>
          {r.name}
        </div>
      )}
    </div>
  )
}

export function Notice({ dark = false }: { dark?: boolean }) {
  return (
    <div className={`flex flex-col items-center gap-2 text-[11px] leading-snug text-center px-4 ${dark ? 'text-stone-400' : 'text-stone-500'}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={CCC_BADGE_SRC} alt="Community Created Content" className="h-10 w-auto" />
      <p className="max-w-md">
        {NOTICE_TEXT.split('GitHub')[0]}
        <a href={PROJECT_GITHUB_URL} target="_blank" rel="noopener noreferrer" className="underline">GitHub</a>
        {NOTICE_TEXT.split('GitHub')[1]}
      </p>
      <p>
        <a href={TOWNSQUARE_URL} target="_blank" rel="noopener noreferrer" className="underline">Character icons via bra1n/townsquare</a>
      </p>
    </div>
  )
}

export function Modal({ children, onClose, wide = false }: { children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-[80] bg-black/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className={`bg-stone-50 text-stone-900 rounded-2xl shadow-2xl w-full ${wide ? 'max-w-2xl' : 'max-w-sm'} max-h-[90vh] overflow-auto p-5`}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  )
}

export function Btn({ children, onClick, kind = 'primary', disabled, className = '', big = false }: {
  children: React.ReactNode
  onClick?: () => void
  kind?: 'primary' | 'secondary' | 'danger' | 'ghost'
  disabled?: boolean
  className?: string
  big?: boolean
}) {
  const styles = {
    primary: 'bg-red-800 text-white hover:bg-red-700',
    secondary: 'bg-stone-200 text-stone-900 hover:bg-stone-300',
    danger: 'bg-stone-900 text-white hover:bg-black',
    ghost: 'bg-white/10 text-white hover:bg-white/20 border border-white/20',
  }[kind]
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`${styles} ${big ? 'text-lg px-6 py-4' : 'px-4 py-2'} rounded-xl font-bold disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${className}`}
    >
      {children}
    </button>
  )
}
