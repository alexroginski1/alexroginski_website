/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * The automated storyteller. Runs only on the host's device, which is the single
 * source of truth for the game. Every other device receives a filtered view
 * (see viewFor) containing only what that player is allowed to know.
 *
 * Rules references:
 *   https://wiki.bloodontheclocktower.com/Setup
 *   https://wiki.bloodontheclocktower.com/Trouble_Brewing
 *   https://github.com/bra1n/townsquare (night order / role data)
 */

import {
  BASE_COUNTS,
  LOCKED_ROLES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  ROLES,
  ROLE_IDS,
  enabledRoles,
  isGoodRole,
  rolePoolProblem,
  rolesOfTeam,
  type RoleId,
  type Team,
} from './roles'
import {
  DEFAULT_SETTINGS,
  type Announcement,
  type ClientMsg,
  type GameState,
  type GrimoireRow,
  type InfoResult,
  type LogEntry,
  type Player,
  type PlayerView,
  type Screen,
  type Seat,
  type StepKind,
} from './types'

/* ------------------------------ tunables ------------------------------ */

export const T = {
  INTRO_MS: 5000, // "Heads down..." at the start of each night, before the first player wakes
  WAKE_MS: 5000,
  SLEEP_MS: 5000,
  INFO_MS: 10000, // time to look at information
  CHOOSE_NAG_MS: 60000, // after this, red "please decide" text
  SPY_MAX_MS: 120000,
  GAP_MS: 5000, // pause after "Now go to sleep" before the next player wakes, when no one is awake
  OUTRO_MIN_MS: 10000, // random pause at the end of the night, so no one can tell who went last
  OUTRO_MAX_MS: 15000,
  DAWN_WAKE_MS: 5000,
  DAWN_DEATH_MS: 7000,
  VOTE_COUNTDOWN_MS: 3000,
  EXTEND_MS: 5 * 60000,
}

export const P = {
  MALFUNCTION: 0.8, // drunk/poisoned players get false info 80% of the time
  RECLUSE_EVIL: 0.9, // Recluse registers as evil / Minion / Demon
  SPY_GOOD: 0.9, // Spy registers as good / Townsfolk
  MAYOR_BOUNCE: 0.8, // Mayor attacked at night: another good player dies instead
}

export class GameError extends Error {}

/* ------------------------------ randomness ----------------------------- */

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const chance = (p: number) => Math.random() < p
function pick<T>(arr: T[]): T | undefined {
  return arr.length ? arr[Math.floor(Math.random() * arr.length)] : undefined
}
function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/* ------------------------------- setup -------------------------------- */

export function circlePosition(i: number, n: number) {
  const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(n, 1)
  return { x: 0.5 + 0.4 * Math.cos(a), y: 0.5 + 0.4 * Math.sin(a) }
}

export function newGame(code: string, hostId: string, hostName: string): GameState {
  return {
    version: 1,
    code,
    hostId,
    createdAt: Date.now(),
    phase: 'lobby',
    settings: { ...DEFAULT_SETTINGS },
    players: [makePlayer(hostId, hostName, 0, 1)],
    moveMode: false,
    bluffs: [],
    redHerring: null,
    falseRoles: {},
    poisonerSeat: null,
    poisoned: null,
    monkProtect: null,
    butlerMaster: null,
    realSlayerUsed: false,
    virginUsed: false,
    executedToday: null,
    scarletPending: null,
    night: null,
    day: null,
    dawnUntil: null,
    dawnStage: null,
    dawnDeaths: [],
    announcements: [],
    announceStart: 0,
    pending: null,
    winner: null,
    winReason: '',
    log: [],
  }
}

function makePlayer(id: string, name: string, i: number, n: number, isBot = false): Player {
  const { x, y } = circlePosition(i, n)
  return { id, name, isBot, connected: true, x, y, alive: true, publicAlive: true, voteToken: true, revealed: false }
}

/** Deal characters per https://wiki.bloodontheclocktower.com/Setup */
export function dealRoles(n: number, disabled: readonly RoleId[] = []) {
  const base = BASE_COUNTS[n]
  if (!base) throw new GameError(`Trouble Brewing needs ${MIN_PLAYERS}–${MAX_PLAYERS} players.`)
  const problem = rolePoolProblem(n, disabled)
  if (problem) throw new GameError(problem)
  const pool = enabledRoles(disabled)
  const ofTeam = (t: Team) => pool.filter((r) => ROLES[r].team === t)
  let [tf, os] = base
  const [, , mn] = base
  // Only deal the Baron if enough Outsiders are selected to cover its +2.
  const minionPool = ofTeam('minion').filter((r) => r !== 'baron' || ofTeam('outsider').length >= os + 2)
  const minions = shuffle(minionPool).slice(0, mn)
  if (minions.includes('baron')) {
    os += 2
    tf -= 2
  }
  const outsiders = shuffle(ofTeam('outsider')).slice(0, os)
  const townsfolk = shuffle(ofTeam('townsfolk')).slice(0, tf)
  const roles: RoleId[] = shuffle([...townsfolk, ...outsiders, ...minions, 'imp'])
  const inPlay = new Set(roles)
  // Prefer selected characters for the Drunk's fake role and the bluffs, so they
  // don't name a character everyone knows was left out of this game.
  const selected = (r: RoleId) => pool.includes(r)
  // The Drunk is shown a Townsfolk that is not in play.
  const tfOut = rolesOfTeam('townsfolk').filter((r) => !inPlay.has(r))
  const drunkFake = outsiders.includes('drunk') ? pick(tfOut.filter(selected)) ?? pick(tfOut) : undefined
  // Demon bluffs: 3 good characters not in play (and not the Drunk's fake role).
  const goodOut = ROLE_IDS.filter((r) => isGoodRole(r) && r !== 'drunk' && !inPlay.has(r) && r !== drunkFake)
  const bluffs = [...shuffle(goodOut.filter(selected)), ...shuffle(goodOut.filter((r) => !selected(r)))].slice(0, 3)
  return { roles, drunkFake, bluffs }
}

/* ------------------------------- engine ------------------------------- */

const FIRST_NIGHT: StepKind[] = [
  'minionInfo', 'demonInfo', 'poisoner', 'washerwoman', 'librarian', 'investigator',
  'chef', 'empath', 'fortuneteller', 'butler', 'spy',
]
const OTHER_NIGHTS: StepKind[] = [
  'poisoner', 'monk', 'scarletwoman', 'imp', 'newImp', 'ravenkeeper',
  'empath', 'fortuneteller', 'undertaker', 'butler', 'spy',
]
const INFO_STEPS: StepKind[] = [
  'minionInfo', 'washerwoman', 'librarian', 'investigator', 'chef', 'empath', 'undertaker', 'scarletwoman', 'newImp',
]
const CHOOSE_STEPS: StepKind[] = ['poisoner', 'monk', 'imp', 'butler', 'fortuneteller', 'ravenkeeper']

export const STEP_LABEL: Record<StepKind, string> = {
  minionInfo: 'Minion info', demonInfo: 'Demon info', poisoner: 'Poisoner', washerwoman: 'Washerwoman',
  librarian: 'Librarian', investigator: 'Investigator', chef: 'Chef', empath: 'Empath',
  fortuneteller: 'Fortune Teller', butler: 'Butler', spy: 'Spy', monk: 'Monk', scarletwoman: 'Scarlet Woman',
  imp: 'Imp', newImp: 'New Imp', ravenkeeper: 'Ravenkeeper', undertaker: 'Undertaker', filler: 'Pause',
}

