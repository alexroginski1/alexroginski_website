/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * The in-game screen every player sees: the board, day controls (nominate,
 * vote, Slayer shot), host controls, notes, and all overlays.
 */
'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import {
  LOCKED_ROLES,
  MIN_PLAYERS,
  ROLES,
  TEAM_COLOR,
  TEAM_LABEL,
  iconSrc,
  rolePoolProblem,
  rolesOfTeam,
  type RoleId,
  type Team,
} from '../_lib/roles'
import { getNotes, setNote } from '../_lib/storage'
import type { ClientMsg, PlayerView, Seat, Settings } from '../_lib/types'
import type { ClientStatus } from '../_lib/net'
import { Board, type Arrow } from './Board'
import { CharacterSheet } from './CharacterSheet'
import { NightOverlay, RoleReveal } from './NightScreens'
import { Btn, Modal, Notice, TimerBar, fmtClock, useNow } from './ui'

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const ta = document.createElement('textarea')
    ta.value = text
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
}

export function GameScreen({
  view,
  send,
  status,
  onLeave,
  onReplay,
  isDev,
}: {
  view: PlayerView
  send: (m: ClientMsg) => void
  status: ClientStatus
  onLeave: () => void
  onReplay: () => void
  isDev: boolean
}) {
  const now = useNow()
  const [sheet, setSheet] = useState(false)
  const [noteSeat, setNoteSeat] = useState<Seat | null>(null)
  const [pick, setPick] = useState<{ kind: 'nominate' | 'slay'; sel: Seat | null } | null>(null)
  const [popup, setPopup] = useState<string | null>(null)
  const [menu, setMenu] = useState(false)
  const [startModal, setStartModal] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)

  const me = view.me
  const meP = me != null ? view.players[me] : null
  const iAmDead = !!meP && !meP.alive && view.phase !== 'lobby'
  const d = view.day
  const host = view.isHost
  const over = view.phase === 'over'

  // close stale pickers when the phase changes
  useEffect(() => {
    if (!d || d.stage === 'ended' || d.vote) setPick(null)
  }, [d, d?.stage, d?.vote])

  const arrows: Arrow[] = useMemo(() => {
    if (d?.activeNom) return [{ from: d.activeNom.nominator, to: d.activeNom.nominee, color: '#f87171' }]
    if (d?.vote) {
      const nom = d.nominations.find((x) => x.nominee === d.vote!.nominee)
      if (nom) return [{ from: nom.nominator, to: nom.nominee, color: '#f87171' }]
    }
    return []
  }, [d])

  let clockHand: Seat | null = null
  if (d?.vote && d.vote.stage === 'clock') {
    const idx = Math.min(d.vote.order.length - 1, Math.max(0, Math.floor((now - d.vote.clockStart) / d.vote.perPlayerMs)))
    clockHand = d.vote.order[idx]
  }

  const pickReason = (s: Seat): string | null => {
    if (!pick) return null
    const p = view.players[s]
    if (!p.alive) return 'dead'
    if (pick.kind === 'nominate' && p.wasNominated) return 'already nominated'
    return null
  }

  const onTokenTap = (s: Seat) => {
    if (pick) {
      if (pickReason(s)) {
        if (pick.kind === 'nominate' && view.players[s].wasNominated) setPopup(`${view.players[s].name} can’t be nominated — they’ve already been nominated today.`)
        return
      }
      setPick({ ...pick, sel: s })
      return
    }
    setNoteSeat(s)
  }

  const phaseLabel =
    view.phase === 'lobby' ? 'Lobby'
      : view.phase === 'roles' ? 'Characters dealt'
        : view.phase === 'night' ? `Night ${view.nightNumber}`
          : view.phase === 'dawn' ? 'Dawn'
            : view.phase === 'day' ? `Day ${view.dayNumber} · ${d?.stage === 'discussion' ? 'Discussion' : d?.stage === 'nominations' ? 'Nominations' : 'Dusk'}`
              : 'Game over'

  const bg = iAmDead
    ? 'radial-gradient(circle at 50% 40%, #8a8a8a 0%, #5a5a5a 70%)'
    : 'radial-gradient(circle at 50% 40%, #3b2a1e 0%, #1a120d 75%)'

  const finalRoles = view.final?.roles
  const showNight = view.screen.kind !== 'none' && view.screen.kind !== 'roleReveal'

  return (
    <div className="fixed inset-0 flex flex-col text-white overflow-hidden" style={{ background: bg }}>
      {/* top bar */}
      <div className="flex items-center justify-between gap-2 px-3 py-2 bg-black/30" style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 8px)' }}>
        <div className="text-sm leading-tight min-w-0">
          <div className="font-bold truncate">BOTC Helper · <span className="font-mono">{view.code}</span></div>
          <div className="text-amber-200 text-xs">{phaseLabel}{iAmDead ? ' · You are dead' : ''}</div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span
            className={`w-2.5 h-2.5 rounded-full ${status === 'connected' ? 'bg-green-400' : status === 'not-found' ? 'bg-red-500' : 'bg-amber-400 animate-pulse'}`}
            title={status}
          />
          {host && !over && (
            <button className="bg-white/10 rounded-lg px-3 py-1.5 text-sm" onClick={() => setMenu(true)}>⚙ Host</button>
          )}
          {(over || !host) && (
            <button className="bg-white/10 rounded-lg px-3 py-1.5 text-sm" onClick={onLeave}>Leave</button>
          )}
        </div>
      </div>
      {status !== 'connected' && (
        <div className="bg-amber-500 text-black text-center text-sm py-1">
          {status === 'not-found' ? 'Can’t reach the host. Is the host’s screen still open?' : 'Reconnecting to the host…'}
        </div>
      )}

      {/* scrollable middle */}
      <div className="flex-1 min-h-0 overflow-y-auto">
        {view.moveMode && host && (
          <div className="mx-3 mt-2 bg-amber-300 text-black text-sm rounded-lg px-3 py-2">
            <b>Move mode:</b> drag tokens to match where people are sitting. Keep everyone in the <b>same order around the circle</b> — the seating order decides neighbours and voting order.
          </div>
        )}
        {pick && (
          <div className="mx-3 mt-2 bg-sky-800 text-white text-sm rounded-lg px-3 py-2 text-center">
            {pick.kind === 'nominate' ? 'Tap the player you want to nominate, then confirm.' : 'Slayer shot: tap a player to shoot, then confirm.'}
          </div>
        )}

        <div className="relative px-2 pt-3">
          <Board
            players={view.players}
            me={me}
            mode={view.moveMode && host ? 'move' : pick ? 'select' : 'view'}
            selected={pick?.sel != null ? [pick.sel] : []}
            disabledReason={pickReason}
            onTap={onTokenTap}
            onDrag={(seat, x, y) => send({ t: 'pos', seat, x, y })}
            arrows={arrows}
            clockHand={clockHand}
            roles={finalRoles ?? undefined}
            shownRoles={view.final?.shownRoles ?? undefined}
            maxHeight={view.phase === 'lobby' ? 'min(60dvh, 520px)' : 'calc(100dvh - 250px)'}
          />
          {/* vote countdown */}
          {d?.vote && d.vote.stage === 'countdown' && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="text-[9rem] font-black text-amber-300 drop-shadow-[0_4px_12px_rgba(0,0,0,0.8)]">
                {Math.max(1, Math.ceil((d.vote.countdownUntil - now) / 1000))}
              </div>
            </div>
          )}
          {view.announcement && (
            <div className="absolute left-1/2 top-4 -translate-x-1/2 w-[min(92%,440px)] z-20 rounded-2xl shadow-2xl overflow-hidden" style={{ background: view.announcement.color }}>
              <div className="p-4 text-center">
                <div className="text-2xl font-black">{view.announcement.title}</div>
                {view.announcement.sub && <div className="text-sm mt-1 opacity-90">{view.announcement.sub}</div>}
              </div>
              <TimerBar fixed={false} start={view.announcement.start} until={view.announcement.start + view.announcement.ms} color="rgba(255,255,255,0.6)" />
            </div>
          )}
        </div>

        {view.phase === 'lobby' && <LobbyPanel view={view} send={send} isDev={isDev} onStart={() => setStartModal(true)} />}

        {view.phase === 'roles' && (
          <div className="p-4 text-center">
            <p className="text-stone-200">Characters have been dealt. Everyone should look at their own screen.</p>
            {host && (
              <Btn big className="mt-3" onClick={() => send({ t: 'beginNight' })}>Start game (first night)</Btn>
            )}
            {!host && <p className="text-stone-400 text-sm mt-2">Waiting for the host to start the first night…</p>}
          </div>
        )}

        {over && (
          <div className="p-4 text-center">
            <div className={`text-4xl font-black ${view.winner === 'good' ? 'text-sky-300' : view.winner === 'evil' ? 'text-red-400' : 'text-stone-200'}`}>
              {view.winner === 'good' ? 'Good wins!' : view.winner === 'evil' ? 'Evil wins!' : 'Game ended'}
            </div>
            <div className="text-stone-300 mt-1">{view.winReason}</div>
            <div className="flex gap-3 justify-center mt-4 flex-wrap">
              <Btn big onClick={onReplay}>Step through the game</Btn>
              <Btn big kind="ghost" onClick={onLeave}>Back to menu</Btn>
            </div>
            <p className="text-xs text-stone-400 mt-3">This game’s full log has been saved on this device.</p>
          </div>
        )}

        {view.phase === 'day' && d && (
          <div className="px-3 pt-1 pb-24 text-center text-xs text-stone-300 space-y-1">
            <div>
              Votes needed to execute: <b className="text-white">{d.threshold}</b>
              {d.block != null && (
                <> · About to die: <b className="text-red-300">{view.players[d.block].name}</b> ({d.highest})</>
              )}
            </div>
            <div className="opacity-80">☝ has nominated · 🎯 nominated · 💀n votes received · red ring = about to die · 🗳 ghost vote</div>
            <div className="opacity-60">Tap any player to write private notes.</div>
          </div>
        )}
      </div>

      {/* bottom controls (day) */}
      {view.phase === 'day' && d && !pick && (
        <DayControls view={view} send={send} now={now} host={host} setPick={setPick} setPopup={setPopup} />
      )}
      {pick && (
        <div className="flex gap-3 justify-center px-3 py-3 bg-black/40" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
          <Btn big kind="ghost" onClick={() => setPick(null)}>Cancel</Btn>
          <Btn
            big
            disabled={pick.sel == null}
            onClick={() => {
              if (pick.sel == null) return
              send(pick.kind === 'nominate' ? { t: 'nominate', nominee: pick.sel } : { t: 'slay', target: pick.sel })
              setPick(null)
            }}
          >
            {pick.kind === 'nominate' ? 'Nominate' : 'Shoot'}
            {pick.sel != null ? ` ${view.players[pick.sel].name}` : ''}
          </Btn>
        </div>
      )}

      {/* character sheet button */}
      <button
        onClick={() => setSheet(true)}
        className="fixed right-0 top-1/2 -translate-y-1/2 z-[55] bg-amber-100 text-2xl rounded-l-xl px-2 py-3 shadow-lg"
        aria-label="Character sheet"
        title="Character sheet"
      >
        📜
      </button>

      {/* overlays */}
      {showNight && <NightOverlay view={view} send={send} boardPlayers={view.players} />}
      {view.screen.kind === 'roleReveal' && <RoleReveal role={view.screen.role} onDone={() => send({ t: 'revealDone' })} />}
      {sheet && <CharacterSheet onClose={() => setSheet(false)} playerCount={view.players.length} />}
      {noteSeat != null && (
        <NotesModal view={view} seat={noteSeat} send={send} onClose={() => setNoteSeat(null)} />
      )}
      {popup && (
        <Modal onClose={() => setPopup(null)}>
          <p className="text-lg font-bold text-center">{popup}</p>
          <Btn className="w-full mt-4" onClick={() => setPopup(null)}>OK</Btn>
        </Modal>
      )}
      {startModal && (
        <Modal onClose={() => setStartModal(false)}>
          <h3 className="text-xl font-bold mb-1">Start the game</h3>
          <p className="text-sm text-stone-600 mb-4">Once started, no one else can join and the seating order is locked.</p>
          <button disabled className="w-full text-left rounded-xl border border-stone-300 p-3 mb-2 opacity-50">
            <div className="font-bold">Storyteller</div>
            <div className="text-sm">A human runs the game. (Coming soon.)</div>
          </button>
          <button
            className="w-full text-left rounded-xl border-2 border-red-800 p-3 hover:bg-red-50"
            onClick={() => {
              setStartModal(false)
              send({ t: 'setup' })
            }}
          >
            <div className="font-bold">No storyteller</div>
            <div className="text-sm">This app deals characters and runs every night automatically.</div>
          </button>
        </Modal>
      )}
      {menu && (
        <Modal onClose={() => { setMenu(false); setConfirmEnd(false) }}>
          <h3 className="text-xl font-bold mb-3">Host tools</h3>
          <Btn kind="secondary" className="w-full mb-2" onClick={() => { send({ t: 'moveMode', on: !view.moveMode }); setMenu(false) }}>
            {view.moveMode ? 'Done moving tokens' : 'Move tokens around the screen'}
          </Btn>
          <Btn kind="secondary" className="w-full mb-2" onClick={() => { send({ t: 'resetPositions' }); setMenu(false) }}>
            Reset tokens to a circle
          </Btn>
          {!confirmEnd ? (
            <Btn kind="danger" className="w-full" onClick={() => setConfirmEnd(true)}>End game for everyone…</Btn>
          ) : (
            <div className="rounded-xl bg-red-50 p-3">
              <p className="text-sm mb-2">End the game now? Everyone will see the full Grimoire.</p>
              <div className="flex gap-2">
                <Btn kind="secondary" className="flex-1" onClick={() => setConfirmEnd(false)}>Keep playing</Btn>
                <Btn className="flex-1" onClick={() => { send({ t: 'abort' }); setMenu(false); setConfirmEnd(false) }}>End game</Btn>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}

function DayControls({
  view,
  send,
  now,
  host,
  setPick,
  setPopup,
}: {
  view: PlayerView
  send: (m: ClientMsg) => void
  now: number
  host: boolean
  setPick: (p: { kind: 'nominate' | 'slay'; sel: Seat | null }) => void
  setPopup: (s: string) => void
}) {
  const d = view.day!
  const me = view.me
  const meP = me != null ? view.players[me] : null
  const alive = !!meP?.alive
  const v = d.vote
  const busy = !!view.announcement

  if (v) {
    const myIdx = me != null ? v.order.indexOf(me) : -1
    const passed = v.stage === 'clock' && myIdx >= 0 && now >= v.clockStart + (myIdx + 1) * v.perPlayerMs
    const canVote = !!meP && (meP.alive || meP.voteToken)
    return (
      <div className="px-3 pt-2 bg-black/40 text-center" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 20px)' }}>
        <div className="text-sm text-stone-200 mb-2">
          Voting on <b>{view.players[v.nominee].name}</b> · {d.threshold} votes needed
          {!alive && canVote ? ' · raising your hand uses your ghost vote' : ''}
        </div>
        {canVote ? (
          <button
            disabled={passed}
            onClick={() => send({ t: 'hand', up: !v.myHand })}
            className={`w-full max-w-sm mx-auto block rounded-2xl py-5 text-2xl font-black transition-colors ${
              v.myHand ? 'bg-amber-400 text-black' : 'bg-white/15 text-white border-2 border-white/40'
            } ${passed ? 'opacity-60' : ''}`}
          >
            {passed ? (v.myHand ? '✋ You voted' : 'You did not vote') : v.myHand ? '✋ Hand raised — tap to lower' : 'Raise hand ✋'}
          </button>
        ) : (
          <div className="text-stone-300 py-4">You have no vote left.</div>
        )}
      </div>
    )
  }

  const nominating = d.stage === 'nominations'
  return (
    <div className="bg-black/40 pt-2" style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 18px)' }}>
      <div className="text-center text-sm mb-2">
        {d.stage === 'discussion' ? 'Discussion' : d.stage === 'nominations' ? 'Nominations' : 'Day is over'}
        {d.stage !== 'ended' && <> · <b>{fmtClock(d.until - now)}</b> left</>}
      </div>
      <div className="flex flex-wrap gap-2 justify-center px-3">
        {nominating && alive && (
          <Btn
            big
            className={meP?.hasNominated || d.activeNom ? '!bg-stone-600' : ''}
            onClick={() => {
              if (meP?.hasNominated) return setPopup('You’ve already nominated today!')
              if (d.activeNom) return setPopup('Wait for the current nomination to be voted on.')
              if (busy) return
              setPick({ kind: 'nominate', sel: null })
            }}
          >
            Nominate
          </Btn>
        )}
        {alive && d.stage !== 'ended' && !d.usedSlayShot && (
          <Btn big kind="ghost" onClick={() => setPick({ kind: 'slay', sel: null })}>Slayer shot 🏹</Btn>
        )}
        {host && d.activeNom && (
          <>
            <Btn big className="!bg-amber-500 !text-black" onClick={() => send({ t: 'runVote' })}>Run the vote?</Btn>
            <Btn kind="ghost" onClick={() => send({ t: 'cancelNom' })}>Cancel nomination</Btn>
          </>
        )}
        {host && d.stage !== 'ended' && (
          <>
            <Btn kind="ghost" onClick={() => send({ t: 'extend' })}>+5 min</Btn>
            <Btn kind="ghost" onClick={() => send({ t: 'endPeriod' })}>
              {d.stage === 'discussion' ? 'End discussion → nominations' : 'End nominations → night'}
            </Btn>
          </>
        )}
      </div>
      {d.stage !== 'ended' && (
        <TimerBar
          start={d.until - (d.stage === 'discussion' ? view.settings.discussionMin : view.settings.nominationMin) * 60000}
          until={d.until}
          color="#f59e0b"
        />
      )}
    </div>
  )
}

function NotesModal({ view, seat, send, onClose }: { view: PlayerView; seat: Seat; send: (m: ClientMsg) => void; onClose: () => void }) {
  const p = view.players[seat]
  const [text, setText] = useState(() => getNotes(view.code)[p.id] ?? '')
  const ref = useRef<HTMLTextAreaElement>(null)
  const canToken = !p.alive && view.phase !== 'lobby' && (view.isHost || view.me === seat)
  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xl font-bold">{p.name}{view.me === seat ? ' (you)' : ''}</h3>
        <span className="text-xs text-stone-500">Seat {seat + 1}{p.alive ? '' : ' · dead'}</span>
      </div>
      <label className="text-xs text-stone-500">Your private notes (saved only on this device)</label>
      <textarea
        ref={ref}
        autoFocus
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setNote(view.code, p.id, e.target.value)
        }}
        rows={6}
        className="w-full mt-1 rounded-lg border border-stone-300 p-2 text-base"
        placeholder="Claims, suspicions, who they voted for…"
      />
      {!p.alive && view.phase !== 'lobby' && (
        <div className="mt-3 rounded-lg bg-stone-100 p-3 text-sm">
          Ghost vote: <b>{p.voteToken ? 'still available 🗳' : 'used'}</b>
          {canToken && (
            <Btn kind="secondary" className="w-full mt-2" onClick={() => send({ t: 'voteToken', seat, value: !p.voteToken })}>
              {p.voteToken ? 'Remove vote token' : 'Give vote token back'}
            </Btn>
          )}
        </div>
      )}
      <Btn className="w-full mt-4" onClick={onClose}>Done</Btn>
    </Modal>
  )
}

