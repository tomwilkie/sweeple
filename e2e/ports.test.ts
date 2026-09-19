import { describe, expect, it } from 'vitest';
import { e2ePorts } from './ports.ts';

describe('e2ePorts', () => {
  it('gives one checkout the same pair every time', () => {
    expect(e2ePorts('/home/user/sweeple', undefined)).toEqual(
      e2ePorts('/home/user/sweeple', undefined),
    );
  });

  it('gives two worktrees different pairs, so they can run at once', () => {
    expect(e2ePorts('/home/user/sweeple', undefined).site).not.toBe(
      e2ePorts('/home/user/sweeple-2', undefined).site,
    );
  });

  it('keeps the relay port clear of the site port', () => {
    const { site, relay } = e2ePorts('/anywhere', undefined);
    expect(relay).toBe(site + 1);
  });

  it('takes the pinned port when one is given', () => {
    expect(e2ePorts('/anywhere', '9100')).toEqual({ site: 9100, relay: 9101 });
  });

  it('never pairs two checkouts across the boundary of another checkout’s pair', () => {
    const sites = new Set<number>();
    for (let index = 0; index < 50; index += 1) {
      sites.add(e2ePorts(`/tmp/checkout-${index}`, undefined).site);
    }
    // Every derived site port is even, so no checkout's site port is another's relay port.
    expect([...sites].every((port) => port % 2 === 0)).toBe(true);
  });
});