export class Engine {
  /** timeScale < 1 speeds up night/dawn timers (local testing with ?fast). */
  constructor(public s: GameState, public timeScale = 1) {}

  /* ---------- helpers ---------- */

  private ms(base: number) {
    return base * this.timeScale
  }

  private now() {
    return Date.now()
  }
  get n() {
    return this.s.players.length
  }
  seatOf(id: string): Seat | null {
    const i = this.s.players.findIndex((p) => p.id === id)
    return i < 0 ? null : i
  }
  name(seat: Seat | null | undefined) {
    return seat == null ? '—' : (this.s.players[seat]?.name ?? '?')
  }
  private believed(seat: Seat): RoleId | undefined {
    const p = this.s.players[seat]
    return p.shownRole ?? p.role
  }
  private team(seat: Seat) {
    const r = this.s.players[seat].role
    return r ? ROLES[r].team : 'townsfolk'
  }
  private isEvil(seat: Seat) {
    const t = this.team(seat)
    return t === 'minion' || t === 'demon'
  }
  private aliveSeats(publicOnly = false): Seat[] {
    return this.s.players.map((p, i) => ((publicOnly ? p.publicAlive : p.alive) ? i : -1)).filter((i) => i >= 0)
  }
  private seatsWithRole(r: RoleId) {
    return this.s.players.map((p, i) => (p.role === r ? i : -1)).filter((i) => i >= 0)
  }
  private inPlay(filter?: (r: RoleId) => boolean): RoleId[] {
    const set = new Set(this.s.players.map((p) => p.role).filter(Boolean) as RoleId[])
    return [...set].filter((r) => !filter || filter(r))
  }
  private poisonerActive() {
    const ps = this.s.poisonerSeat
    return ps != null && this.s.players[ps]?.role === 'poisoner' && this.s.players[ps].alive
  }
  /** Drunk, or poisoned by a living Poisoner. */
  impaired(seat: Seat) {
    const p = this.s.players[seat]
    if (p.role === 'butler') return false // per the user's spec: Butler cannot be drunk or poisoned
    return p.role === 'drunk' || (this.s.poisoned === seat && this.poisonerActive())
  }
  private malfunction(seat: Seat) {
    return this.impaired(seat) && chance(P.MALFUNCTION)
  }
  private registersEvil(seat: Seat) {
    const r = this.s.players[seat].role
    if (r === 'recluse') return chance(P.RECLUSE_EVIL)
    if (r === 'spy') return !chance(P.SPY_GOOD)
    return this.isEvil(seat)
  }
  private registersMinion(seat: Seat) {
    const r = this.s.players[seat].role
    if (r === 'recluse') return chance(P.RECLUSE_EVIL)
    if (r === 'spy') return !chance(P.SPY_GOOD)
    return this.team(seat) === 'minion'
  }
  private registersDemon(seat: Seat) {
    const r = this.s.players[seat].role
    if (r === 'recluse') return chance(P.RECLUSE_EVIL)
    return r === 'imp'
  }
  private registersTownsfolk(seat: Seat) {
    const r = this.s.players[seat].role
    if (r === 'spy') return chance(P.SPY_GOOD)
    return this.team(seat) === 'townsfolk'
  }
  /** The character a player registers as to the Undertaker / Ravenkeeper. */
  private registeredRole(seat: Seat): RoleId {
    const r = this.s.players[seat].role!
    if (r === 'spy' && chance(P.SPY_GOOD)) return pick(this.s.bluffs) ?? 'spy'
    if (r === 'recluse' && chance(P.RECLUSE_EVIL)) return pick(this.inPlay((x) => ROLES[x].team === 'minion')) ?? 'recluse'
    return r
  }
  /**
   * The character an evil player is falsely shown as to a drunk/poisoned player:
   * one of the Demon bluffs, chosen once per seat and reused afterwards.
   * Prefers a bluff no other evil player has been given yet.
   */
  private falseRoleFor(seat: Seat): RoleId {
    const s = this.s
    const map = (s.falseRoles ??= {})
    const existing = map[seat]
    if (existing) return existing
    const used = Object.values(map)
    const role = pick(s.bluffs.filter((r) => !used.includes(r))) ?? pick(s.bluffs) ?? 'washerwoman'
    map[seat] = role
    return role
  }
  private when() {
    const s = this.s
    if (s.phase === 'night' && s.night) return `Night ${s.night.number}`
    if (s.phase === 'day' && s.day) return `Day ${s.day.number}`
    if (s.phase === 'dawn' && s.night) return `Dawn ${s.night.number + 1}`
    if (s.phase === 'over') return 'Game over'
    return 'Setup'
  }
  log(seat: Seat | null, action: string, detail = '', targets: Seat[] = []) {
    const p = seat == null ? null : this.s.players[seat]
    const e: LogEntry = {
      i: this.s.log.length,
      ts: this.now(),
      when: this.when(),
      seat,
      deviceId: p ? publicId(p.id) : null,
      name: p?.name ?? 'Storyteller',
      role: p?.role ?? null,
      action,
      targets,
      detail,
      alive: this.s.players.map((x) => x.alive),
      roles: this.s.players.map((x) => x.role ?? null),
    }
    this.s.log.push(e)
  }
  announce(a: Announcement) {
    if (this.s.announcements.length === 0) this.s.announceStart = this.now()
    this.s.announcements.push(a)
  }
  private seatsLabel(seats: Seat[]) {
    return seats.map((x) => this.name(x)).join(' & ')
  }

  /* ---------- message handling ---------- */

