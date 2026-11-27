/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Full-screen overlays: role reveal, night (sleep / wake / act / go to sleep)
 * and dawn. Every non-acting player sees the same neutral "sleeping" screen so
 * nobody can tell who is awake.
 */
'use client'

import { useState } from 'react'
import { ROLES, TEAM_COLOR } from '../_lib/roles'
import type { ClientMsg, InfoResult, PlayerView, Screen, Seat } from '../_lib/types'
import { Board, type BoardPlayer } from './Board'
import { Btn, RoleToken, TimerBar, useNow } from './ui'

const WAKE_BG = '#bbf7d0' // light green
const DAWN_BG = '#fde68a' // warm sunrise yellow
const NIGHT_BG = '#0b1020'

function FullScreen({ bg, children, className = '' }: { bg: string; children: React.ReactNode; className?: string }) {
  return (
    <div
      className={`fixed inset-0 z-[60] flex flex-col items-center justify-center text-center px-5 overflow-auto ${className}`}
      style={{ background: bg, paddingTop: 'env(safe-area-inset-top, 0px)', paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 24px)' }}
    >
      {children}
    </div>
  )
}

export function RoleReveal({ role, onDone }: { role: NonNullable<Extract<Screen, { kind: 'roleReveal' }>['role']>; onDone: () => void }) {
  const [shown, setShown] = useState(false)
  const r = ROLES[role]
  return (
    <FullScreen bg="#1c1917">
      {!shown ? (
        <>
          <div className="text-stone-300 text-lg mb-6 max-w-xs">Make sure nobody else can see your screen.</div>
          <Btn big onClick={() => setShown(true)}>Tap to see your character</Btn>
        </>
      ) : (
        <>
          <div className="text-stone-400 uppercase tracking-widest text-sm mb-3">You are the</div>
          <RoleToken role={role} size={160} />
          <div className="mt-2 text-sm uppercase tracking-wider" style={{ color: TEAM_COLOR[r.team] }}>
            {r.team === 'townsfolk' ? 'Townsfolk · Good' : r.team === 'outsider' ? 'Outsider · Good' : r.team === 'minion' ? 'Minion · Evil' : 'Demon · Evil'}
          </div>
          <p className="text-stone-200 max-w-sm mt-4 text-lg">{r.ability}</p>
          <p className="text-amber-300 max-w-sm mt-6 text-sm">You will never be shown this again. Remember it!</p>
          <Btn big className="mt-4" onClick={onDone}>I’ve memorised it — hide forever</Btn>
        </>
      )}
    </FullScreen>
  )
}

export function NightOverlay({
  view,
  send,
  boardPlayers,
}: {
  view: PlayerView
  send: (m: ClientMsg) => void
  boardPlayers: BoardPlayer[]
}) {
  const sc = view.screen
  const name = (s: Seat | null | undefined) => (s == null ? '—' : view.players[s]?.name ?? '?')

  switch (sc.kind) {
    case 'nightIntro':
      return (
        <FullScreen bg="#000">
          <div className="text-5xl mb-6">🌙</div>
          <div className="text-white text-3xl font-bold max-w-sm leading-snug">Heads down.</div>
          <div className="text-stone-300 text-xl mt-3 max-w-sm">Keep your eyes open on this screen. No peeking!</div>
          <TimerBar start={sc.start} until={sc.until} color="#6366f1" />
        </FullScreen>
      )
    case 'sleep':
      return (
        <FullScreen bg={NIGHT_BG}>
          <div className="text-5xl mb-4">😴</div>
          <div className="text-indigo-200 text-2xl font-bold">Sleeping…</div>
          <div className="text-indigo-300/70 mt-2 max-w-xs">Keep your head down and your eyes on this screen.</div>
        </FullScreen>
      )
    case 'wake':
      return (
        <FullScreen bg={WAKE_BG}>
          <div className="text-green-950 text-7xl font-black tracking-wide">Wake</div>
          <TimerBar start={sc.start} until={sc.until} color="#166534" />
        </FullScreen>
      )
    case 'gotoSleep':
      return (
        <FullScreen bg={WAKE_BG}>
          <div className="text-green-950 text-5xl font-black">Now go to sleep</div>
          <TimerBar start={sc.start} until={sc.until} color="#166534" />
        </FullScreen>
      )
    case 'act':
      return <ActScreen key={`${sc.step}-${sc.start}`} sc={sc} view={view} send={send} boardPlayers={boardPlayers} name={name} />
    case 'dawn':
      return (
        <FullScreen bg={sc.stage === 'wake' ? DAWN_BG : '#fff7ed'}>
          {sc.stage === 'wake' ? (
            <>
              <div className="text-6xl mb-4">🌅</div>
              <div className="text-amber-950 text-5xl font-black">Everyone wake!</div>
            </>
          ) : sc.deaths.length ? (
            <>
              <div className="text-red-900 text-3xl font-bold mb-6">There’s been a death in the night…</div>
              {sc.deaths.map((d) => (
                <div key={d} className="text-stone-900 text-5xl font-black my-1">💀 {name(d)}</div>
              ))}
            </>
          ) : (
            <div className="text-stone-800 text-3xl font-bold">No one died in the night.</div>
          )}
          <TimerBar start={sc.start} until={sc.until} color="#92400e" />
        </FullScreen>
      )
    default:
      return null
  }
}

function ActScreen({
  sc,
  view,
  send,
  boardPlayers,
  name,
}: {
  sc: Extract<Screen, { kind: 'act' }>
  view: PlayerView
  send: (m: ClientMsg) => void
  boardPlayers: BoardPlayer[]
  name: (s: Seat | null | undefined) => string
}) {
  const now = useNow()
  const [sel, setSel] = useState<Seat[]>([])
  const nag = sc.nagAt != null && now >= sc.nagAt
  const res = sc.result

  const choosing = sc.choose && !sc.confirmed
  const toggle = (s: Seat) => {
    if (!sc.choose || !sc.choose.allowed.includes(s)) return
    setSel((cur) => {
      if (cur.includes(s)) return cur.filter((x) => x !== s)
      const next = [...cur, s]
      return next.length > sc.choose!.count ? next.slice(next.length - sc.choose!.count) : next
    })
  }

  return (
    <FullScreen bg="#1e1b4b" className="justify-start pt-6">
      <div className="text-indigo-200 uppercase tracking-widest text-xs mb-2">Your turn — only you can see this</div>

      {choosing && (
        <div className="w-full max-w-xl flex flex-col items-center">
          <div className="text-white text-xl font-bold mb-2">{sc.choose!.prompt}</div>
          <div className="w-full">
            <Board
              players={boardPlayers}
              me={view.me}
              mode="select"
              selected={sel}
              disabledReason={(s) => (sc.choose!.allowed.includes(s) ? null : '')}
              onTap={toggle}
              maxHeight="calc(100dvh - 260px)"
            />
          </div>
          <Btn big className="mt-2 w-60" disabled={sel.length !== sc.choose!.count} onClick={() => send({ t: 'confirm', targets: sel })}>
            Confirm{sel.length ? `: ${sel.map((s) => name(s)).join(' & ')}` : ''}
          </Btn>
          {nag && <div className="text-red-400 font-bold mt-3 text-lg animate-pulse">Please make a decision now!</div>}
          {sc.nagAt != null && <TimerBar start={sc.start} until={sc.nagAt} color="#a5b4fc" />}
        </div>
      )}

      {!choosing && res && <ResultView res={res} name={name} view={view} send={send} demonReady={sc.demonReady} nag={nag} />}
      {!choosing && !res && <div className="text-indigo-100 text-xl mt-10">Done.</div>}

      {!choosing && sc.until != null && <TimerBar start={sc.start} until={sc.until} color="#a5b4fc" />}
      {!choosing && sc.until == null && sc.nagAt != null && <TimerBar start={sc.start} until={sc.nagAt} color="#a5b4fc" />}
    </FullScreen>
  )
}

const FINGERS = ['✊', '☝️', '✌️']

function ResultView({
  res,
  name,
  view,
  send,
  demonReady,
  nag,
}: {
  res: InfoResult
  name: (s: Seat | null | undefined) => string
  view: PlayerView
  send: (m: ClientMsg) => void
  demonReady: boolean
  nag: boolean
}) {
  switch (res.type) {
    case 'pair':
      if (res.none)
        return (
          <div className="mt-10">
            <div className="text-white text-8xl font-black">0</div>
            <div className="text-indigo-100 text-xl mt-3">There are zero Outsiders in play.</div>
          </div>
        )
      return (
        <div className="mt-4 flex flex-col items-center">
          <div className="text-indigo-100 text-lg mb-3">One of these players is the</div>
          <RoleToken role={res.role!} size={140} />
          <div className="flex gap-4 mt-6 flex-wrap justify-center">
            {res.seats.map((s) => (
              <div key={s} className="bg-white text-stone-900 font-black text-2xl rounded-xl px-5 py-3">{name(s)}</div>
            ))}
          </div>
        </div>
      )
    case 'number':
      return (
        <div className="mt-8 flex flex-col items-center">
          {res.fingers ? (
            <>
              <div className="text-[9rem] leading-none">{FINGERS[res.value] ?? res.value}</div>
              <div className="text-white text-6xl font-black mt-2">{res.value}</div>
              <div className="text-indigo-100 text-lg mt-2">evil alive neighbour{res.value === 1 ? '' : 's'}</div>
            </>
          ) : (
            <>
              <div className="text-white text-[10rem] font-black leading-none">{res.value}</div>
              <div className="text-indigo-100 text-lg mt-2">pair{res.value === 1 ? '' : 's'} of evil players sitting next to each other</div>
            </>
          )}
        </div>
      )
    case 'yesno':
      return (
        <div className="mt-12">
          <div className={`text-9xl font-black ${res.value ? 'text-red-400' : 'text-emerald-300'}`}>{res.value ? 'YES' : 'NO'}</div>
          <div className="text-indigo-100 text-lg mt-3">{res.value ? 'One of them is the Demon.' : 'Neither is the Demon.'}</div>
        </div>
      )
    case 'role':
      return (
        <div className="mt-6 flex flex-col items-center">
          <div className="text-white text-2xl font-bold mb-3">{res.seat != null ? `${name(res.seat)} is the` : ''}</div>
          <RoleToken role={res.role} size={160} />
        </div>
      )
    case 'youAre':
      return (
        <div className="mt-8 flex flex-col items-center">
          <div className="text-red-300 text-xl uppercase tracking-widest">You are now the Demon</div>
          <div className="text-white text-4xl font-black my-3">YOU ARE</div>
          <RoleToken role={res.role} size={170} />
        </div>
      )
    case 'evilInfo': {
      const others = res.minions.filter((m) => m !== view.me)
      return (
        <div className="mt-8 flex flex-col items-center max-w-sm">
          <div className="text-red-300 uppercase text-sm tracking-widest">Your Demon</div>
          <div className="bg-red-900 text-white text-3xl font-black rounded-xl px-6 py-3 mt-1">{name(res.demon)}</div>
          {others.length > 0 && (
            <>
              <div className="text-red-300 mt-6 uppercase text-sm tracking-widest">Fellow Minion{others.length > 1 ? 's' : ''}</div>
              {others.map((m) => (
                <div key={m} className="bg-red-800/70 text-white text-2xl font-bold rounded-xl px-5 py-2 mt-1">{name(m)}</div>
              ))}
            </>
          )}
        </div>
      )
    }
    case 'demonInfo':
      return (
        <div className="mt-6 flex flex-col items-center max-w-md">
          <div className="text-red-300 uppercase text-sm tracking-widest">Your Minion{res.minions.length > 1 ? 's' : ''}</div>
          <div className="flex gap-2 flex-wrap justify-center mt-3">
            {res.minions.map((m) => (
              <div key={m} className="bg-red-900 text-white text-2xl font-black rounded-xl px-5 py-2">{name(m)}</div>
            ))}
          </div>
          {!demonReady ? (
            <Btn big className="mt-8" onClick={() => send({ t: 'demonReady' })}>Ready to see 3 roles that are not in play?</Btn>
          ) : (
            <>
              <div className="text-indigo-100 text-lg mt-8 mb-3">These characters are not in play (safe bluffs):</div>
              <div className="flex gap-4 flex-wrap justify-center">
                {(res.bluffs ?? []).map((r) => (
                  <RoleToken key={r} role={r} size={96} />
                ))}
              </div>
              <Btn big className="mt-6" onClick={() => send({ t: 'done' })}>Done</Btn>
            </>
          )}
          {nag && <div className="text-red-400 font-bold mt-3 text-lg animate-pulse">Please finish up now!</div>}
        </div>
      )
    case 'grimoire':
      return (
        <div className="mt-2 w-full max-w-2xl flex flex-col items-center">
          <div className="text-white text-2xl font-bold mb-3">The Grimoire</div>
          <div className="w-full overflow-x-auto">
            <table className="w-full text-left text-sm text-white border-collapse">
              <thead>
                <tr className="text-indigo-300 text-xs uppercase">
                  <th className="py-1 pr-2">#</th><th className="pr-2">Player</th><th className="pr-2">Character</th><th>Reminders</th>
                </tr>
              </thead>
              <tbody>
                {res.rows.map((r) => (
                  <tr key={r.seat} className={`border-t border-white/10 ${r.alive ? '' : 'opacity-50'}`}>
                    <td className="py-1.5 pr-2">{r.seat + 1}</td>
                    <td className="pr-2 font-bold">{r.name}{r.alive ? '' : ' 💀'}</td>
                    <td className="pr-2" style={{ color: ROLES[r.role].team === 'townsfolk' || ROLES[r.role].team === 'outsider' ? '#93c5fd' : '#fca5a5' }}>
                      {ROLES[r.role].name}
                      {r.shownRole ? <span className="text-stone-300"> (thinks {ROLES[r.shownRole].name})</span> : null}
                    </td>
                    <td className="text-amber-200 text-xs">{r.tokens.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Btn big className="mt-5" onClick={() => send({ t: 'done' })}>Done</Btn>
        </div>
      )
  }
}
