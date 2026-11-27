/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Peer-to-peer networking with PeerJS (https://github.com/peers/peerjs, MIT).
 * The host's browser is the hub: every player connects directly to it over
 * WebRTC. PeerJS's free public broker is used only to introduce devices to
 * each other — no game data is stored on any server.
 */

import type { DataConnection, Peer as PeerType } from 'peerjs'
import type { ClientMsg, HostMsg } from './types'

const PREFIX = 'alexroginski-botc-v1-'
export const peerIdFor = (code: string) => `${PREFIX}${code}`

async function loadPeer() {
  const mod = await import('peerjs')
  return mod.Peer
}

/* ------------------------------- host ------------------------------- */

export interface HostHandlers {
  onOpen: () => void
  onIdTaken: () => void
  onMessage: (deviceId: string, msg: ClientMsg) => void
  onDisconnect: (deviceId: string) => void
  onError: (message: string) => void
}

export class HostNet {
  private peer: PeerType | null = null
  private conns = new Map<string, DataConnection>()
  private closed = false

  constructor(private code: string, private h: HostHandlers) {}

  async start() {
    const Peer = await loadPeer()
    if (this.closed) return
    const peer = new Peer(peerIdFor(this.code), { debug: 0 })
    this.peer = peer
    peer.on('open', () => this.h.onOpen())
    peer.on('error', (e: { type?: string; message?: string }) => {
      if (e.type === 'unavailable-id') this.h.onIdTaken()
      else if (e.type !== 'peer-unavailable') this.h.onError(e.message ?? String(e.type))
    })
    peer.on('disconnected', () => {
      if (!this.closed) setTimeout(() => !this.closed && peer.reconnect(), 1500)
    })
    peer.on('connection', (conn) => {
      let deviceId: string | null = null
      conn.on('data', (raw) => {
        const msg = raw as ClientMsg
        if (!msg || typeof msg !== 'object') return
        if (msg.t === 'hello') {
          deviceId = String(msg.deviceId).slice(0, 64)
          const old = this.conns.get(deviceId)
          if (old && old !== conn) old.close()
          this.conns.set(deviceId, conn)
        }
        if (deviceId) this.h.onMessage(deviceId, msg)
      })
      conn.on('close', () => {
        if (deviceId && this.conns.get(deviceId) === conn) {
          this.conns.delete(deviceId)
          this.h.onDisconnect(deviceId)
        }
      })
    })
  }

  send(deviceId: string, msg: HostMsg) {
    const c = this.conns.get(deviceId)
    if (c?.open) c.send(msg)
  }

  connectedIds() {
    return [...this.conns.keys()]
  }

  close() {
    this.closed = true
    this.conns.forEach((c) => c.close())
    this.peer?.destroy()
  }
}

/* ------------------------------- client ------------------------------ */

export type ClientStatus = 'connecting' | 'connected' | 'reconnecting' | 'not-found'

export class ClientNet {
  private peer: PeerType | null = null
  private conn: DataConnection | null = null
  private closed = false
  private retryTimer: ReturnType<typeof setTimeout> | null = null
  private failures = 0

  constructor(
    private code: string,
    private hello: () => ClientMsg,
    private onMsg: (m: HostMsg) => void,
    private onStatus: (s: ClientStatus) => void,
  ) {}

  async start() {
    const Peer = await loadPeer()
    if (this.closed) return
    const peer = new Peer({ debug: 0 })
    this.peer = peer
    peer.on('open', () => this.connect())
    peer.on('error', (e: { type?: string }) => {
      if (e.type === 'peer-unavailable') {
        this.failures++
        this.onStatus(this.failures >= 2 ? 'not-found' : 'reconnecting')
        this.scheduleRetry(3000)
      } else if (e.type === 'network' || e.type === 'server-error' || e.type === 'socket-error' || e.type === 'socket-closed' || e.type === 'webrtc') {
        this.onStatus('reconnecting')
        this.scheduleRetry(3000)
      }
    })
    peer.on('disconnected', () => {
      if (!this.closed) setTimeout(() => !this.closed && peer.reconnect(), 1500)
    })
    document.addEventListener('visibilitychange', this.onVisible)
  }

  private onVisible = () => {
    if (document.visibilityState === 'visible' && !this.conn?.open) this.scheduleRetry(100)
  }

  private connect() {
    if (this.closed || !this.peer || this.peer.disconnected) return
    this.conn?.close()
    const conn = this.peer.connect(peerIdFor(this.code), { reliable: true })
    this.conn = conn
    conn.on('open', () => {
      this.failures = 0
      this.onStatus('connected')
      conn.send(this.hello())
    })
    conn.on('data', (d) => this.onMsg(d as HostMsg))
    conn.on('close', () => {
      if (this.conn !== conn || this.closed) return
      this.onStatus('reconnecting')
      this.scheduleRetry(2000)
    })
  }

  private scheduleRetry(ms: number) {
    if (this.closed) return
    if (this.retryTimer) clearTimeout(this.retryTimer)
    this.retryTimer = setTimeout(() => {
      if (this.peer?.disconnected) this.peer.reconnect()
      else this.connect()
    }, ms)
  }

  send(msg: ClientMsg) {
    if (this.conn?.open) {
      this.conn.send(msg)
      return true
    }
    return false
  }

  close() {
    this.closed = true
    if (this.retryTimer) clearTimeout(this.retryTimer)
    document.removeEventListener('visibilitychange', this.onVisible)
    this.conn?.close()
    this.peer?.destroy()
  }
}
