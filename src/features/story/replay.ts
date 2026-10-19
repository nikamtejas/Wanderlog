/** How long each stop stays on screen while playing. */
export const STOP_MS = 5000;

export type ReplayState = {
  /** 0…count-1 = a stop; count = the end card. */
  index: number;
  playing: boolean;
  count: number;
};

export type ReplayAction =
  | { type: 'next' }
  | { type: 'previous' }
  | { type: 'toggle' }
  | { type: 'pause' }
  | { type: 'restart' }
  | { type: 'goTo'; index: number };

export const initialReplay = (count: number): ReplayState => ({
  index: 0,
  playing: count > 0,
  count,
});

export const isEndCard = (state: ReplayState) => state.index >= state.count;

/** Replay player rules: play/pause, step forward/back, stop on the end card. */
export function replayReducer(state: ReplayState, action: ReplayAction): ReplayState {
  const clamp = (index: number) => Math.min(Math.max(index, 0), state.count);
  switch (action.type) {
    case 'next': {
      const index = clamp(state.index + 1);
      // Reaching the end card stops playback.
      return { ...state, index, playing: state.playing && index < state.count };
    }
    case 'previous':
      return { ...state, index: clamp(state.index - 1) };
    case 'goTo':
      return { ...state, index: clamp(action.index) };
    case 'toggle':
      // Play from the end card starts over.
      return isEndCard(state)
        ? { ...state, index: 0, playing: state.count > 0 }
        : { ...state, playing: !state.playing };
    case 'pause':
      return { ...state, playing: false };
    case 'restart':
      return initialReplay(state.count);
  }
}
