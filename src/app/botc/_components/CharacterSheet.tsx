/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Full-screen Trouble Brewing character sheet, with the base character-type
 * counts per player count at the top. Text follows the official character
 * sheet (2021-10-27 Ben Finney, after designs © 2014–2021 Steven Medway and
 * The Pandemonium Institute). Icons from https://github.com/bra1n/townsquare
 */
'use client'

import { BASE_COUNTS, ROLES, TEAM_COLOR, TEAM_LABEL, iconSrc, rolesOfTeam, type Team } from '../_lib/roles'
import { Notice } from './ui'

const TEAMS: Team[] = ['townsfolk', 'outsider', 'minion', 'demon']

export function CharacterSheet({ onClose, playerCount }: { onClose: () => void; playerCount?: number }) {
  const counts = Object.entries(BASE_COUNTS)
  return (
    <div className="fixed inset-0 z-[90] overflow-auto" style={{ background: '#f5f1e8' }}>
      <div className="sticky z-10 flex justify-end p-3" style={{ top: 'env(safe-area-inset-top, 0px)' }}>
        <button onClick={onClose} className="bg-stone-900 text-white rounded-full w-11 h-11 text-xl shadow-lg" aria-label="Close character sheet">
          ✕
        </button>
      </div>
      <div className="max-w-3xl mx-auto px-4 pb-12 -mt-10 text-stone-900">
        <h2 className="text-3xl font-bold text-center italic text-red-900 mb-1">Trouble Brewing</h2>
        <p className="text-center text-sm text-stone-500 mb-4">Character sheet</p>

        <div className="overflow-x-auto mb-6">
          <table className="mx-auto text-center text-sm border-collapse">
            <tbody>
              <tr>
                <th className="px-2 py-1 text-left text-stone-500 font-normal">Players</th>
                {counts.map(([n]) => (
                  <th key={n} className={`px-2 py-1 ${Number(n) === playerCount ? 'bg-amber-200 rounded' : ''}`}>{n}</th>
                ))}
              </tr>
              {TEAMS.map((t, ti) => (
                <tr key={t} className="border-t border-stone-300">
                  <td className="px-2 py-1 text-left font-bold" style={{ color: TEAM_COLOR[t] }}>{TEAM_LABEL[t]}</td>
                  {counts.map(([n, c]) => (
                    <td key={n} className={`px-2 py-1 ${Number(n) === playerCount ? 'bg-amber-100' : ''}`}>{c[ti]}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-center text-xs text-stone-500 mt-1">The Baron adds 2 Outsiders (replacing 2 Townsfolk).</p>
        </div>

        {TEAMS.map((t) => (
          <section key={t} className="mb-5">
            <h3 className="text-center italic text-xl border-b border-stone-400 mb-2" style={{ color: TEAM_COLOR[t] }}>
              ◄ {TEAM_LABEL[t]} ►
            </h3>
            {rolesOfTeam(t).map((r) => (
              <div key={r} className="flex items-center gap-3 py-1.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={iconSrc(r)} alt="" className="w-12 h-12 shrink-0" />
                <div>
                  <span className="font-bold">{ROLES[r].name}</span>
                  <span className="text-stone-700"> — {ROLES[r].ability}</span>
                </div>
              </div>
            ))}
          </section>
        ))}
        <p className="text-right text-sm italic text-stone-600 mb-8">* Not the first night.</p>
        <Notice />
      </div>
    </div>
  )
}
