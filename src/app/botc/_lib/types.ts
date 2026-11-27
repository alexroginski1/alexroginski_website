/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Shared types: full host-side game state, the per-player view sent to each
 * device, and the messages devices send to the host.
 */

import type { RoleId } from './roles'

export type Seat = number

export interface Settings {
  discussionMin: number
  nominationMin: number
  voteSecondsPerPlayer: number
  /** Characters the host turned off for this game. Empty = every character can be dealt. */
  disabledRoles: RoleId[]
}

export const DEFAULT_SETTINGS: Settings = { discussionMin: 5, nominationMin: 5, voteSecondsPerPlayer: 1.5, disabledRoles: [] }

export interface Player {
  id: string // device id
  name: string
  isBot?: boolean
  connected: boolean
  x: number // 0..1 board position
  y: number
  role?: RoleId // true character
  shownRole?: RoleId // what the Drunk thinks they are
  alive: boolean // truth (night deaths apply immediately)
  publicAlive: boolean // what everyone sees (night deaths appear at dawn)
  voteToken: boolean // dead players get one vote
  revealed: boolean // has seen their role (never shown again)
}

export type Phase = 'lobby' | 'roles' | 'night' | 'dawn' | 'day' | 'over'

export type StepKind =
  | 'minionInfo' | 'demonInfo' | 'poisoner' | 'washerwoman' | 'librarian' | 'investigator'
  | 'chef' | 'empath' | 'fortuneteller' | 'butler' | 'spy' | 'monk' | 'scarletwoman'
  | 'imp' | 'newImp' | 'ravenkeeper' | 'undertaker' | 'filler'

export type NightStage = 'intro' | 'wake' | 'act' | 'sleep' | 'gap' | 'outro'

/** Result payloads shown to the acting player. */
export type InfoResult =
  | { type: 'pair'; role: RoleId | null; seats: Seat[]; none?: boolean } // WW / Librarian / Investigator
  | { type: 'number'; value: number; fingers?: boolean } // Chef / Empath
  | { type: 'yesno'; value: boolean } // Fortune Teller
  | { type: 'role'; role: RoleId; seat?: Seat } // Undertaker / Ravenkeeper
  | { type: 'youAre'; role: RoleId } // Scarlet Woman / new Imp
  | { type: 'evilInfo'; demon: Seat | null; minions: Seat[] } // minion info
  | { type: 'demonInfo'; minions: Seat[]; bluffs: RoleId[] | null }
  | { type: 'grimoire'; rows: GrimoireRow[] }

export interface GrimoireRow {
  seat: Seat
  name: string
  role: RoleId
  shownRole?: RoleId
  alive: boolean
  tokens: string[]
}

export interface NightState {
  number: number
  steps: { kind: StepKind; fillerMs?: number }[]
  idx: number
  stage: NightStage
  stageStart: number
  stageUntil: number | null // null = waits for input
  actors: Seat[]
  result: InfoResult | null
  confirmed: boolean
  demonReady: boolean
  deathsTonight: Seat[]
  starpassTo: Seat | null
  impKilled: Seat | null
}

export interface Nomination {
  nominator: Seat
  nominee: Seat
  votes: number | null
  voters: Seat[]
}

export interface VoteState {
  nomIdx: number
  stage: 'countdown' | 'clock'
  countdownUntil: number
  clockStart: number
  perPlayerMs: number
  order: Seat[]
  hands: Record<number, boolean>
  locked: number // how many seats in order have been passed
}

export interface DayState {
  number: number
  stage: 'discussion' | 'nominations' | 'ended'
  until: number
  nominations: Nomination[]
  activeNom: number | null // pending nomination waiting for vote
  vote: VoteState | null
  block: Seat | null
  highest: number
  slayShots: Seat[] // players who used their public "Slayer shot"
}

export interface Announcement {
  title: string
  sub?: string
  color: string
  ms: number
  seat?: Seat
}

export interface LogEntry {
  i: number
  ts: number
  when: string // "Night 1", "Day 2", "Setup"
  seat: Seat | null
  deviceId: string | null
  name: string
  role: RoleId | null
  action: string
  targets: Seat[]
  detail: string
  alive: boolean[]
  roles: (RoleId | null)[]
}

