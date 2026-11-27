/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Top-level app: menu (host / join / past games), plus the host and player
 * controllers that connect the UI to the network.
 *
 * Host: runs the Engine locally and sends each player their own filtered view.
 * Player: sends actions to the host and renders whatever view comes back.
 */
'use client'

import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Engine, GameError, newGame } from '../_lib/engine'
import { ClientNet, HostNet, type ClientStatus, type HostHandlers } from '../_lib/net'
import {
  deleteSavedGame,
  getDeviceId,
  getLastJoin,
  getName,
  getSavedGames,
  loadHostState,
  saveGame,
  saveHostState,
  setLastJoin,
  setName as storeName,
  type SavedGame,
} from '../_lib/storage'
import type { ClientMsg, GameState, PlayerView } from '../_lib/types'
import { CharacterSheet } from './CharacterSheet'
import { GameScreen } from './GameScreen'
import { Replay } from './Replay'
import { Btn, ClockContext, Modal, Notice } from './ui'

const randomCode = () => String(1000 + Math.floor(Math.random() * 9000))

function detectDev() {
  if (typeof window === 'undefined') return false
  const h = window.location.hostname
  return (
    h === 'localhost' || h === '127.0.0.1' || /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(h) ||
    new URLSearchParams(window.location.search).has('dev')
  )
}

function savedFromView(v: PlayerView): SavedGame | null {
  if (!v.final) return null
  return {
    code: v.code,
    savedAt: v.final.log[0]?.ts ?? Date.now(),
    winner: v.winner,
    reason: v.winReason,
    players: v.players.map((p, i) => ({ name: p.name, id: p.id, role: v.final!.roles[i], shownRole: v.final!.shownRoles[i], x: p.x, y: p.y })),
    log: v.final.log,
  }
}

type Mode =
  | { kind: 'menu' }
  | { kind: 'join' }
  | { kind: 'host'; code: string; resume: GameState | null }
  | { kind: 'play'; code: string }