const PICKER_TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

/** Lobby list of characters that can be dealt. The host taps to turn them on/off. */
function CharacterPicker({ disabled, host, onToggle }: { disabled: RoleId[]; host: boolean; onToggle: (r: RoleId) => void }) {
  const offCount = disabled.length
  return (
    <div className="mt-5">
      <div className="font-bold text-white">
        Characters {offCount ? <span className="text-stone-300 font-normal text-sm">({offCount} turned off)</span> : <span className="text-stone-300 font-normal text-sm">(all)</span>}
      </div>
      {host && <p className="text-xs text-stone-300 mb-1">Tap a character to leave it out of this game. The Imp is always in.</p>}
      {PICKER_TEAMS.map((team) => (
        <div key={team} className="mt-2">
          <div className={`text-xs uppercase tracking-widest mb-1 ${team === 'minion' || team === 'demon' ? 'text-red-300' : 'text-sky-200'}`}>
            {TEAM_LABEL[team]}
          </div>
          {/* Two columns on phones, three on wider screens; each tile is a 44px+ tap target. */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {rolesOfTeam(team).map((r) => {
              const on = !disabled.includes(r)
              const locked = LOCKED_ROLES.includes(r)
              return (
                <button
                  key={r}
                  type="button"
                  aria-pressed={on}
                  disabled={!host || locked}
                  onClick={() => onToggle(r)}
                  className={`flex items-center gap-2 w-full min-h-[44px] rounded-xl px-2 py-1.5 text-left text-[15px] leading-tight border select-none touch-manipulation transition active:scale-[0.97] ${
                    on ? 'text-white border-white/40' : 'bg-black/20 text-stone-400 border-white/15'
                  } ${host && !locked ? 'cursor-pointer' : 'cursor-default'}`}
                  style={on ? { backgroundColor: TEAM_COLOR[team] } : undefined}
                >
                  <img src={iconSrc(r)} alt="" className={`w-8 h-8 shrink-0 ${on ? '' : 'grayscale opacity-50'}`} />
                  <span className={`flex-1 min-w-0 break-words ${on ? '' : 'line-through'}`}>{ROLES[r].name}</span>
                  <span className="shrink-0 text-base" aria-hidden>
                    {locked ? '🔒' : host ? (on ? '✓' : '') : ''}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

function LobbyPanel({ view, send, isDev, onStart }: { view: PlayerView; send: (m: ClientMsg) => void; isDev: boolean; onStart: () => void }) {
  const [copied, setCopied] = useState<string | null>(null)
  const [settings, setSettings] = useState<Settings>(view.settings)
  const host = view.isHost
  const n = view.players.length
  const link = typeof window !== 'undefined' ? `${window.location.origin}/botc/?join=${view.code}` : ''

  const upd = (k: 'discussionMin' | 'nominationMin' | 'voteSecondsPerPlayer', v: string) => {
    const next = { ...settings, [k]: Number(v) }
    setSettings(next)
    if (Number(v) > 0) send({ t: 'settings', settings: next })
  }

  // The host edits a local copy; everyone else sees the host's current choice.
  const disabled = (host ? settings.disabledRoles : view.settings.disabledRoles) ?? []
  const toggleRole = (r: RoleId) => {
    if (!host || LOCKED_ROLES.includes(r)) return
    const cur = settings.disabledRoles ?? []
    const next = { ...settings, disabledRoles: cur.includes(r) ? cur.filter((x) => x !== r) : [...cur, r] }
    setSettings(next)
    send({ t: 'settings', settings: next })
  }
  const poolProblem = n >= MIN_PLAYERS ? rolePoolProblem(n, disabled) : null

  return (
    <div className="px-4 py-4 max-w-xl mx-auto">
      <div className="text-center bg-black/30 rounded-2xl p-4">
        <div className="text-xs uppercase tracking-widest text-stone-300">Game code</div>
        <div className="text-6xl font-black tracking-[0.2em] font-mono my-1">{view.code}</div>
        <div className="flex gap-2 justify-center">
          <Btn kind="ghost" onClick={async () => { if (await copyText(view.code)) setCopied('code') }}>
            {copied === 'code' ? 'Copied ✓' : 'Copy code'}
          </Btn>
          <Btn kind="ghost" onClick={async () => { if (await copyText(link)) setCopied('link') }}>
            {copied === 'link' ? 'Copied ✓' : 'Copy invite link'}
          </Btn>
        </div>
      </div>

      <div className="font-bold mt-5 mb-2 text-white">Players ({n}/15) — in seating order, clockwise</div>
      {host && (
        <p className="text-xs text-stone-300 mb-2">
          Use the arrows so the order matches how people actually sit. The seating order is locked once the game starts.
        </p>
      )}
      <ol className="space-y-1">
        {view.players.map((p) => (
          <li key={p.id} className="flex items-center gap-2 bg-white/10 rounded-lg px-3 py-2">
            <span className="w-6 text-stone-400">{p.seat + 1}.</span>
            <span className="flex-1 truncate">
              {p.name}
              {p.seat === view.me ? ' (you)' : ''}
              {p.isBot ? ' 🤖' : ''}
              {!p.connected && !p.isBot ? <span className="text-amber-300 text-xs"> offline</span> : null}
            </span>
            {host && (
              <>
                <button className="bg-white/15 rounded px-2 py-1 disabled:opacity-30" disabled={p.seat === 0} onClick={() => send({ t: 'reorder', seat: p.seat, dir: -1 })} aria-label="Move up">▲</button>
                <button className="bg-white/15 rounded px-2 py-1 disabled:opacity-30" disabled={p.seat === n - 1} onClick={() => send({ t: 'reorder', seat: p.seat, dir: 1 })} aria-label="Move down">▼</button>
                {p.seat !== view.me && (
                  <button className="bg-white/15 rounded px-2 py-1" onClick={() => send({ t: 'kick', seat: p.seat })} aria-label="Remove">✕</button>
                )}
              </>
            )}
          </li>
        ))}
      </ol>

      <CharacterPicker disabled={disabled} host={host} onToggle={toggleRole} />
      {poolProblem && <p className="text-amber-300 text-sm mt-2">⚠ {poolProblem}</p>}

      {host ? (
        <div className="mt-5 space-y-3">
          <label className="block">
            <span className="text-sm text-stone-300">Script</span>
            <select className="block w-full mt-1 rounded-lg text-black p-2" value="tb" onChange={() => undefined}>
              <option value="tb">Trouble Brewing</option>
            </select>
          </label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block text-sm text-stone-300">
              Discussion (min)
              <input type="number" min={0.5} step={0.5} className="block w-full mt-1 rounded-lg text-black p-2" value={settings.discussionMin} onChange={(e) => upd('discussionMin', e.target.value)} />
            </label>
            <label className="block text-sm text-stone-300">
              Nominations (min)
              <input type="number" min={0.5} step={0.5} className="block w-full mt-1 rounded-lg text-black p-2" value={settings.nominationMin} onChange={(e) => upd('nominationMin', e.target.value)} />
            </label>
            <label className="block text-sm text-stone-300">
              Vote clock (sec/player)
              <input type="number" min={0.5} step={0.5} className="block w-full mt-1 rounded-lg text-black p-2" value={settings.voteSecondsPerPlayer} onChange={(e) => upd('voteSecondsPerPlayer', e.target.value)} />
            </label>
          </div>
          {isDev && (
            <Btn kind="ghost" className="w-full" onClick={() => send({ t: 'addBot' })} disabled={n >= 15}>
              🤖 Add test bot (local testing only)
            </Btn>
          )}
          <Btn big className="w-full" disabled={n < MIN_PLAYERS || poolProblem != null} onClick={onStart}>
            {n < MIN_PLAYERS ? `Need at least ${MIN_PLAYERS} players (${n} joined)` : poolProblem ? 'Select more characters to start' : 'Start game'}
          </Btn>
        </div>
      ) : (
        <p className="text-center text-stone-300 mt-5">Waiting for the host to start the game…</p>
      )}
      <div className="mt-8">
        <Notice dark />
      </div>
    </div>
  )
}