  handle(deviceId: string, msg: ClientMsg): void {
    const s = this.s
    const me = this.seatOf(deviceId)
    const isHost = deviceId === s.hostId
    const hostOnly = () => {
      if (!isHost) throw new GameError('Only the host can do that.')
    }

    switch (msg.t) {
      case 'hello': {
        if (me != null) {
          s.players[me].connected = true
          if (s.phase === 'lobby' && msg.name.trim()) s.players[me].name = msg.name.trim().slice(0, 20)
          return
        }
        if (s.phase !== 'lobby') throw new GameError('This game has already started — no one else can join.')
        if (s.players.length >= MAX_PLAYERS) throw new GameError('This game is full (15 players).')
        const name = msg.name.trim().slice(0, 20) || `Player ${s.players.length + 1}`
        s.players.push(makePlayer(msg.deviceId, name, s.players.length, s.players.length + 1))
        this.relayout()
        return
      }
      case 'addBot': {
        hostOnly()
        if (s.phase !== 'lobby' || s.players.length >= MAX_PLAYERS) return
        const k = s.players.filter((p) => p.isBot).length + 1
        s.players.push(makePlayer(`bot-${Math.random().toString(36).slice(2, 8)}`, `Bot ${k}`, 0, 1, true))
        this.relayout()
        return
      }
      case 'kick': {
        hostOnly()
        if (s.phase !== 'lobby' || s.players[msg.seat]?.id === s.hostId) return
        s.players.splice(msg.seat, 1)
        this.relayout()
        return
      }
      case 'reorder': {
        hostOnly()
        if (s.phase !== 'lobby') throw new GameError('Seating order is locked once the game starts.')
        const j = msg.seat + msg.dir
        if (j < 0 || j >= s.players.length) return
        ;[s.players[msg.seat], s.players[j]] = [s.players[j], s.players[msg.seat]]
        this.relayout()
        return
      }
      case 'moveMode':
        hostOnly()
        s.moveMode = msg.on
        return
      case 'pos': {
        hostOnly()
        const p = s.players[msg.seat]
        if (!p) return
        p.x = Math.min(0.97, Math.max(0.03, msg.x))
        p.y = Math.min(0.97, Math.max(0.03, msg.y))
        return
      }
      case 'resetPositions':
        hostOnly()
        this.relayout()
        return
      case 'settings':
        hostOnly()
        s.settings = {
          discussionMin: clampNum(msg.settings.discussionMin, 0.5, 60),
          nominationMin: clampNum(msg.settings.nominationMin, 0.5, 60),
          voteSecondsPerPlayer: clampNum(msg.settings.voteSecondsPerPlayer, 0.5, 10),
          disabledRoles: Array.isArray(msg.settings.disabledRoles)
            ? ROLE_IDS.filter((r) => msg.settings.disabledRoles.includes(r) && !LOCKED_ROLES.includes(r))
            : s.settings.disabledRoles ?? [],
        }
        return
      case 'setup':
        hostOnly()
        this.setup()
        return
      case 'beginNight':
        hostOnly()
        if (s.phase !== 'roles') return
        this.startNight(1)
        return
      case 'abort':
        hostOnly()
        this.log(null, 'Game ended by host')
        this.finish(null, 'The host ended the game.')
        return
      case 'revealDone':
        if (me == null) return
        s.players[me].revealed = true
        this.log(me, 'Saw their character', `Shown: ${ROLES[this.believed(me)!].name}`)
        return
      case 'confirm':
        if (me == null) return
        this.onConfirm(me, msg.targets)
        return
      case 'demonReady': {
        const nt = s.night
        if (me == null || !nt || nt.stage !== 'act' || !nt.actors.includes(me) || nt.steps[nt.idx].kind !== 'demonInfo') return
        nt.demonReady = true
        nt.result = { type: 'demonInfo', minions: this.minionSeats(), bluffs: s.bluffs }
        this.log(me, 'Saw demon bluffs', s.bluffs.map((r) => ROLES[r].name).join(', '))
        return
      }
      case 'done': {
        const nt = s.night
        if (me == null || !nt || nt.stage !== 'act' || !nt.actors.includes(me)) return
        const k = nt.steps[nt.idx].kind
        if (k === 'spy' || (k === 'demonInfo' && nt.demonReady)) this.toSleep()
        return
      }
      case 'extend': {
        hostOnly()
        const d = s.day
        if (!d || d.stage === 'ended') return
        d.until = Math.max(d.until, this.now()) + this.ms(T.EXTEND_MS)
        return
      }
      case 'endPeriod':
        hostOnly()
        this.endPeriod()
        return
      case 'nominate':
        if (me == null) return
        this.nominate(me, msg.nominee)
        return
      case 'runVote':
        hostOnly()
        this.runVote()
        return
      case 'cancelNom': {
        hostOnly()
        const d = s.day
        if (!d || d.activeNom == null || d.vote) return
        const nom = d.nominations[d.activeNom]
        d.nominations.splice(d.activeNom, 1)
        d.activeNom = null
        this.log(null, 'Nomination cancelled by host', `${this.name(nom.nominator)} → ${this.name(nom.nominee)}`)
        return
      }
      case 'hand': {
        const v = s.day?.vote
        if (me == null || !v) return
        const pos = v.order.indexOf(me)
        if (pos < 0 || pos < v.locked) return
        const p = s.players[me]
        if (!p.publicAlive && !p.voteToken) return
        v.hands[me] = msg.up
        return
      }
      case 'slay':
        if (me == null) return
        this.slay(me, msg.target)
        return
      case 'voteToken': {
        const p = s.players[msg.seat]
        if (!p || p.publicAlive) return
        if (!isHost && me !== msg.seat) throw new GameError('Only that player or the host can change their vote token.')
        p.voteToken = msg.value
        this.log(msg.seat, msg.value ? 'Vote token restored' : 'Vote token removed', isHost && me !== msg.seat ? 'by host' : '')
        return
      }
    }
  }

  private relayout() {
    const n = this.s.players.length
    this.s.players.forEach((p, i) => Object.assign(p, circlePosition(i, n)))
  }

  /* ---------- setup ---------- */

  private setup() {
    const s = this.s
    if (s.phase !== 'lobby') return
    const { roles, drunkFake, bluffs } = dealRoles(s.players.length, s.settings.disabledRoles ?? [])
    s.players.forEach((p, i) => {
      p.role = roles[i]
      p.shownRole = roles[i] === 'drunk' ? drunkFake : undefined
      p.alive = p.publicAlive = true
      p.voteToken = true
      p.revealed = false
    })
    s.bluffs = bluffs
    s.poisonerSeat = this.seatsWithRole('poisoner')[0] ?? null
    s.falseRoles = {}
    // Red herring only matters if someone believes they are the Fortune Teller (a Drunk can think so too).
    const hasFortuneTeller = s.players.some((_, i) => this.believed(i) === 'fortuneteller')
    const good = s.players.map((_, i) => i).filter((i) => !this.isEvil(i))
    s.redHerring = hasFortuneTeller ? pick(good) ?? null : null
    s.phase = 'roles'
    this.log(null, 'Game set up', `${s.players.length} players, Trouble Brewing, no storyteller`)
    s.players.forEach((p, i) =>
      this.log(i, 'Dealt character', p.shownRole ? `Drunk (thinks they are the ${ROLES[p.shownRole].name})` : ROLES[p.role!].name),
    )
    this.log(null, 'Demon bluffs chosen', bluffs.map((r) => ROLES[r].name).join(', '))
    if (s.redHerring != null) this.log(null, 'Fortune Teller red herring', this.name(s.redHerring), [s.redHerring])
  }

  private minionSeats() {
    return this.s.players.map((_, i) => i).filter((i) => this.team(i) === 'minion')
  }

  /* ---------- night ---------- */

  private startNight(number: number) {
    const s = this.s
    s.phase = 'night'
    s.day = null
    s.poisoned = null // poison lasts "tonight and tomorrow day"
    s.monkProtect = null
    const now = this.now()
    s.night = {
      number,
      steps: (number === 1 ? FIRST_NIGHT : OTHER_NIGHTS).map((kind) => ({ kind })),
      idx: 0,
      stage: 'intro',
      stageStart: now,
      stageUntil: now + this.ms(T.INTRO_MS),
      actors: [],
      result: null,
      confirmed: false,
      demonReady: false,
      deathsTonight: [],
      starpassTo: null,
      impKilled: null,
    }
    this.log(null, `Night ${number} begins`)
  }

