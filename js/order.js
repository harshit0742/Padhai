/* ---------- order: moving things in a list, for drag to reorder and the arrow keys (pure, no DOM) ---------- */

/**
 * Move the item with `id` into the place of the item with `targetId`, as v1 did: dragged down,
 * it lands just after the target; dragged up, just before it. Changes `list` in place.
 * Returns true if anything moved.
 */
export const moveTo = (list, id, targetId) => {
  const from = list.findIndex(item => item.id === id);
  const to = list.findIndex(item => item.id === targetId);
  if (from < 0 || to < 0 || from === to) return false;
  const [item] = list.splice(from, 1);
  list.splice(to, 0, item);
  return true;
};

/** The id one step up (-1) or down (+1) from `id` in a list of ids as shown, or null at either end. */
export const neighbour = (ids, id, step) => {
  const index = ids.indexOf(id);
  if (index < 0) return null;
  return ids[index + step] ?? null;
};

/**
 * Tasks have no single list: each tab shows its own sorted selection. After a move inside
 * one list, the tasks shown there are numbered 1, 2, 3 in their new order, and keep it.
 * Returns { [taskId]: order } for the tasks in `shownIds`.
 */
export const taskOrder = (shownIds, id, targetId) => {
  const ids = shownIds.map(item => ({ id: item }));
  moveTo(ids, id, targetId);
  return Object.fromEntries(ids.map((item, index) => [item.id, index + 1]));
};

/** A saved order: a whole number from 1, or null for "not arranged by hand". */
export const readOrder = value => (Number.isInteger(value) && value > 0 && value < 1e6 ? value : null);
