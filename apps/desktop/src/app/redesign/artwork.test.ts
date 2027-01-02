// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { $shellChoice } from '@/store/shell-variant'

import {
  $artworkChoice,
  $paintedArtwork,
  appearanceArtBucket,
  type Artwork,
  ARTWORK_CHOICE_KEY,
  ARTWORK_KEY,
  artworkForLaunch,
  artworkForMode,
  type ArtworkMode,
  artworksFor,
  chooseArtwork,
  installArtworkAttributes,
  nextArtwork,
  setArtworkShown
} from './artwork'

function launches(mode: ArtworkMode, count: number): Artwork[] {
  let stored: unknown = null
  const seen: Artwork[] = []

  for (let index = 0; index < count; index += 1) {
    const launch = artworkForLaunch(stored, `launch-${index}`, mode)

    seen.push(launch.artwork)
    stored = JSON.parse(JSON.stringify(launch))
  }

  return seen
}

describe('the launch rotation', () => {
  it('alternates the two picker artworks (throne, infinity), then starts over', () => {
    expect(launches('dark', 5)).toEqual(['throne', 'infinity', 'throne', 'infinity', 'throne'])
    expect(launches('dark', 3)).toEqual(['throne', 'infinity', 'throne'])
  })

  it('alternates the same two artworks in light', () => {
    expect(launches('light', 4)).toEqual(['throne', 'infinity', 'throne', 'infinity'])
  })

  it('never paints the same artwork on two launches in a row, even across a theme change', () => {
    let stored: unknown = null
    let previous: Artwork | null = null

    for (let index = 0; index < 12; index += 1) {
      const launch = artworkForLaunch(stored, `launch-${index}`, index % 3 === 0 ? 'light' : 'dark')

      expect(launch.artwork).not.toBe(previous)
      previous = launch.artwork
      stored = launch
    }
  })

  it('keeps the pick for every window of one launch', () => {
    const first = artworkForLaunch({ launch: 'old', artwork: 'angel' }, 'now', 'dark')

    // A legacy (non-picker) pick advances onto the picker cycle: throne first.
    expect(first.artwork).toBe('throne')
    expect(artworkForLaunch(first, 'now', 'dark')).toEqual(first)
  })

  it('starts the cycle over from an unreadable record', () => {
    expect(artworkForLaunch({ launch: 'old', artwork: 'retired' }, 'now', 'dark').artwork).toBe('throne')
    expect(artworkForLaunch('garbage', 'now', 'light').artwork).toBe('throne')
  })

  it('paints a picker artwork by name in both themes; legacy picks map onto the picker cycle', () => {
    expect(artworkForMode('throne', 'light')).toBe('throne')
    expect(artworkForMode('throne', 'dark')).toBe('throne')
    expect(artworkForMode('infinity', 'light')).toBe('infinity')
    expect(artworkForMode('infinity', 'dark')).toBe('infinity')
    expect(artworkForMode('vanilla', 'light')).toBe('throne')
    expect(artworkForMode('ascend', 'light')).toBe('throne')
    expect(artworkForMode('wing', 'light')).toBe('throne')
    expect(artworkForMode('angel', 'dark')).toBe('throne')
    expect(artworkForMode('karborn', 'dark')).toBe('throne')
    expect(nextArtwork('karborn', 'dark')).toBe('throne')
    expect(nextArtwork('throne', 'dark')).toBe('infinity')
    expect(nextArtwork('infinity', 'dark')).toBe('throne')
  })
})