  private actorsFor(kind: StepKind): Seat[] {
    const s = this.s
    const nt = s.night!
    const alive = (i: Seat) => s.players[i].alive
    const byBelieved = (r: RoleId) => s.players.map((_, i) => i).filter((i) => this.believed(i) === r && alive(i))
    const byRole = (r: RoleId) => this.seatsWithRole(r).filter(alive)
    const bigGame = s.players.length >= 7
    switch (kind) {
      case 'minionInfo':
        return bigGame ? this.minionSeats() : []
      case 'demonInfo':
        return bigGame ? this.seatsWithRole('imp') : []
      case 'poisoner':
        return byRole('poisoner')
      case 'spy':
        return byRole('spy')
      case 'imp':
        return byRole('imp')
      case 'washerwoman': case 'librarian': case 'investigator': case 'chef':
      case 'empath': case 'fortuneteller': case 'monk': case 'butler':
        return byBelieved(kind)
      case 'undertaker':
        return s.executedToday != null ? byBelieved('undertaker') : []
      case 'ravenkeeper':
        return s.players.map((_, i) => i).filter((i) => this.believed(i) === 'ravenkeeper' && nt.deathsTonight.includes(i))
      case 'newImp':
        return nt.starpassTo != null ? [nt.starpassTo] : []
      case 'scarletwoman': {
        const sw = s.scarletPending
        s.scarletPending = null
        return sw != null && s.players[sw].alive ? [sw] : []
      }
      default:
        return []
    }
  }

  /**
   * Find the next step that has someone to wake. With `gapFirst`, wait GAP_MS
   * (no one awake) before waking them; otherwise wake them now.
   */
  private enterStep(gapFirst: boolean) {
    const nt = this.s.night!
    const now = this.now()
    while (nt.idx < nt.steps.length) {
      const step = nt.steps[nt.idx]
      const actors = this.actorsFor(step.kind)
      nt.result = null
      nt.confirmed = false
      nt.demonReady = false
      if (actors.length) {
        nt.actors = actors
        nt.stageStart = now
        if (gapFirst) {
          nt.stage = 'gap'
          nt.stageUntil = now + this.ms(T.GAP_MS)
        } else {
          nt.stage = 'wake'
          nt.stageUntil = now + this.ms(T.WAKE_MS)
        }
        return
      }
      nt.actors = []
      nt.idx++
    }
    nt.actors = []
    nt.stage = 'outro'
    nt.stageStart = now
    nt.stageUntil = now + rand(this.ms(T.OUTRO_MIN_MS), this.ms(T.OUTRO_MAX_MS))
  }

  private enterAct() {
    const s = this.s
    const nt = s.night!
    const kind = nt.steps[nt.idx].kind
    const now = this.now()
    nt.stage = 'act'
    nt.stageStart = now
    nt.stageUntil = null
    const a = nt.actors[0]
    if (INFO_STEPS.includes(kind)) {
      nt.result = this.computeInfo(kind, a)
      nt.stageUntil = now + this.ms(T.INFO_MS)
    } else if (kind === 'demonInfo') {
      nt.result = { type: 'demonInfo', minions: this.minionSeats(), bluffs: null }
      this.log(a, 'Learned their Minions', this.seatsLabel(this.minionSeats()), this.minionSeats())
    } else if (kind === 'spy') {
      nt.result = { type: 'grimoire', rows: this.grimoire() }
      nt.stageUntil = now + this.ms(T.SPY_MAX_MS)
      this.log(a, 'Viewed the Grimoire')
    }
  }

  private toSleep() {
    const nt = this.s.night!
    nt.stage = 'sleep'
    nt.stageStart = this.now()
    nt.stageUntil = nt.stageStart + this.ms(T.SLEEP_MS)
  }

  /** Allowed targets & count for choose steps. */
  chooseSpec(kind: StepKind, actor: Seat): { count: number; allowed: Seat[]; prompt: string } | null {
    const all = this.s.players.map((_, i) => i)
    const alive = this.aliveSeats(true)
    switch (kind) {
      case 'poisoner':
        return { count: 1, allowed: alive, prompt: 'Choose a player to poison.' }
      case 'monk':
        return { count: 1, allowed: alive.filter((i) => i !== actor), prompt: 'Choose a player (not yourself) to protect from the Demon tonight.' }
      case 'imp':
        return { count: 1, allowed: alive, prompt: 'Choose a player to kill. (Choosing yourself passes the Imp to a Minion.)' }
      case 'butler':
        return { count: 1, allowed: all.filter((i) => i !== actor), prompt: 'Choose your Master (not yourself). Tomorrow you may only vote if they are voting too.' }
      case 'fortuneteller':
        return { count: 2, allowed: all, prompt: 'Choose 2 players. You will learn if either is a Demon.' }
      case 'ravenkeeper':
        return { count: 1, allowed: all, prompt: 'You died tonight. Choose a player to learn their character.' }
      default:
        return null
    }
  }

  private onConfirm(me: Seat, targets: Seat[]) {
    const s = this.s
    const nt = s.night
    if (!nt || nt.stage !== 'act' || nt.confirmed || !nt.actors.includes(me)) return
    const kind = nt.steps[nt.idx].kind
    const spec = this.chooseSpec(kind, me)
    if (!spec) return
    const uniq = [...new Set(targets)]
    if (uniq.length !== spec.count || !uniq.every((t) => spec.allowed.includes(t)))
      throw new GameError(`Please choose exactly ${spec.count} valid player${spec.count > 1 ? 's' : ''}.`)
    nt.confirmed = true
    const imp = this.impaired(me)
    const tag = imp ? (s.players[me].role === 'drunk' ? ' [actually the Drunk]' : ' [poisoned]') : ''
    switch (kind) {
      case 'poisoner':
        s.poisoned = uniq[0]
        this.log(me, 'Poisoned', this.name(uniq[0]), uniq)
        break
      case 'monk':
        if (!imp) s.monkProtect = uniq[0]
        this.log(me, 'Protected', `${this.name(uniq[0])}${imp ? ' — no effect' + tag : ''}`, uniq)
        break
      case 'butler':
        s.butlerMaster = uniq[0]
        this.log(me, 'Chose Master', this.name(uniq[0]), uniq)
        break
      case 'imp':
        this.resolveImp(me, uniq[0])
        break
      case 'fortuneteller': {
        const truth = uniq.some((t) => this.registersDemon(t) || t === s.redHerring)
        const lie = this.malfunction(me)
        const value = lie ? !truth : truth
        nt.result = { type: 'yesno', value }
        // Show the answer for a full INFO_MS from now (restart the timer bar), then "Now go to sleep".
        nt.stageStart = this.now()
        nt.stageUntil = nt.stageStart + this.ms(T.INFO_MS)
        this.log(me, 'Fortune Teller check', `${this.seatsLabel(uniq)}: ${value ? 'YES' : 'NO'}${lie ? ' (false info' + tag + ')' : tag}`, uniq)
        return
      }
      case 'ravenkeeper': {
        const t = uniq[0]
        const lie = this.malfunction(me)
        let role: RoleId
        if (!lie) role = this.registeredRole(t)
        else if (this.isEvil(t)) role = this.falseRoleFor(t)
        else role = pick(this.inPlay((r) => r !== s.players[t].role)) ?? s.players[t].role!
        nt.result = { type: 'role', role, seat: t }
        nt.stageStart = this.now()
        nt.stageUntil = nt.stageStart + this.ms(T.INFO_MS)
        this.log(me, 'Ravenkeeper learned', `${this.name(t)} is the ${ROLES[role].name}${lie ? ' (false info' + tag + ')' : tag}`, [t])
        return
      }
    }
    this.toSleep()
  }

