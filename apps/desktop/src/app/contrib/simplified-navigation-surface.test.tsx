import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { group, split } from '@/components/pane-shell/tree/model'
import {
  $hiddenStripTabs,
  $hiddenTreePanes,
  $layoutTree,
  noteActiveTreeGroup,
  setTreePaneHidden
} from '@/components/pane-shell/tree/store'
import { $routeCollapsedPanes } from '@/components/pane-shell/tree/store-route-collapse'
import { RootTooltipProvider } from '@/components/ui/tooltip'
import { $sidebarOpen, setSidebarOpen } from '@/store/layout'
import { $shellChoice } from '@/store/shell-variant'
import type * as WindowsStore from '@/store/windows'

import { SimplifiedNavigationSurface } from './simplified-navigation-surface'

const isAuxiliaryWindow = vi.hoisted(() => vi.fn(() => false))

vi.mock('@/store/windows', async importOriginal => ({
  ...(await importOriginal<typeof WindowsStore>()),
  isAuxiliaryWindow
}))

function Surface() {
  const navigate = useNavigate()

  return (
    <SimplifiedNavigationSurface
      onNavigate={item => {
        if (item.route) {
          navigate(item.route)
        }
      }}
    />
  )
}

function mount(route = '/') {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <RootTooltipProvider>
        <Surface />
      </RootTooltipProvider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  isAuxiliaryWindow.mockReturnValue(false)
  $shellChoice.set(true)
  $hiddenStripTabs.set(new Set())
  $hiddenTreePanes.set(new Set())
  $routeCollapsedPanes.set(new Set())
  $layoutTree.set(null)
  noteActiveTreeGroup(null)
  setSidebarOpen(true)
})

afterEach(() => {
  cleanup()
  $shellChoice.set(false)
  $hiddenStripTabs.set(new Set())
  $hiddenTreePanes.set(new Set())
  $routeCollapsedPanes.set(new Set())
  $layoutTree.set(null)
  noteActiveTreeGroup(null)
  setSidebarOpen(true)
})

it('keeps global navigation while the sidebar is closed, and picking Chats from a page leaves it folded', () => {
  mount()
  act(() => setSidebarOpen(false))
  expect(screen.getByRole('navigation', { name: 'OPEN-VERSE' })).toBeTruthy()
  // A destination with no panel leaves the folded sidebar alone.
  fireEvent.click(screen.getByRole('button', { name: 'OPEN-VERSE Market' }))
  expect($routeCollapsedPanes.get().has('sessions')).toBe(true)
  expect($sidebarOpen.get()).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'Chats' }))
  // Back on Chats the route stops collapsing the pane; the user's own fold still stands.
  expect($routeCollapsedPanes.get().has('sessions')).toBe(false)
  expect($sidebarOpen.get()).toBe(false)
})

it('renders no global navigation rail in a popped-out chat or subagent watch window', () => {
  isAuxiliaryWindow.mockReturnValue(true)

  mount()

  expect(screen.queryByRole('navigation', { name: 'OPEN-VERSE' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'OPEN-VERSE Market' })).toBeNull()
})

it('hides the sessions pane in portal (chats live in the rail) and collapses it on global pages', () => {
  mount('/capabilities')
  expect($routeCollapsedPanes.get().has('sessions')).toBe(true)
  // Single-sidebar layout: the separate pane is hidden in portal at every
  // width except compact, where it becomes the overlay sheet.
  expect($hiddenTreePanes.get().has('sessions')).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Chats' }))
  expect($routeCollapsedPanes.get().has('sessions')).toBe(false)
  expect($hiddenTreePanes.get().has('sessions')).toBe(true)
  expect($sidebarOpen.get()).toBe(true)
})

// Each shell keeps its own arrangement (lib/layout-persistence.ts): a tab hidden in classic is
// classic's, the redesign never inherits it, and switching back hands it back untouched.
it('restores classic page visibility when v2 is disabled while preserving explicit tab hides', () => {
  mount('/capabilities')
  // Portal: the separate sessions pane is hidden (chats live in the rail).
  expect($hiddenTreePanes.get().has('sessions')).toBe(true)
  act(() => $shellChoice.set(false))
  expect(screen.queryByRole('navigation')).toBeNull()
  expect($routeCollapsedPanes.get().has('sessions')).toBe(false)
  // Unmounting the portal surface hands the pane back to classic.
  expect($hiddenTreePanes.get().has('sessions')).toBe(false)
  act(() => $hiddenStripTabs.set(new Set(['sessions'])))
  act(() => $shellChoice.set(true))
  fireEvent.click(screen.getByRole('button', { name: 'Chats' }))
  expect($hiddenTreePanes.get().has('sessions')).toBe(true)
  act(() => $shellChoice.set(false))
  // The explicit tab hide is preserved untouched across shells.
  expect($hiddenStripTabs.get().has('sessions')).toBe(true)
})

it('shows sessions for a focused chat tile even with a global page in the workspace', () => {
  $layoutTree.set(
    split('row', [
      group(['workspace'], { id: 'workspace-group' }),
      group(['session-tile:chat-one'], { id: 'chat-group' })
    ])
  )
  noteActiveTreeGroup('workspace-group')
  mount('/capabilities')
  expect($routeCollapsedPanes.get().has('sessions')).toBe(true)
  act(() => noteActiveTreeGroup('chat-group'))
  expect($routeCollapsedPanes.get().has('sessions')).toBe(false)
  act(() => noteActiveTreeGroup('workspace-group'))
  expect($routeCollapsedPanes.get().has('sessions')).toBe(true)
})
