// Deals words at random and remembers them between games, so nothing repeats
// until every word in the chosen categories has been seen.

export class Deck {
  constructor(categories, storage, key) {
    this.cards = categories.flatMap((c) => c.words.map((text) => ({ text, category: c.name })));
    this.storage = storage;
    this.key = key;
    this.seen = new Set();
    try {
      this.seen = new Set(JSON.parse(storage?.getItem(this.key) ?? '[]'));
    } catch {
      // Private browsing or damaged data: start with nothing seen.
    }
  }

  /** categories: a Set of the names to deal from. */
  draw(categories) {
    const cards = this.cards.filter((c) => categories.has(c.category));
    let left = cards.filter((c) => !this.seen.has(c.text));
    if (!left.length) {
      for (const c of cards) this.seen.delete(c.text);
      left = cards.length > 1 ? cards.filter((c) => c !== this.last) : cards;
    }
    const card = left[Math.floor(Math.random() * left.length)];
    this.last = card;
    this.seen.add(card.text);
    try {
      this.storage?.setItem(this.key, JSON.stringify([...this.seen]));
    } catch {
      // Storage full or blocked: words may repeat in a later game.
    }
    return card;
  }
}
