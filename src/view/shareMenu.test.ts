import { describe, expect, it, vi } from 'vitest';
import { shareItemsFor, type ShareMenu } from './shareMenu.ts';

const LABELS = { share: 'Share this board', invite: 'Share the invite' };

function menu(over: Partial<ShareMenu> = {}): ShareMenu {
  return {
    finished: false,
    inMatch: false,
    level: 'easy',
    labels: LABELS,
    onRematch: vi.fn(),
    onShare: vi.fn(),
    onLeaveMatch: vi.fn(),
    onStartMatch: vi.fn(),
    ...over,
  };
}

const ids = (state: Partial<ShareMenu>): string[] =>
  shareItemsFor(menu(state)).map((item) => item.id);

describe('the Share menu', () => {
  it('offers the board on your own, and the invite in a match (UX-3, UX-9)', () => {
    expect(ids({})).toStrictEqual(['share', 'start-match']);
    expect(ids({ inMatch: true })).toStrictEqual(['share', 'leave']);
  });

  it('names the link by what it does', () => {
    const [solo] = shareItemsFor(menu());
    expect(solo?.name).toBe(LABELS.share);

    const [inMatch] = shareItemsFor(menu({ inMatch: true }));
    expect(inMatch?.name).toBe(LABELS.invite);
  });

  it('drops the link once the board is over, and offers a rematch first (UX-17, UX-23)', () => {
    expect(ids({ finished: true })).toStrictEqual(['rematch', 'start-match']);
    expect(ids({ finished: true, inMatch: true })).toStrictEqual(['rematch', 'leave']);
  });

  it('offers nothing to share or rematch before a board is dealt', () => {
    expect(ids({ level: null })).toStrictEqual(['share']);
    expect(ids({ level: null, finished: true })).toStrictEqual([]);
  });

  it('rematches at the level on screen', () => {
    const rematch = vi.fn();

    shareItemsFor(menu({ finished: true, level: 'hard', onRematch: rematch }))
      .find((item) => item.id === 'rematch')
      ?.onSelect();

    expect(rematch).toHaveBeenCalledWith('hard');
  });

  it('starts a match at the level on screen', () => {
    const start = vi.fn();

    shareItemsFor(menu({ level: 'expert', onStartMatch: start }))
      .find((item) => item.id === 'start-match')
      ?.onSelect();

    expect(start).toHaveBeenCalledWith('expert');
  });
});
