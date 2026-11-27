/*
 * BOTC Helper — part of alexroginski.com
 *
 * This project is free and open source and can be found on GitHub. It is not
 * affiliated with The Pandemonium Institute. "Blood on the Clocktower" is a
 * trademark of Steven Medway and The Pandemonium Institute.
 *
 * Trouble Brewing character data (the only script this app supports).
 * Ability text follows the official Trouble Brewing character sheet.
 * Night order follows the official Trouble Brewing night sheet, as also
 * implemented in bra1n/townsquare: https://github.com/bra1n/townsquare
 * Icons: https://github.com/bra1n/townsquare/tree/develop/src/assets/icons
 * Setup rules: https://wiki.bloodontheclocktower.com/Setup
 */

export type Team = 'townsfolk' | 'outsider' | 'minion' | 'demon'

export type RoleId =
  | 'washerwoman' | 'librarian' | 'investigator' | 'chef' | 'empath' | 'fortuneteller'
  | 'undertaker' | 'monk' | 'ravenkeeper' | 'virgin' | 'slayer' | 'soldier' | 'mayor'
  | 'butler' | 'drunk' | 'recluse' | 'saint'
  | 'poisoner' | 'spy' | 'scarletwoman' | 'baron'
  | 'imp'

export interface Role {
  id: RoleId
  name: string
  team: Team
  ability: string
}

export const ROLES: Record<RoleId, Role> = {
  washerwoman: { id: 'washerwoman', name: 'Washerwoman', team: 'townsfolk', ability: 'You start knowing that 1 of 2 players is a particular Townsfolk.' },
  librarian: { id: 'librarian', name: 'Librarian', team: 'townsfolk', ability: 'You start knowing that 1 of 2 players is a particular Outsider. (Or that zero are in play.)' },
  investigator: { id: 'investigator', name: 'Investigator', team: 'townsfolk', ability: 'You start knowing that 1 of 2 players is a particular Minion.' },
  chef: { id: 'chef', name: 'Chef', team: 'townsfolk', ability: 'You start knowing how many pairs of evil players there are.' },
  empath: { id: 'empath', name: 'Empath', team: 'townsfolk', ability: 'Each night, you learn how many of your 2 alive neighbours are evil.' },
  fortuneteller: { id: 'fortuneteller', name: 'Fortune Teller', team: 'townsfolk', ability: 'Each night, choose 2 players: you learn if either is a Demon. There is a good player that registers as a Demon to you.' },
  undertaker: { id: 'undertaker', name: 'Undertaker', team: 'townsfolk', ability: 'Each night*, you learn which character died by execution today.' },
  monk: { id: 'monk', name: 'Monk', team: 'townsfolk', ability: 'Each night*, choose a player (not yourself): they are safe from the Demon tonight.' },
  ravenkeeper: { id: 'ravenkeeper', name: 'Ravenkeeper', team: 'townsfolk', ability: 'If you die at night, you are woken to choose a player: you learn their character.' },
  virgin: { id: 'virgin', name: 'Virgin', team: 'townsfolk', ability: 'The 1st time you are nominated, if the nominator is a Townsfolk, they are executed immediately.' },
  slayer: { id: 'slayer', name: 'Slayer', team: 'townsfolk', ability: 'Once per game, during the day, publicly choose a player: if they are the Demon, they die.' },
  soldier: { id: 'soldier', name: 'Soldier', team: 'townsfolk', ability: 'You are safe from the Demon.' },
  mayor: { id: 'mayor', name: 'Mayor', team: 'townsfolk', ability: 'If only 3 players live & no execution occurs, your team wins. If you die at night, another player might die instead.' },
  butler: { id: 'butler', name: 'Butler', team: 'outsider', ability: 'Each night, choose a player (not yourself): tomorrow, you may only vote if they are voting too.' },
  drunk: { id: 'drunk', name: 'Drunk', team: 'outsider', ability: 'You do not know you are the Drunk. You think you are a Townsfolk character, but you are not.' },
  recluse: { id: 'recluse', name: 'Recluse', team: 'outsider', ability: 'You might register as evil & as a Minion or Demon, even if dead.' },
  saint: { id: 'saint', name: 'Saint', team: 'outsider', ability: 'If you die by execution, your team loses.' },
  poisoner: { id: 'poisoner', name: 'Poisoner', team: 'minion', ability: 'Each night, choose a player: they are poisoned tonight and tomorrow day.' },
  spy: { id: 'spy', name: 'Spy', team: 'minion', ability: 'Each night, you see the Grimoire. You might register as good & as a Townsfolk or Outsider, even if dead.' },
  scarletwoman: { id: 'scarletwoman', name: 'Scarlet Woman', team: 'minion', ability: 'If there are 5 or more players alive (Travellers don’t count) & the Demon dies, you become the Demon.' },
  baron: { id: 'baron', name: 'Baron', team: 'minion', ability: 'There are extra Outsiders in play. [+2 Outsiders]' },
  imp: { id: 'imp', name: 'Imp', team: 'demon', ability: 'Each night*, choose a player: they die. If you kill yourself this way, a Minion becomes the Imp.' },
}