describe('installArtworkAttributes', () => {
  let root: HTMLElement

  let dispose = () => {}

  beforeEach(() => {
    root = document.createElement('html')
    localStorage.clear()
    localStorage.setItem('hermes-boot-color-scheme', 'dark')
    // Rotation tests explicitly opt into launch rotation (null); fresh installs default to NO_ARTWORK.
    $artworkChoice.set(null)
  })

  afterEach(() => {
    dispose()
    $shellChoice.set(null)
    $artworkChoice.set('none')
    localStorage.clear()
  })

  it('defaults to the infinity artwork on a fresh install without touching the rotation', async () => {
    vi.resetModules()
    const fresh = await import('./artwork')
    const { $shellChoice: freshShell } = await import('@/store/shell-variant')
    freshShell.set(true)
    const disposeFresh = fresh.installArtworkAttributes(root)

    expect(fresh.$artworkChoice.get()).toBe('infinity')
    expect(root.dataset.artworkDark).toBe('infinity')
    expect(root.dataset.artworkLight).toBe('infinity')
    expect(localStorage.getItem(ARTWORK_KEY)).toBeNull()
    disposeFresh()
    freshShell.set(null)
  })

  it('names the launch artwork for both themes before the first paint, and records the launch', () => {
    localStorage.setItem(ARTWORK_KEY, JSON.stringify({ launch: 'previous-launch', artwork: 'wing' }))
    dispose = installArtworkAttributes(root)

    // The legacy wing pick advances onto the picker cycle: throne, both themes.
    expect(root.dataset.artworkDark).toBe('throne')
    expect(root.dataset.artworkLight).toBe('throne')
    expect(JSON.parse(localStorage.getItem(ARTWORK_KEY) ?? 'null')).toMatchObject({ artwork: 'throne' })
  })

  it('gives a second window of the same launch the same artwork', () => {
    dispose = installArtworkAttributes(root)
    const first = root.dataset.artworkDark
    const second = document.createElement('html')
    const disposeSecond = installArtworkAttributes(second)

    expect(second.dataset.artworkDark).toBe(first)
    disposeSecond()
  })

  it('advances in the theme the window opens in', () => {
    localStorage.setItem('hermes-boot-color-scheme', 'light')
    localStorage.setItem(ARTWORK_KEY, JSON.stringify({ launch: 'previous-launch', artwork: 'vanilla' }))
    dispose = installArtworkAttributes(root)

    expect(root.dataset.artworkLight).toBe('throne')
  })

  it('leaves classic windows without artwork and without touching the rotation', () => {
    $shellChoice.set(false)
    dispose = installArtworkAttributes(root)

    expect(root.dataset.artworkDark).toBeUndefined()
    expect(localStorage.getItem(ARTWORK_KEY)).toBeNull()

    $shellChoice.set(true)
    expect(root.dataset.artworkDark).toBe('throne')
    $shellChoice.set(false)
    expect(root.dataset.artworkDark).toBeUndefined()
  })

  it('paints a chosen artwork at once, in both themes, and keeps the choice', () => {
    dispose = installArtworkAttributes(root)
    chooseArtwork('karborn')

    // A legacy pick maps onto the picker cycle in both themes (throne first).
    expect(root.dataset.artworkDark).toBe('throne')
    expect(root.dataset.artworkLight).toBe('throne')
    expect($paintedArtwork.get()).toEqual({ dark: 'throne', light: 'throne' })
    expect(localStorage.getItem(ARTWORK_CHOICE_KEY)).toBe('karborn')
  })

  it('beats the rotation on every later launch, which it leaves where it was', async () => {
    localStorage.setItem(ARTWORK_KEY, JSON.stringify({ launch: 'previous-launch', artwork: 'wing' }))
    localStorage.setItem(ARTWORK_CHOICE_KEY, 'ascend')
    vi.resetModules()
    const fresh = await import('./artwork')
    const { $shellChoice: freshShell } = await import('@/store/shell-variant')
    freshShell.set(true)
    const disposeFresh = fresh.installArtworkAttributes(root)

    // The stored legacy pick paints its picker-cycle successor: throne.
    expect(root.dataset.artworkDark).toBe('throne')
    expect(root.dataset.artworkLight).toBe('throne')
    expect(JSON.parse(localStorage.getItem(ARTWORK_KEY) ?? 'null')).toEqual({
      launch: 'previous-launch',
      artwork: 'wing'
    })
    disposeFresh()
    freshShell.set(null)
  })

  it('paints no artwork when it is turned off, in both themes, without spending a launch pick', () => {
    $artworkChoice.set('none')
    dispose = installArtworkAttributes(root)

    expect(root.dataset.artworkDark).toBe('none')
    expect(root.dataset.artworkLight).toBe('none')
    expect($paintedArtwork.get()).toEqual({ dark: 'none', light: 'none' })
    expect(localStorage.getItem(ARTWORK_KEY)).toBeNull()
  })

  it('turns the artwork off and back on: on again, the launches rotate and survive reload', async () => {
    dispose = installArtworkAttributes(root)
    const launchPick = root.dataset.artworkDark

    setArtworkShown(false)
    expect(root.dataset.artworkDark).toBe('none')
    expect(localStorage.getItem(ARTWORK_CHOICE_KEY)).toBe('none')

    setArtworkShown(true)
    expect(root.dataset.artworkDark).toBe(launchPick)
    expect(localStorage.getItem(ARTWORK_CHOICE_KEY)).toBe('rotate')

    // Simulate reload: rotating preference must survive instead of snapping back to 'none'.
    vi.resetModules()
    const fresh = await import('./artwork')
    const { $shellChoice: freshShell } = await import('@/store/shell-variant')
    freshShell.set(true)
    const disposeFresh = fresh.installArtworkAttributes(root)

    expect(fresh.$artworkChoice.get()).toBe('rotate')
    expect(root.dataset.artworkDark).not.toBe('none')
    disposeFresh()
    freshShell.set(null)
  })
  // The "none" choice no longer exists: a stored no-background (or any unknown
  // value) migrates onto the default infinity artwork.
  it('reads a stored no-background or unknown choice as the infinity artwork', async () => {
    localStorage.setItem(ARTWORK_CHOICE_KEY, 'none')
    vi.resetModules()
    const fresh = await import('./artwork')
    const { $shellChoice: freshShell } = await import('@/store/shell-variant')
    freshShell.set(true)
    const disposeFresh = fresh.installArtworkAttributes(root)

    expect(fresh.$artworkChoice.get()).toBe('infinity')
    expect(root.dataset.artworkDark).toBe('infinity')
    disposeFresh()
    freshShell.set(null)

    localStorage.setItem(ARTWORK_CHOICE_KEY, 'no-such-artwork')
    vi.resetModules()
    const fresh2 = await import('./artwork')
    const { $shellChoice: freshShell2 } = await import('@/store/shell-variant')
    freshShell2.set(true)
    const disposeFresh2 = fresh2.installArtworkAttributes(root)

    expect(fresh2.$artworkChoice.get()).toBe('infinity')
    expect(root.dataset.artworkDark).toBe('infinity')
    disposeFresh2()
    freshShell2.set(null)
  })
})

describe('appearanceArtBucket', () => {
  it('reads the rotating default (and a missing choice) as the default artwork', () => {
    expect(appearanceArtBucket('rotate')).toBe('appearance_art_default')
    expect(appearanceArtBucket(null)).toBe('appearance_art_default')
    expect(appearanceArtBucket(undefined)).toBe('appearance_art_default')
  })

  it('separates a chosen artwork from no artwork at all', () => {
    expect(appearanceArtBucket('ascend')).toBe('appearance_art_custom')
    expect(appearanceArtBucket('throne')).toBe('appearance_art_custom')
    expect(appearanceArtBucket('none')).toBe('appearance_art_none')
  })
})

describe('artworksFor', () => {
  it('offers only the two picker backgrounds, in both modes', () => {
    expect(artworksFor('dark')).toEqual(['throne', 'infinity'])
    expect(artworksFor('light')).toEqual(['throne', 'infinity'])
  })
})
