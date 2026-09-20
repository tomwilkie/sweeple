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

  it('drops the link once the board is over, on your own and in a match (UX-23)', () => {
    expect(ids({ finished: true })).toStrictEqual(['rematch', 'start-match']);
    expect(ids({ finished: true, inMatch: true })).toStrictEqual(['rematch', 'leave']);
  });

  it('offers a rematch only after the board is over, and first (UX-17)', () => {
    expect(ids({})).not.toContain('rematch');
    expect(ids({ finished: true })[0]).toBe('rematch');
  });

  it('offers nothing to share or rematch before a board is dealt', () => {
    expect(ids({ level: null })).toStrictEqual(['share']);
    expect(ids({ level: null, finished: true })).toStrictEqual([]);
  });

  it('rematches and starts a match at the level on screen', () => {
    const rematch = vi.fn();
    const start = vi.fn();

    const items = shareItemsFor(menu({ finished: true, level: 'hard', onRematch: rematch }));
    items.find((item) => item.id === 'rematch')?.onSelect();
    expect(rematch).toHaveBeenCalledWith('hard');

    const fresh = shareItemsFor(menu({ level: 'expert', onStartMatch: start }));
    fresh.find((item) => item.id === 'start-match')?.onSelect();
    expect(start).toHaveBeenCalledWith('expert');
  });
});
