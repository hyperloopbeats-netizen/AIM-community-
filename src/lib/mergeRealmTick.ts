import type { PlayerRealm } from '../shared/realmTypes.ts';

export /**
 * Applies a 2 s city tick. Own and viewed cities arrive without their log (and usually without
 * history), so those are kept from what we had. Other cities arrive as summaries, which never
 * replace a full copy of the city we're looking at. Unchanged cities keep their object identity.
 */
function mergeRealmTick(
  prev: PlayerRealm[],
  own: PlayerRealm | null,
  viewed: PlayerRealm | null,
  summaries: PlayerRealm[],
  order: string[] | null,
  viewingId: string,
  ownId: string
): PlayerRealm[] {
  const byId = new Map(prev.map((r) => [r.ownerId, r] as const));
  const next = new Map(byId);
  const mergeFull = (incoming: PlayerRealm) => {
    const old = byId.get(incoming.ownerId);
    next.set(incoming.ownerId, {
      ...incoming,
      log: incoming.log ?? old?.log ?? [],
      economy: {
        ...incoming.economy,
        history: incoming.economy.history ?? old?.economy.history ?? [],
      },
    });
  };
  if (own) mergeFull(own);
  if (viewed) mergeFull(viewed);
  for (const summary of summaries) {
    const old = byId.get(summary.ownerId);
    if (old && !old.isSummary && (summary.ownerId === viewingId || summary.ownerId === ownId)) continue;
    next.set(summary.ownerId, summary);
  }
  const ids = order ?? Array.from(next.keys());
  const list: PlayerRealm[] = [];
  for (const id of ids) {
    const r = next.get(id);
    if (r) list.push(r);
  }
  return list.length > 0 ? list : prev;
}
