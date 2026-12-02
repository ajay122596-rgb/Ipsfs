import { create } from 'zustand'

/**
 * Tiny shared store so the hero + header can show live "online members"
 * that the chat panel already tracks (it heartbeats presence every second).
 */
interface HubState {
  online: string[]
  setOnline: (names: string[]) => void
}

function sameList(a: string[], b: string[]): boolean {
  return a.length === b.length && a.join('\u0000') === b.join('\u0000')
}

export const useHubStore = create<HubState>((set) => ({
  online: [],
  setOnline: (names) =>
    set((state) =>
      sameList(state.online, names) ? state : { online: names }
    ),
}))