  private resolveImp(impSeat: Seat, target: Seat) {
    const s = this.s
    const nt = s.night!
    if (this.impaired(impSeat)) {
      this.log(impSeat, 'Attacked', `${this.name(target)} — no effect (Imp poisoned)`, [target])
      return
    }
    const aliveBefore = this.aliveSeats().length
    if (target === impSeat) {
      this.nightKill(impSeat)
      const minions = this.minionSeats().filter((i) => s.players[i].alive)
      const sw = minions.find((i) => s.players[i].role === 'scarletwoman' && !this.impaired(i))
      const next = sw != null && aliveBefore >= 5 ? sw : pick(minions)
      if (next != null) {
        s.players[next].role = 'imp'
        nt.starpassTo = next
        this.log(impSeat, 'Killed themselves', `${this.name(next)} becomes the Imp`, [impSeat, next])
      } else {
        this.log(impSeat, 'Killed themselves', 'No Minion alive to become the Imp', [impSeat])
      }
      return
    }
    let victim = target
    const p = s.players[victim]
    if (!p.alive) {
      this.log(impSeat, 'Attacked', `${this.name(victim)} — already dead`, [victim])
      return
    }
    let note = ''
    if (p.role === 'mayor' && !this.impaired(victim) && chance(P.MAYOR_BOUNCE)) {
      const others = this.aliveSeats().filter((i) => i !== victim && !this.isEvil(i))
      const b = pick(others)
      if (b != null) {
        note = ` — Mayor's ability redirected the kill to ${this.name(b)}`
        victim = b
      }
    }
    const v = s.players[victim]
    const safeMonk = s.monkProtect === victim
    const safeSoldier = v.role === 'soldier' && !this.impaired(victim)
    if (safeMonk || safeSoldier) {
      this.log(impSeat, 'Attacked', `${this.name(target)}${note} — survived (${safeMonk ? 'Monk protection' : 'Soldier'})`, [target])
      return
    }
    this.nightKill(victim)
    nt.impKilled = victim
    this.log(impSeat, 'Killed', `${this.name(victim)}${note}`, victim === target ? [target] : [target, victim])
  }

  private nightKill(seat: Seat) {
    this.s.players[seat].alive = false
    this.s.night!.deathsTonight.push(seat)
  }

  private computeInfo(kind: StepKind, a: Seat): InfoResult {
    const s = this.s
    const others = s.players.map((_, i) => i).filter((i) => i !== a)
    const roleOf = (i: Seat) => s.players[i].role!
    const lie = this.malfunction(a)
    const tag = this.impaired(a) ? (roleOf(a) === 'drunk' ? ' [actually the Drunk]' : ' [poisoned]') : ''
    const note = (lie ? ' (false info' + tag + ')' : tag)
    const pairWith = (t: Seat, pool = others) => shuffle([t, pick(pool.filter((i) => i !== t))!])
    const twoWithout = (r: RoleId, pool = others) => shuffle(pool.filter((i) => roleOf(i) !== r)).slice(0, 2)

    switch (kind) {
      case 'minionInfo': {
        const demon = this.seatsWithRole('imp')[0] ?? null
        this.log(null, 'Minions learned their Demon', `Demon: ${this.name(demon)}; Minions: ${this.seatsLabel(this.minionSeats())}`, demon != null ? [demon] : [])
        return { type: 'evilInfo', demon, minions: this.minionSeats() }
      }
      case 'washerwoman': {
        let res: InfoResult
        const tfInPlay = this.inPlay((r) => ROLES[r].team === 'townsfolk')
        const cand = others.filter((i) => ROLES[roleOf(i)].team === 'townsfolk')
        if (lie || !cand.length) {
          const r = pick(tfInPlay.filter((x) => x !== roleOf(a))) ?? pick(tfInPlay)!
          res = { type: 'pair', role: r, seats: twoWithout(r) }
        } else {
          const t = pick(cand)!
          res = { type: 'pair', role: roleOf(t), seats: pairWith(t) }
        }
        this.log(a, 'Washerwoman info', `${ROLES[res.role!].name}: ${this.seatsLabel(res.seats)}${note}`, res.seats)
        return res
      }
      case 'librarian': {
        let res: InfoResult
        const osInPlay = this.inPlay((r) => ROLES[r].team === 'outsider')
        const cand = others.filter((i) => ROLES[roleOf(i)].team === 'outsider')
        if (lie) {
          if (cand.length && chance(0.5)) res = { type: 'pair', role: null, seats: [], none: true }
          else {
            const r = pick(osInPlay) ?? pick(rolesOfTeam('outsider'))!
            res = { type: 'pair', role: r, seats: twoWithout(r) }
          }
        } else if (!cand.length) res = { type: 'pair', role: null, seats: [], none: true }
        else {
          const t = pick(cand)!
          res = { type: 'pair', role: roleOf(t), seats: pairWith(t) }
        }
        this.log(a, 'Librarian info', `${res.none ? 'Zero Outsiders in play' : `${ROLES[res.role!].name}: ${this.seatsLabel(res.seats)}`}${note}`, res.seats)
        return res
      }
      case 'investigator': {
        let res: InfoResult
        const mnInPlay = this.inPlay((r) => ROLES[r].team === 'minion')
        if (lie) {
          const r = pick(mnInPlay)!
          const good = others.filter((i) => !this.isEvil(i))
          res = { type: 'pair', role: r, seats: shuffle(good).slice(0, 2) }
        } else {
          let cand = others.filter((i) => this.registersMinion(i))
          if (!cand.length) cand = others.filter((i) => this.team(i) === 'minion')
          const t = pick(cand)!
          const shown = ROLES[roleOf(t)].team === 'minion' ? roleOf(t) : pick(mnInPlay)!
          res = { type: 'pair', role: shown, seats: pairWith(t) }
        }
        this.log(a, 'Investigator info', `${ROLES[res.role!].name}: ${this.seatsLabel(res.seats)}${note}`, res.seats)
        return res
      }
      case 'chef': {
        const n = s.players.length
        const evil = s.players.map((_, i) => this.registersEvil(i))
        let truth = 0
        for (let i = 0; i < n; i++) if (evil[i] && evil[(i + 1) % n]) truth++
        let value = truth
        if (lie) value = truth === 0 ? 1 : truth === 1 ? 0 : (pick([0, 1]) as number)
        this.log(a, 'Chef info', `${value} pair${value === 1 ? '' : 's'} of evil neighbours${note}`)
        return { type: 'number', value }
      }
      case 'empath': {
        const nb = this.aliveNeighbours(a)
        const truth = nb.filter((i) => this.registersEvil(i)).length
        // Per spec: a drunk/poisoned Empath sees evil players as good.
        const value = lie ? 0 : truth
        this.log(a, 'Empath info', `${value} evil alive neighbour${value === 1 ? '' : 's'} (${this.seatsLabel(nb)})${note}`, nb)
        return { type: 'number', value, fingers: true }
      }
      case 'undertaker': {
        const x = s.executedToday!
        let role: RoleId
        if (!lie) role = this.registeredRole(x)
        else if (this.isEvil(x)) role = this.falseRoleFor(x)
        else role = pick(this.inPlay((r) => r !== roleOf(x))) ?? roleOf(x)
        this.log(a, 'Undertaker info', `${this.name(x)} was the ${ROLES[role].name}${note}`, [x])
        return { type: 'role', role, seat: x }
      }
      case 'scarletwoman':
      case 'newImp':
        this.log(a, 'Learned they are now the Imp')
        return { type: 'youAre', role: 'imp' }
      default:
        return { type: 'number', value: 0 }
    }
  }

