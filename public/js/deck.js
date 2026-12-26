// Deals words at random and remembers them between games, so nothing repeats
// until the whole list has been seen.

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

  draw() {
    let left = this.cards.filter((c) => !this.seen.has(c.text));
    if (!left.length) {
      const last = this.last;
      this.seen.clear();
      left = this.cards.filter((c) => c !== last);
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