export interface GameState {
  version: 1
  code: string
  hostId: string
  createdAt: number
  phase: Phase
  settings: Settings
  players: Player[]
  moveMode: boolean
  // secret / bookkeeping
  bluffs: RoleId[]
  redHerring: Seat | null
  /** Demon bluff an evil seat is shown as when a drunk/poisoned player learns its character; picked once, then reused. */
  falseRoles?: Partial<Record<Seat, RoleId>>
  poisonerSeat: Seat | null
  poisoned: Seat | null
  monkProtect: Seat | null
  butlerMaster: Seat | null
  realSlayerUsed: boolean
  virginUsed: boolean
  executedToday: Seat | null
  scarletPending: Seat | null
  night: NightState | null
  day: DayState | null
  dawnUntil: number | null
  dawnStage: 'wake' | 'deaths' | null
  dawnDeaths: Seat[]
  announcements: Announcement[]
  announceStart: number
  /** What happens once the announcement queue drains. */
  pending: { kind: 'night' } | { kind: 'over'; winner: 'good' | 'evil' | null; reason: string } | null
  winner: 'good' | 'evil' | null
  winReason: string
  log: LogEntry[]
}

/* ------------------------------ views ------------------------------ */

export interface PublicPlayer {
  seat: Seat
  id: string
  name: string
  isBot: boolean
  connected: boolean
  x: number
  y: number
  alive: boolean
  voteToken: boolean
  hasNominated: boolean
  wasNominated: boolean
  votesOnMe: number | null
  onBlock: boolean
}

export type Screen =
  | { kind: 'none' }
  | { kind: 'roleReveal'; role: RoleId }
  | { kind: 'nightIntro'; start: number; until: number }
  | { kind: 'sleep' }
  | { kind: 'wake'; start: number; until: number }
  | { kind: 'gotoSleep'; start: number; until: number }
  | {
      kind: 'act'
      step: StepKind
      start: number
      until: number | null
      nagAt: number | null
      choose: { count: number; allowed: Seat[]; prompt: string } | null
      confirmed: boolean
      result: InfoResult | null
      demonReady: boolean
    }
  | { kind: 'dawn'; stage: 'wake' | 'deaths'; start: number; until: number; deaths: Seat[] }

export interface PlayerView {
  code: string
  serverNow: number
  me: Seat | null
  isHost: boolean
  phase: Phase
  settings: Settings
  players: PublicPlayer[]
  moveMode: boolean
  dayNumber: number
  nightNumber: number
  screen: Screen
  canReveal: boolean
  day: {
    stage: DayState['stage']
    until: number
    activeNom: { nominator: Seat; nominee: Seat } | null
    vote: {
      nominee: Seat
      stage: VoteState['stage']
      countdownUntil: number
      clockStart: number
      perPlayerMs: number
      order: Seat[]
      myHand: boolean
    } | null
    threshold: number
    block: Seat | null
    highest: number
    usedSlayShot: boolean
    nominations: { nominator: Seat; nominee: Seat; votes: number | null }[]
  } | null
  announcement: (Announcement & { start: number }) | null
  winner: 'good' | 'evil' | null
  winReason: string
  final: { roles: (RoleId | null)[]; shownRoles: (RoleId | null)[]; log: LogEntry[] } | null
  scriptCounts: [number, number, number, number] | null
}

/* ----------------------------- messages ---------------------------- */

export type ClientMsg =
  | { t: 'hello'; deviceId: string; name: string }
  | { t: 'revealDone' }
  | { t: 'confirm'; targets: Seat[] }
  | { t: 'demonReady' }
  | { t: 'done' }
  | { t: 'nominate'; nominee: Seat }
  | { t: 'hand'; up: boolean }
  | { t: 'slay'; target: Seat }
  | { t: 'voteToken'; seat: Seat; value: boolean }
  // host-only
  | { t: 'reorder'; seat: Seat; dir: -1 | 1 }
  | { t: 'kick'; seat: Seat }
  | { t: 'moveMode'; on: boolean }
  | { t: 'pos'; seat: Seat; x: number; y: number }
  | { t: 'resetPositions' }
  | { t: 'settings'; settings: Settings }
  | { t: 'setup' } // deal roles (no-storyteller mode)
  | { t: 'beginNight' }
  | { t: 'extend' }
  | { t: 'endPeriod' }
  | { t: 'runVote' }
  | { t: 'cancelNom' }
  | { t: 'addBot' }
  | { t: 'abort' }

export type HostMsg =
  | { t: 'view'; view: PlayerView }
  | { t: 'error'; message: string }