  private aliveNeighbours(seat: Seat): Seat[] {
    const n = this.s.players.length
    const res: Seat[] = []
    for (const dir of [-1, 1]) {
      for (let k = 1; k < n; k++) {
        const j = (((seat + dir * k) % n) + n) % n
        if (j === seat) break
        if (this.s.players[j].alive) {
          if (!res.includes(j)) res.push(j)
          break
        }
      }
    }
    return res
  }

  grimoire(): GrimoireRow[] {
    const s = this.s
    const nt = s.night
    return s.players.map((p, i) => {
      const tokens: string[] = []
      if (s.poisoned === i && this.poisonerActive()) tokens.push('Poisoned')
      if (p.role === 'drunk') tokens.push('Drunk')
      if (s.redHerring === i) tokens.push('Red herring')
      if (s.monkProtect === i) tokens.push('Safe (Monk)')
      if (s.butlerMaster === i) tokens.push('Master (Butler)')
      if (nt?.deathsTonight.includes(i)) tokens.push('Dies tonight')
      if (p.role === 'slayer' && s.realSlayerUsed) tokens.push('No ability (Slayer used)')
      if (p.role === 'virgin' && s.virginUsed) tokens.push('No ability (Virgin used)')
      if (s.executedToday === i) tokens.push('Executed today')
      if (!p.publicAlive && !p.voteToken) tokens.push('No vote token')
      return { seat: i, name: p.name, role: p.role!, shownRole: p.shownRole, alive: p.alive, tokens }
    })
  }

  private endNight() {
    const s = this.s
    const deaths = s.players.map((p, i) => (!p.alive && p.publicAlive ? i : -1)).filter((i) => i >= 0)
    deaths.forEach((i) => {
      s.players[i].publicAlive = false
      s.players[i].voteToken = true
    })
    s.executedToday = null
    s.phase = 'dawn'
    s.dawnStage = 'wake'
    s.dawnDeaths = deaths
    s.dawnUntil = this.now() + this.ms(T.DAWN_WAKE_MS)
    this.log(null, 'Dawn', deaths.length ? `Died in the night: ${this.seatsLabel(deaths)}` : 'No one died in the night', deaths)
  }

  /* ---------- day ---------- */

  private startDay(number: number) {
    const s = this.s
    s.phase = 'day'
    s.dawnStage = null
    s.day = {
      number,
      stage: 'discussion',
      until: this.now() + s.settings.discussionMin * 60000,
      nominations: [],
      activeNom: null,
      vote: null,
      block: null,
      highest: 0,
      slayShots: [],
    }
    this.log(null, `Day ${number} begins`, 'Discussion')
  }

  private endPeriod() {
    const d = this.s.day
    if (!d || this.s.phase !== 'day') return
    if (d.stage === 'discussion') {
      d.stage = 'nominations'
      d.until = this.now() + this.s.settings.nominationMin * 60000
      this.log(null, 'Nominations open')
    } else if (d.stage === 'nominations') {
      if (d.vote) throw new GameError('Wait for the current vote to finish.')
      this.endDay()
    }
  }

  threshold() {
    return Math.ceil(this.aliveSeats(true).length / 2)
  }

  private nominate(me: Seat, nominee: Seat) {
    const s = this.s
    const d = s.day
    if (!d || s.phase !== 'day' || d.stage !== 'nominations') throw new GameError('Nominations are not open.')
    if (d.activeNom != null || d.vote) throw new GameError('Wait for the current nomination to finish.')
    if (s.pending) return
    if (!s.players[me].publicAlive) throw new GameError('Dead players cannot nominate.')
    if (d.nominations.some((x) => x.nominator === me)) throw new GameError('You’ve already nominated today!')
    if (!s.players[nominee]?.publicAlive) throw new GameError('That player is dead.')
    if (d.nominations.some((x) => x.nominee === nominee)) throw new GameError('That player has already been nominated today.')
    d.nominations.push({ nominator: me, nominee, votes: null, voters: [] })
    const idx = d.nominations.length - 1
    this.log(me, 'Nominated', this.name(nominee), [nominee])

    // Virgin
    if (s.players[nominee].role === 'virgin' && !s.virginUsed) {
      const healthy = !this.impaired(nominee)
      s.virginUsed = true
      if (healthy && this.registersTownsfolk(me)) {
        this.log(null, 'Virgin ability triggered', `${this.name(me)} is executed immediately`, [me])
        this.announce({ title: `${this.name(me)} is executed!`, sub: 'The nomination caused an immediate execution.', color: '#7f1d1d', ms: 6000, seat: me })
        this.killPlayer(me, 'execution')
        s.executedToday = me
        d.stage = 'ended'
        d.activeNom = null
        if (!this.afterDeathChecks()) s.pending = { kind: 'night' }
        return
      }
      this.log(null, 'Virgin nominated', healthy ? 'Nominator is not a Townsfolk — nothing happens' : 'Virgin is drunk/poisoned — nothing happens')
    }
    d.activeNom = idx
    this.announce({ title: `${this.name(me)} nominates ${this.name(nominee)}`, color: '#1e3a8a', ms: 2500 })
  }

  private runVote() {
    const s = this.s
    const d = s.day
    if (!d || d.activeNom == null || d.vote) return
    const nom = d.nominations[d.activeNom]
    const n = s.players.length
    const order: Seat[] = []
    for (let k = 1; k <= n; k++) order.push((nom.nominee + k) % n) // clockwise from the nominee, ending on them
    const now = this.now()
    d.vote = {
      nomIdx: d.activeNom,
      stage: 'countdown',
      countdownUntil: now + this.ms(T.VOTE_COUNTDOWN_MS),
      clockStart: now + this.ms(T.VOTE_COUNTDOWN_MS),
      perPlayerMs: s.settings.voteSecondsPerPlayer * 1000,
      order,
      hands: {},
      locked: 0,
    }
    this.log(null, 'Vote started', `On ${this.name(nom.nominee)}`, [nom.nominee])
  }

  private tickVote(now: number): boolean {
    const s = this.s
    const v = s.day?.vote
    if (!v) return false
    let changed = false
    if (v.stage === 'countdown' && now >= v.countdownUntil) {
      v.stage = 'clock'
      changed = true
    }
    if (v.stage !== 'clock') return changed
    while (v.locked < v.order.length && now >= v.clockStart + (v.locked + 1) * v.perPlayerMs) {
      const seat = v.order[v.locked]
      const p = s.players[seat]
      const nom = s.day!.nominations[v.nomIdx]
      if (v.hands[seat] && (p.publicAlive || p.voteToken)) {
        nom.voters.push(seat)
        if (!p.publicAlive) p.voteToken = false
      }
      v.locked++
      changed = true
    }
    if (v.locked >= v.order.length) {
      this.finishVote()
      changed = true
    }
    return changed
  }

