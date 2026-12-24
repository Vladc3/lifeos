// NAS-02: which cards are on Today, in what order and in which column.
export const CARDS = [
  "habits",
  "journal",
  "calendar",
  "tasks",
  "money",
  "goal",
] as const;
export type CardId = (typeof CARDS)[number];

export interface CardPlace {
  id: CardId;
  side: boolean; // the right column; all of the left one come first
  shown: boolean;
}

export const DEFAULT_LAYOUT: CardPlace[] = CARDS.map((id) => ({
  id,
  side: id !== "habits" && id !== "journal",
  shown: true,
}));

function parsed(saved: string | null): unknown {
  try {
    return JSON.parse(saved ?? "");
  } catch {
    return null;
  }
}

/** settings.today_cards: whatever is there, every card comes out exactly once. */
export function parseLayout(saved: string | null): CardPlace[] {
  const value = parsed(saved);
  const rows = (
    Array.isArray(value) ? value : []
  ) as (Partial<CardPlace> | null)[];
  const known = rows.flatMap((row, i) => {
    const id = CARDS.find((card) => card === row?.id);
    return id && rows.findIndex((r) => r?.id === id) === i
      ? [{ id, side: row?.side === true, shown: row?.shown !== false }]
      : [];
  });
  const all = [
    ...known,
    ...DEFAULT_LAYOUT.filter((card) => !known.some((k) => k.id === card.id)),
  ];
  return [...all.filter((c) => !c.side), ...all.filter((c) => c.side)];
}

/** One step up or down; from the edge of a column it goes to the other one. */
export function moveCard(
  layout: CardPlace[],
  id: CardId,
  step: -1 | 1,
): CardPlace[] {
  const from = layout.findIndex((c) => c.id === id);
  const card = layout[from];
  const neighbour = layout[from + step];
  const next = [...layout];
  if (neighbour?.side === card.side) {
    next[from] = neighbour;
    next[from + step] = card;
  } else if (card.side === step < 0) {
    next[from] = { ...card, side: !card.side };
  }
  return next;
}
