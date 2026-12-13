import { describe, expect, it } from 'vitest';
import { e2ePorts } from './ports.ts';

describe('e2ePorts', () => {
  it('derives a pair from the checkout, the same every time', () => {
    expect(e2ePorts('/home/user/sweeple', undefined)).toEqual({ site: 4598, relay: 4599 });
  });

  it('gives two worktrees different pairs, so they can run at once', () => {
    expect(e2ePorts('/home/user/sweeple-2', undefined)).toEqual({ site: 4360, relay: 4361 });
  });

  it('takes the pinned port when one is given', () => {
    expect(e2ePorts('/anywhere', '9100')).toEqual({ site: 9100, relay: 9101 });
  });

  it('never pairs two checkouts across the boundary of another checkout’s pair', () => {
    // A property of the derivation over many checkouts rather than one case: every derived
    // site port is even, so no checkout's site port is another's relay port.
    const sites = Array.from(
      { length: 50 },
      (_, index) => e2ePorts(`/tmp/checkout-${index}`, undefined).site,
    );

    expect(sites.filter((port) => port % 2 !== 0)).toEqual([]);
  });
});