  private finishVote() {
    const s = this.s
    const d = s.day!
    const v = d.vote!
    const nom = d.nominations[v.nomIdx]
    const votes = nom.voters.length
    nom.votes = votes
    const need = this.threshold()
    let sub: string
    if (votes >= need && votes > d.highest) {
      d.block = nom.nominee
      d.highest = votes
      sub = `${this.name(nom.nominee)} is about to die.`
    } else if (votes >= need && votes === d.highest) {
      d.block = null
      sub = 'Tied with the highest vote — no one is about to die.'
    } else {
      sub = votes < need ? `Not enough votes (needed ${need}).` : `Not more than the current highest (${d.highest}).`
    }
    this.log(
      nom.nominator,
      'Vote result',
      `${this.name(nom.nominee)}: ${votes} vote${votes === 1 ? '' : 's'} (needed ${need}). Voters: ${nom.voters.length ? this.seatsLabel(nom.voters) : 'none'}`,
      [nom.nominee, ...nom.voters],
    )
    this.announce({ title: `${votes} vote${votes === 1 ? '' : 's'} for ${this.name(nom.nominee)}`, sub, color: '#312e81', ms: 4000 })
    d.vote = null
    d.activeNom = null
  }

  private slay(me: Seat, target: Seat) {
    const s = this.s
    const d = s.day
    if (!d || s.phase !== 'day' || d.stage === 'ended' || s.pending) throw new GameError('You can only do this during the day.')
    if (d.vote) throw new GameError('Wait for the vote to finish.')
    if (!s.players[me].publicAlive) throw new GameError('Dead players cannot use this.')
    if (d.slayShots.includes(me)) throw new GameError('You already took your shot.')
    if (!s.players[target]?.publicAlive) throw new GameError('That player is already dead.')
    d.slayShots.push(me)
    const real = s.players[me].role === 'slayer' && !this.impaired(me) && !s.realSlayerUsed
    if (s.players[me].role === 'slayer') s.realSlayerUsed = true
    const hit = real && this.registersDemon(target)
    this.announce({ title: `${this.name(me)} claims Slayer and shoots ${this.name(target)}!`, color: '#78350f', ms: 3500 })
    this.log(me, 'Slayer shot', `${this.name(target)} — ${hit ? 'dies' : 'nothing happens'}${s.players[me].role !== 'slayer' ? ' (not the Slayer)' : real ? '' : ' (drunk/poisoned/used)'}`, [target])
    if (hit) {
      this.announce({ title: `${this.name(target)} dies!`, color: '#7f1d1d', ms: 4500, seat: target })
      this.killPlayer(target, 'slayer')
      this.afterDeathChecks()
    } else {
      this.announce({ title: 'Nothing happens.', color: '#44403c', ms: 3500 })
    }
  }

  /** Day death (execution / Slayer). Handles the Scarlet Woman. */
  private killPlayer(seat: Seat, cause: string) {
    const s = this.s
    const aliveBefore = this.aliveSeats().length
    const p = s.players[seat]
    p.alive = p.publicAlive = false
    p.voteToken = true
    this.log(seat, 'Died', cause)
    if (p.role === 'imp') {
      const sw = this.seatsWithRole('scarletwoman').find((i) => s.players[i].alive && !this.impaired(i))
      if (sw != null && aliveBefore >= 5) {
        s.players[sw].role = 'imp'
        s.scarletPending = sw
        this.log(sw, 'Scarlet Woman becomes the Imp')
      }
    }
  }

  private endDay() {
    const s = this.s
    const d = s.day!
    d.stage = 'ended'
    if (d.block != null) {
      const x = d.block
      this.announce({ title: `${this.name(x)} is executed.`, color: '#7f1d1d', ms: 5000, seat: x })
      this.log(null, 'Execution', this.name(x), [x])
      this.killPlayer(x, 'execution')
      s.executedToday = x
      if (s.players[x].role === 'saint' && !this.impaired(x)) {
        this.endWith('evil', 'The Saint was executed.')
        return
      }
      if (this.afterDeathChecks()) return
    } else {
      this.announce({ title: 'No one was executed today.', color: '#44403c', ms: 4000 })
      this.log(null, 'No execution')
      const alive = this.aliveSeats()
      const mayor = alive.find((i) => s.players[i].role === 'mayor')
      if (alive.length === 3 && mayor != null && !this.impaired(mayor)) {
        this.endWith('good', 'Only 3 players lived and no execution occurred — Mayor victory.')
        return
      }
    }
    s.pending = { kind: 'night' }
  }

  /** Returns true if the game ended. */
  private afterDeathChecks(): boolean {
    const w = this.checkWin()
    if (w) {
      this.endWith(w.winner, w.reason)
      return true
    }
    return false
  }

  checkWin(): { winner: 'good' | 'evil'; reason: string } | null {
    const s = this.s
    const alive = this.aliveSeats()
    if (!s.players.some((p) => p.alive && p.role === 'imp')) return { winner: 'good', reason: 'The Demon is dead.' }
    if (alive.length <= 2) return { winner: 'evil', reason: 'Only two players are left alive, and one is the Demon.' }
    return null
  }

  private endWith(winner: 'good' | 'evil', reason: string) {
    this.announce({ title: winner === 'good' ? 'Good wins!' : 'Evil wins!', sub: reason, color: winner === 'good' ? '#1d4ed8' : '#991b1b', ms: 6000 })
    this.s.pending = { kind: 'over', winner, reason }
  }

  private finish(winner: 'good' | 'evil' | null, reason: string) {
    const s = this.s
    s.winner = winner
    s.winReason = reason
    s.phase = 'over'
    s.night = null
    s.day = null
    s.pending = null
    s.announcements = []
    this.log(null, 'Game over', winner ? `${winner === 'good' ? 'Good' : 'Evil'} wins — ${reason}` : reason)
  }

  /* ---------- clock ---------- */

  /** Advance timers. Returns true if anything changed. */
  tick(): boolean {
    const s = this.s
    const now = this.now()
    let changed = false

    // announcements
    if (s.announcements.length && now >= s.announceStart + s.announcements[0].ms) {
      s.announcements.shift()
      s.announceStart = now
      changed = true
    }
    if (!s.announcements.length && s.pending) {
      const pend = s.pending
      s.pending = null
      if (pend.kind === 'night') this.startNight((s.day?.number ?? s.night?.number ?? 0) + 1)
      else this.finish(pend.winner, pend.reason)
      return true
    }

    changed = this.tickBots(now) || changed

    if (s.phase === 'night' && s.night) {
      const nt = s.night
      // safety: nag-only stages have no deadline
      if (nt.stageUntil != null && now >= nt.stageUntil) {
        changed = true
        switch (nt.stage) {
          case 'intro':
            this.enterStep(false)
            break
          case 'gap':
            nt.stage = 'wake'
            nt.stageStart = now
            nt.stageUntil = now + this.ms(T.WAKE_MS)
            break
          case 'wake':
            this.enterAct()
            break
          case 'act':
            this.toSleep()
            break
          case 'sleep':
            nt.idx++
            this.enterStep(true)
            break
          case 'outro':
            this.endNight()
            break
        }
      }
    } else if (s.phase === 'dawn' && s.dawnUntil != null && now >= s.dawnUntil) {
      changed = true
      // No one can die on the first night, so skip the "who died" screen then.
      const firstNight = (s.night?.number ?? 1) === 1 && s.dawnDeaths.length === 0
      if (s.dawnStage === 'wake' && !firstNight) {
        s.dawnStage = 'deaths'
        s.dawnUntil = now + this.ms(T.DAWN_DEATH_MS)
      } else {
        const w = this.checkWin()
        if (w) {
          s.dawnStage = null
          s.dawnUntil = null
          this.endWith(w.winner, w.reason)
        } else this.startDay(s.night?.number ?? 1) // Day N follows Night N
      }
    } else if (s.phase === 'day' && s.day) {
      const d = s.day
      changed = this.tickVote(now) || changed
      if (d.stage !== 'ended' && !d.vote && !s.pending && now >= d.until) {
        changed = true
        if (d.stage === 'discussion') this.endPeriod()
        else this.endDay()
      }
    }
    return changed
  }

