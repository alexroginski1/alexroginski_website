# BOTC Helper

> This project is free and open source and can be found on GitHub. It is not affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a trademark of Steven Medway and The Pandemonium Institute.

A no-storyteller helper for **Blood on the Clocktower: Trouble Brewing**, served at `/botc`.
All BOTC code lives in this directory; its images live in [`public/botc/`](../../../public/botc/).

## How it works

- **No database.** The host's browser runs the automated storyteller ([`_lib/engine.ts`](_lib/engine.ts)) and is the only copy of the game.
  Players connect straight to the host over WebRTC using [PeerJS](https://github.com/peers/peerjs). PeerJS's free public broker only introduces the devices to each other.
- Each player gets a **filtered view** with only what they are allowed to know. The full game log reaches everyone's device **only when the game ends**, and is then saved in `localStorage` for the step-by-step replay.
- If the host refreshes, the game is saved in their `localStorage`. "Resume hosting" brings it back under the same code.

| File | Purpose |
| --- | --- |
| `_lib/roles.ts` | Trouble Brewing characters, base counts per player count |
| `_lib/engine.ts` | Setup, night order, abilities, drunk/poison logic, nominations, voting, win checks |
| `_lib/types.ts` | Game state, per-player views, messages |
| `_lib/net.ts` | PeerJS host/player connections |
| `_lib/storage.ts` | Device id, private notes, saved games (all `localStorage`) |
| `_lib/simulate.ts` | Headless all-bot simulation of the rules |
| `_components/*` | UI |

## Testing locally (no pushing to GitHub)

You need [Node.js 22](https://nodejs.org/) installed once.

```bash
npm install          # first time only
npm run dev          # then open http://localhost:3000/botc/
```

- **Several players on one computer:** open more tabs with `?p=2`, `?p=3`, … at the end of the URL (e.g. `http://localhost:3000/botc/?p=2`). Each tab acts as a separate device.
- **Bots:** on `localhost` the host's lobby has an **Add test bot** button. Bots take their night actions and vote at random, so you can play a 5+ player game alone.
- **Real phones on your Wi-Fi:** run `npm run dev:lan`, find your computer's local IP (`ipconfig` on Windows), and open `http://<that-ip>:3000/botc/` on each phone.
- **Rules simulation:** `npm run botc:sim` plays 300 random all-bot games and reports how each one ended. Pass a number to change the count: `npm run botc:sim -- 1000`.

## Credits

- Character icons, token, shroud and vote art: [bra1n/townsquare](https://github.com/bra1n/townsquare/tree/develop/src/assets) (GPL-3.0), originally © The Pandemonium Institute.
- "Community Created Content" badge: The Pandemonium Institute's public media library ([policy](https://bloodontheclocktower.com/pages/community-created-content-policy)).
- Rules: [Setup](https://wiki.bloodontheclocktower.com/Setup) and the official Trouble Brewing character sheet.
