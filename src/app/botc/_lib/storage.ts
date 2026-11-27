/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Everything this app stores lives in the browser's localStorage — no database.
 *
 * Local testing tip: add ?p=<anything> to the URL (e.g. /botc/?p=2) to make a
 * browser tab act as a separate device. Each profile gets its own device id,
 * notes and saved games, so several tabs can play one game on one computer.
 */

import type { GameState, LogEntry } from './types'
import type { RoleId } from './roles'

function profile(): string {
  if (typeof window === 'undefined') return ''
  const p = new URLSearchParams(window.location.search).get('p')
  return p ? `-${p.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 20)}` : ''
}

const key = (k: string) => `botc-${k}${profile()}`

function read<T>(k: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key(k))
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}
function write(k: string, v: unknown) {
  try {
    if (v === null) localStorage.removeItem(key(k))
    else localStorage.setItem(key(k), JSON.stringify(v))
  } catch {
    /* storage full or blocked — non-fatal */
  }
}

export function getDeviceId(): string {
  let id = read<string | null>('device', null)
  if (!id) {
    id = `d-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`
    write('device', id)
  }
  return id
}

export const getName = () => read<string>('name', '')
export const setName = (n: string) => write('name', n)

export const getLastJoin = () => read<string | null>('last-join', null)
export const setLastJoin = (code: string | null) => write('last-join', code)

/* host state (so the host can refresh without losing the game) */
export const loadHostState = () => read<GameState | null>('host-state', null)
export const saveHostState = (s: GameState | null) => write('host-state', s)

/* private notes, keyed by game code then player device id */
export function getNotes(code: string): Record<string, string> {
  return read<Record<string, string>>(`notes-${code}`, {})
}
export function setNote(code: string, playerId: string, text: string) {
  const all = getNotes(code)
  if (text.trim()) all[playerId] = text
  else delete all[playerId]
  write(`notes-${code}`, all)
}

/* finished games, for the step-by-step replay */
export interface SavedGame {
  code: string
  savedAt: number
  winner: 'good' | 'evil' | null
  reason: string
  players: { name: string; id: string; role: RoleId | null; shownRole: RoleId | null; x: number; y: number }[]
  log: LogEntry[]
}
export const getSavedGames = () => read<SavedGame[]>('games', [])
export function saveGame(g: SavedGame) {
  const all = getSavedGames().filter((x) => !(x.code === g.code && Math.abs(x.savedAt - g.savedAt) < 6 * 3600e3))
  all.unshift(g)
  write('games', all.slice(0, 20))
}
export function deleteSavedGame(i: number) {
  const all = getSavedGames()
  all.splice(i, 1)
  write('games', all)
}
