/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Headless rules simulation: plays many all-bot games with a virtual clock and
 * checks that every game finishes without errors. Run with:  npm run botc:sim
 */

import { Engine, GameError, newGame } from './engine'
import { ROLES } from './roles'
import type { ClientMsg } from './types'

let clock = 1_700_000_000_000
Date.now = () => clock

function run(nPlayers: number) {
  const s = newGame('1234', 'host', 'Host')
  s.players[0].isBot = true
  const e = new Engine(s)
  for (let i = 1; i < nPlayers; i++) e.handle('host', { t: 'addBot' })
  e.handle('host', { t: 'setup' })
  e.tick()
  e.handle('host', { t: 'beginNight' })
  const send = (id: string, m: ClientMsg) => {
    try {
      e.handle(id, m)
    } catch (err) {
      if (!(err instanceof GameError)) throw err
    }
  }
  let steps = 0
  while (s.phase !== 'over') {
    clock += 250
    e.tick()
    // Random day behaviour
    const d = s.day
    if (s.phase === 'day' && d && !s.pending && !s.announcements.length) {
      if (d.stage === 'discussion' && Math.random() < 0.01) send('host', { t: 'endPeriod' })
      if (d.stage === 'discussion' && Math.random() < 0.002) {
        const a = s.players.findIndex((p) => p.publicAlive)
        const alive = s.players.map((p, i) => (p.publicAlive ? i : -1)).filter((i) => i >= 0)
        send(s.players[a].id, { t: 'slay', target: alive[Math.floor(Math.random() * alive.length)] })
      }
      if (d.stage === 'nominations' && d.activeNom == null && !d.vote) {
        if (Math.random() < 0.02) {
          const alive = s.players.map((p, i) => (p.publicAlive ? i : -1)).filter((i) => i >= 0)
          const nominator = alive[Math.floor(Math.random() * alive.length)]
          const nominee = alive[Math.floor(Math.random() * alive.length)]
          send(s.players[nominator].id, { t: 'nominate', nominee })
        } else if (Math.random() < 0.003) send('host', { t: 'endPeriod' })
      }
      if (d.activeNom != null && !d.vote && Math.random() < 0.05) send('host', { t: 'runVote' })
    }
    // views must always build
    if (steps % 40 === 0) s.players.forEach((p) => e.viewFor(p.id))
    if (++steps > 4_000_000) throw new Error('Game did not finish')
  }
  return { winner: s.winner, reason: s.winReason, log: s.log.length, roles: s.players.map((p) => p.role) }
}

const tally: Record<string, number> = {}
const GAMES = Number(process.argv[2] ?? 300)
for (let g = 0; g < GAMES; g++) {
  const n = 5 + (g % 11)
  const r = run(n)
  const k = `${r.winner}: ${r.reason}`
  tally[k] = (tally[k] ?? 0) + 1
  if (g === 0) console.log(`sample game (${n} players): ${r.roles.map((x) => ROLES[x!].name).join(', ')} — ${r.log} log entries`)
}
console.log(`${GAMES} simulated games finished without errors:`)
Object.entries(tally)
  .sort((a, b) => b[1] - a[1])
  .forEach(([k, v]) => console.log(`  ${v}\t${k}`))