export default function BotcApp() {
  const [mounted, setMounted] = useState(false)
  const [mode, setMode] = useState<Mode>({ kind: 'menu' })
  const [name, setName] = useState('')
  const [joinCode, setJoinCode] = useState('')
  const [replay, setReplay] = useState<SavedGame | null>(null)
  const [sheet, setSheet] = useState(false)
  const [games, setGames] = useState<SavedGame[]>([])
  const [needName, setNeedName] = useState(false)
  const isDev = useRef(false)

  useEffect(() => {
    setMounted(true)
    isDev.current = detectDev()
    setName(getName())
    setGames(getSavedGames())
    const j = new URLSearchParams(window.location.search).get('join')
    if (j && /^\d{4}$/.test(j)) {
      setJoinCode(j)
      // A refresh mid-game drops you straight back in.
      setMode(getLastJoin() === j && getName().trim() ? { kind: 'play', code: j } : { kind: 'join' })
    }
  }, [])

  const leave = useCallback(() => {
    setGames(getSavedGames())
    setMode({ kind: 'menu' })
  }, [])

  if (!mounted) return <div className="fixed inset-0 bg-stone-900" />

  if (replay) return <Replay game={replay} onClose={() => setReplay(null)} />

  if (mode.kind === 'host')
    return (
      <HostController
        key={mode.code}
        code={mode.code}
        resume={mode.resume}
        name={name}
        isDev={isDev.current}
        onCodeTaken={() => setMode({ kind: 'host', code: randomCode(), resume: null })}
        onLeave={leave}
        onReplay={setReplay}
      />
    )
  if (mode.kind === 'play')
    return <ClientController key={mode.code} code={mode.code} name={name} isDev={isDev.current} onLeave={leave} onReplay={setReplay} />

  const hostSaved = loadHostState()
  const resumable = hostSaved && hostSaved.phase !== 'over' ? hostSaved : null
  const lastJoin = getLastJoin()
  const requireName = (fn: () => void) => {
    if (!name.trim()) return setNeedName(true)
    storeName(name.trim())
    fn()
  }

  return (
    <div className="min-h-screen bg-stone-900 text-white flex flex-col items-center px-5 py-8">
      <div className="w-full max-w-sm flex flex-col items-center">
        <Link href="/" className="self-start text-sm text-stone-400 mb-6">← alexroginski.com</Link>
        <h1 className="!text-4xl !font-black !text-white !mb-1 text-center">BOTC Helper</h1>
        <p className="text-stone-400 text-center text-sm mb-8">Blood on the Clocktower · Trouble Brewing · no storyteller needed</p>

        <label className="w-full text-sm text-stone-300">
          Your name
          <input
            className={`block w-full mt-1 rounded-xl p-3 text-lg text-black ${needName ? 'ring-4 ring-red-500' : ''}`}
            value={name}
            maxLength={20}
            onChange={(e) => {
              setName(e.target.value)
              setNeedName(false)
            }}
            placeholder="e.g. Alex"
          />
        </label>
        {needName && <p className="text-red-400 text-sm mt-1 self-start">Please enter your name first.</p>}

        {mode.kind === 'menu' && (
          <div className="w-full flex flex-col gap-3 mt-6">
            <Btn big onClick={() => requireName(() => { saveHostState(null); setMode({ kind: 'host', code: randomCode(), resume: null }) })}>Host game</Btn>
            <Btn big kind="ghost" onClick={() => setMode({ kind: 'join' })}>Join game</Btn>
            {resumable && (
              <Btn kind="secondary" onClick={() => requireName(() => setMode({ kind: 'host', code: resumable.code, resume: resumable }))}>
                Resume hosting game {resumable.code}
              </Btn>
            )}
            {lastJoin && !resumable && (
              <Btn kind="secondary" onClick={() => requireName(() => setMode({ kind: 'play', code: lastJoin }))}>Rejoin game {lastJoin}</Btn>
            )}
          </div>
        )}

        {mode.kind === 'join' && (
          <div className="w-full mt-6">
            <label className="text-sm text-stone-300">
              4-digit game code
              <input
                className="block w-full mt-1 rounded-xl p-3 text-4xl tracking-[0.4em] text-center font-mono text-black"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="0000"
              />
            </label>
            <div className="flex gap-3 mt-4">
              <Btn kind="ghost" className="flex-1" onClick={() => setMode({ kind: 'menu' })}>Back</Btn>
              <Btn
                className="flex-[2]"
                disabled={joinCode.length !== 4}
                onClick={() => requireName(() => { setLastJoin(joinCode); setMode({ kind: 'play', code: joinCode }) })}
              >
                Join
              </Btn>
            </div>
          </div>
        )}

        <Btn kind="ghost" className="w-full mt-6" onClick={() => setSheet(true)}>📜 Character sheet</Btn>

        {games.length > 0 && (
          <div className="w-full mt-8">
            <h2 className="!text-base !font-bold !text-stone-300 !mb-2">Past games on this device</h2>
            <ul className="space-y-2">
              {games.map((g, i) => (
                <li key={`${g.code}-${g.savedAt}`} className="flex items-center gap-2 bg-white/10 rounded-lg px-3 py-2 text-sm">
                  <button className="flex-1 text-left" onClick={() => setReplay(g)}>
                    <b>Game {g.code}</b> · {new Date(g.savedAt).toLocaleDateString()} · {g.players.length} players ·{' '}
                    {g.winner ? (g.winner === 'good' ? 'Good won' : 'Evil won') : 'Ended'}
                  </button>
                  <button
                    className="text-stone-400 px-2"
                    aria-label="Delete saved game"
                    onClick={() => {
                      deleteSavedGame(i)
                      setGames(getSavedGames())
                    }}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {isDev.current && (
          <div className="w-full mt-8 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-100">
            <b>Local testing:</b> open this page in more tabs with <code>?p=2</code>, <code>?p=3</code>… on the end of the URL — each tab acts as a
            separate device. Or add 🤖 bots from the host’s lobby.
          </div>
        )}

        <div className="mt-10">
          <Notice dark />
        </div>
      </div>
      {sheet && <CharacterSheet onClose={() => setSheet(false)} />}
    </div>
  )
}

/* ------------------------------ host ------------------------------ */

function HostController({
  code,
  resume,
  name,
  isDev,
  onCodeTaken,
  onLeave,
  onReplay,
}: {
  code: string
  resume: GameState | null
  name: string
  isDev: boolean
  onCodeTaken: () => void
  onLeave: () => void
  onReplay: (g: SavedGame) => void
}) {
  const myId = useRef(getDeviceId()).current
  const engineRef = useRef<Engine | null>(null)
  if (!engineRef.current) {
    // ?fast speeds up every night timer 5× — only honoured during local testing.
    const fast = isDev && new URLSearchParams(window.location.search).has('fast')
    engineRef.current = new Engine(resume ?? newGame(code, myId, name.trim()), fast ? 0.2 : 1)
  }
  const engine = engineRef.current
  const netRef = useRef<HostNet | null>(null)
  const [view, setView] = useState<PlayerView>(() => engine.viewFor(myId))
  const [status, setStatus] = useState<ClientStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const lastSave = useRef(0)

  const broadcast = useCallback(() => {
    const s = engine.s
    setView(engine.viewFor(myId))
    const net = netRef.current
    if (net) for (const id of net.connectedIds()) net.send(id, { t: 'view', view: engine.viewFor(id) })
    const now = Date.now()
    if (s.phase === 'over') saveHostState(null)
    else if (now - lastSave.current > 1000) {
      lastSave.current = now
      saveHostState(s)
    }
  }, [engine, myId])

  useEffect(() => {
    let retry: ReturnType<typeof setTimeout> | null = null
    const handlers: HostHandlers = {
      onOpen: () => setStatus('connected'),
      onIdTaken: () => {
        if (!resume) onCodeTaken()
        else {
          setStatus('reconnecting')
          retry = setTimeout(() => {
            netRef.current?.close()
            const again = new HostNet(code, handlers)
            netRef.current = again
            void again.start()
          }, 4000)
        }
      },
      onMessage: (dev, msg) => {
        try {
          engine.handle(dev, msg)
        } catch (e) {
          if (e instanceof GameError) netRef.current?.send(dev, { t: 'error', message: e.message })
          else console.error(e)
        }
        broadcast()
      },
      onDisconnect: (dev) => {
        const i = engine.seatOf(dev)
        if (i != null) engine.s.players[i].connected = false
        broadcast()
      },
      onError: (m) => console.warn('PeerJS:', m),
    }
    const net = new HostNet(code, handlers)
    netRef.current = net
    void net.start()
    saveHostState(engine.s)
    const tick = setInterval(() => {
      if (engine.tick()) broadcast()
    }, 200)
    const keepAlive = setInterval(broadcast, 10000)
    return () => {
      clearInterval(tick)
      clearInterval(keepAlive)
      if (retry) clearTimeout(retry)
      netRef.current?.close()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code])

  const send = useCallback(
    (m: ClientMsg) => {
      try {
        engine.handle(myId, m)
      } catch (e) {
        if (e instanceof GameError) setError(e.message)
        else console.error(e)
      }
      broadcast()
    },
    [engine, myId, broadcast],
  )

  useSaveFinished(view)

  return (
    <ClockContext.Provider value={0}>
      <GameScreen
        view={view}
        send={send}
        status={status}
        isDev={isDev}
        onLeave={() => {
          if (engine.s.phase === 'over') saveHostState(null)
          onLeave()
        }}
        onReplay={() => {
          const g = savedFromView(view)
          if (g) onReplay(g)
        }}
      />
      {error && <ErrorModal message={error} onClose={() => setError(null)} />}
    </ClockContext.Provider>
  )
}

/* ------------------------------ player ------------------------------ */

function ClientController({
  code,
  name,
  isDev,
  onLeave,
  onReplay,
}: {
  code: string
  name: string
  isDev: boolean
  onLeave: () => void
  onReplay: (g: SavedGame) => void
}) {
  const [view, setView] = useState<PlayerView | null>(null)
  const [offset, setOffset] = useState(0)
  const [status, setStatus] = useState<ClientStatus>('connecting')
  const [error, setError] = useState<string | null>(null)
  const netRef = useRef<ClientNet | null>(null)

  useEffect(() => {
    const deviceId = getDeviceId()
    const net = new ClientNet(
      code,
      () => ({ t: 'hello', deviceId, name: name.trim() }),
      (m) => {
        if (m.t === 'view') {
          setOffset(m.view.serverNow - Date.now())
          setView(m.view)
        } else if (m.t === 'error') setError(m.message)
      },
      setStatus,
    )
    netRef.current = net
    void net.start()
    return () => net.close()
  }, [code, name])

  const send = useCallback((m: ClientMsg) => {
    if (!netRef.current?.send(m)) setError('Not connected to the host right now — try again in a moment.')
  }, [])

  useSaveFinished(view)

  if (!view)
    return (
      <div className="fixed inset-0 bg-stone-900 text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="text-2xl font-bold mb-2">Joining game {code}…</div>
        <div className="text-stone-400 mb-6">
          {error ?? (status === 'not-found' ? 'Can’t find that game. Check the code, and make sure the host has the game open.' : 'Connecting to the host…')}
        </div>
        <Btn kind="ghost" onClick={() => { setLastJoin(null); onLeave() }}>Back</Btn>
      </div>
    )

  return (
    <ClockContext.Provider value={offset}>
      <GameScreen
        view={view}
        send={send}
        status={status}
        isDev={isDev}
        onLeave={() => {
          if (view.phase === 'over' || view.phase === 'lobby') setLastJoin(null)
          onLeave()
        }}
        onReplay={() => {
          const g = savedFromView(view)
          if (g) onReplay(g)
        }}
      />
      {error && <ErrorModal message={error} onClose={() => setError(null)} />}
    </ClockContext.Provider>
  )
}

function useSaveFinished(view: PlayerView | null) {
  const saved = useRef(false)
  useEffect(() => {
    if (!view?.final || saved.current) return
    const g = savedFromView(view)
    if (g) {
      saveGame(g)
      saved.current = true
    }
  }, [view])
}

function ErrorModal({ message, onClose }: { message: string; onClose: () => void }) {
  return (
    <Modal onClose={onClose}>
      <p className="text-lg font-bold text-center">{message}</p>
      <Btn className="w-full mt-4" onClick={onClose}>OK</Btn>
    </Modal>
  )
}