  /** Dev-only bot players act automatically. */
  private tickBots(now: number): boolean {
    const s = this.s
    let changed = false
    s.players.forEach((p) => {
      if (p.isBot && s.phase === 'roles' && !p.revealed) {
        p.revealed = true
        changed = true
      }
    })
    const nt = s.night
    if (s.phase === 'night' && nt && nt.stage === 'act' && now - nt.stageStart > 1500) {
      const a = nt.actors[0]
      if (a != null && s.players[a].isBot) {
        const kind = nt.steps[nt.idx].kind
        const spec = this.chooseSpec(kind, a)
        if (spec && !nt.confirmed) {
          this.onConfirm(a, shuffle(spec.allowed).slice(0, spec.count))
          changed = true
        } else if (kind === 'demonInfo' && !nt.demonReady) {
          this.handle(s.players[a].id, { t: 'demonReady' })
          changed = true
        } else if ((kind === 'demonInfo' && now - nt.stageStart > 3000) || kind === 'spy') {
          this.handle(s.players[a].id, { t: 'done' })
          changed = true
        }
      }
    }
    const v = s.day?.vote
    if (v && v.stage === 'countdown') {
      s.players.forEach((p, i) => {
        if (p.isBot && v.hands[i] === undefined && (p.publicAlive || p.voteToken)) {
          v.hands[i] = chance(0.45)
          changed = true
        }
      })
    }
    return changed
  }

  /* ---------- views ---------- */

  viewFor(deviceId: string): PlayerView {
    const s = this.s
    const me = this.seatOf(deviceId)
    const d = s.day
    const now = this.now()
    const players = s.players.map((p, i) => {
      const noms = d?.nominations ?? []
      const mine = [...noms].reverse().find((x) => x.nominee === i)
      return {
        seat: i,
        id: publicId(p.id),
        name: p.name,
        isBot: !!p.isBot,
        connected: p.connected,
        x: p.x,
        y: p.y,
        alive: p.publicAlive,
        voteToken: p.voteToken,
        hasNominated: noms.some((x) => x.nominator === i),
        wasNominated: noms.some((x) => x.nominee === i),
        votesOnMe: mine?.votes ?? null,
        onBlock: d?.block === i,
      }
    })

    let screen: Screen = { kind: 'none' }
    // Anyone who has not yet seen their character gets it before night / during the day.
    if ((s.phase === 'roles' || s.phase === 'day') && me != null && !s.players[me].revealed && !s.day?.vote) {
      screen = { kind: 'roleReveal', role: this.believed(me)! }
    } else if (s.phase === 'night' && s.night) {
      const nt = s.night
      const mine = me != null && nt.actors.includes(me)
      if (nt.stage === 'intro') screen = { kind: 'nightIntro', start: nt.stageStart, until: nt.stageUntil! }
      else if (mine && nt.stage === 'wake') screen = { kind: 'wake', start: nt.stageStart, until: nt.stageUntil! }
      else if (mine && nt.stage === 'sleep') screen = { kind: 'gotoSleep', start: nt.stageStart, until: nt.stageUntil! }
      else if (mine && nt.stage === 'act') {
        const kind = nt.steps[nt.idx].kind
        const spec = CHOOSE_STEPS.includes(kind) ? this.chooseSpec(kind, me!) : null
        screen = {
          kind: 'act',
          step: kind,
          start: nt.stageStart,
          until: nt.stageUntil,
          nagAt: (spec && !nt.confirmed) || (kind === 'demonInfo') ? nt.stageStart + this.ms(T.CHOOSE_NAG_MS) : null,
          choose: spec,
          confirmed: nt.confirmed,
          result: nt.result,
          demonReady: nt.demonReady,
        }
      } else screen = { kind: 'sleep' }
    } else if (s.phase === 'dawn' && s.dawnStage && s.dawnUntil) {
      screen = {
        kind: 'dawn',
        stage: s.dawnStage,
        start: s.dawnUntil - (s.dawnStage === 'wake' ? this.ms(T.DAWN_WAKE_MS) : this.ms(T.DAWN_DEATH_MS)),
        until: s.dawnUntil,
        deaths: s.dawnDeaths,
      }
    }

    const head = s.announcements[0]
    const over = s.phase === 'over'
    return {
      code: s.code,
      serverNow: now,
      me,
      isHost: deviceId === s.hostId,
      phase: s.phase,
      settings: s.settings,
      players,
      moveMode: s.moveMode,
      dayNumber: d?.number ?? 0,
      nightNumber: s.night?.number ?? 0,
      screen,
      canReveal: me != null && (s.phase === 'roles' || s.phase === 'day') && !s.players[me].revealed,
      day: d
        ? {
            stage: d.stage,
            until: d.until,
            activeNom: d.activeNom != null ? { nominator: d.nominations[d.activeNom].nominator, nominee: d.nominations[d.activeNom].nominee } : null,
            vote: d.vote
              ? {
                  nominee: d.nominations[d.vote.nomIdx].nominee,
                  stage: d.vote.stage,
                  countdownUntil: d.vote.countdownUntil,
                  clockStart: d.vote.clockStart,
                  perPlayerMs: d.vote.perPlayerMs,
                  order: d.vote.order,
                  myHand: me != null ? !!d.vote.hands[me] : false,
                }
              : null,
            threshold: this.threshold(),
            block: d.block,
            highest: d.highest,
            usedSlayShot: me != null && d.slayShots.includes(me),
            nominations: d.nominations.map((x) => ({ nominator: x.nominator, nominee: x.nominee, votes: x.votes })),
          }
        : null,
      announcement: head ? { ...head, start: s.announceStart } : null,
      winner: s.winner,
      winReason: s.winReason,
      final: over
        ? { roles: s.players.map((p) => p.role ?? null), shownRoles: s.players.map((p) => p.shownRole ?? null), log: s.log }
        : null,
      scriptCounts: BASE_COUNTS[s.players.length] ?? null,
    }
  }
}

function clampNum(v: number, lo: number, hi: number) {
  const x = Number(v)
  return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : lo
}

/**
 * One-way public id for a device (FNV-1a hash). The real device id is a secret
 * that proves who you are to the host, so it is never sent to other players.
 */
export function publicId(deviceId: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < deviceId.length; i++) {
    h ^= deviceId.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `dev-${(h >>> 0).toString(16).padStart(8, '0')}`
}