export const ROLE_IDS = Object.keys(ROLES) as RoleId[]
export const rolesOfTeam = (team: Team): RoleId[] => ROLE_IDS.filter((r) => ROLES[r].team === team)
export const isGoodTeam = (team: Team) => team === 'townsfolk' || team === 'outsider'
export const isGoodRole = (r: RoleId) => isGoodTeam(ROLES[r].team)

export const iconSrc = (r: RoleId) => `/botc/icons/${r}.png`

export const TEAM_LABEL: Record<Team, string> = {
  townsfolk: 'Townsfolk',
  outsider: 'Outsiders',
  minion: 'Minions',
  demon: 'Demons',
}

export const TEAM_COLOR: Record<Team, string> = {
  townsfolk: '#1d4ed8',
  outsider: '#0e7490',
  minion: '#b91c1c',
  demon: '#7f1d1d',
}

/** Base character-type counts per player count: [townsfolk, outsiders, minions, demons]. */
export const BASE_COUNTS: Record<number, [number, number, number, number]> = {
  5: [3, 0, 1, 1],
  6: [3, 1, 1, 1],
  7: [5, 0, 1, 1],
  8: [5, 1, 1, 1],
  9: [5, 2, 1, 1],
  10: [7, 0, 2, 1],
  11: [7, 1, 2, 1],
  12: [7, 2, 2, 1],
  13: [9, 0, 3, 1],
  14: [9, 1, 3, 1],
  15: [9, 2, 3, 1],
}

export const MIN_PLAYERS = 5
export const MAX_PLAYERS = 15

/** The Imp is Trouble Brewing's only Demon, so the host can't turn it off. */
export const LOCKED_ROLES: RoleId[] = ['imp']

/** Characters the deal may use, given the host's list of turned-off characters. */
export const enabledRoles = (disabled: readonly RoleId[] = []): RoleId[] =>
  ROLE_IDS.filter((r) => LOCKED_ROLES.includes(r) || !disabled.includes(r))

/**
 * Why the selected characters can't fill a game of `n` players, or null if they can.
 * The Baron is only dealt when enough Outsiders are selected for its +2.
 */
export function rolePoolProblem(n: number, disabled: readonly RoleId[] = []): string | null {
  const base = BASE_COUNTS[n]
  if (!base) return null // player count is checked separately
  const [tf, os, mn] = base
  const pool = enabledRoles(disabled)
  const count = (t: Team) => pool.filter((r) => ROLES[r].team === t).length
  const tfN = count('townsfolk')
  const osN = count('outsider')
  const minions = pool.filter((r) => ROLES[r].team === 'minion')
  const nonBaron = minions.filter((r) => r !== 'baron')
  const baronOk = minions.includes('baron') && osN >= os + 2
  const s = (k: number) => (k === 1 ? '' : 's')
  if (nonBaron.length + (baronOk ? 1 : 0) < mn) {
    if (minions.length < mn) return `${n} players need ${mn} Minion${s(mn)}, but only ${minions.length} ${minions.length === 1 ? 'is' : 'are'} selected.`
    return `The Baron needs ${os + 2} Outsiders with ${n} players, but only ${osN} ${osN === 1 ? 'is' : 'are'} selected.`
  }
  const baronForced = nonBaron.length < mn
  const needTf = baronForced ? tf - 2 : tf
  const needOs = baronForced ? os + 2 : os
  if (tfN < needTf) return `${n} players need ${needTf} Townsfolk, but only ${tfN} ${tfN === 1 ? 'is' : 'are'} selected.`
  if (osN < needOs) return `${n} players need ${needOs} Outsider${s(needOs)}, but only ${osN} ${osN === 1 ? 'is' : 'are'} selected.`
  return null
}
