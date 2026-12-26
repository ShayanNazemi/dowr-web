// The round table: seats on a ring that turns so the phone holder is always
// at the bottom, nearest whoever is reading the screen.

const RING = 2 * Math.PI * 45;

export class Table {
  constructor(root) {
    this.root = root;
    root.insertAdjacentHTML('afterbegin', `
      <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="45" style="stroke-width:1.6"/>
        <circle class="left" cx="50" cy="50" r="45" style="stroke-width:1.6" stroke-dasharray="${RING}" stroke-dashoffset="${RING}"/>
      </svg>`);
    this.left = root.querySelector('.left');
    this.seats = [];
    this.turned = 0;
  }

  /** seats: [{ color, text, out }] clockwise. onPick makes them buttons. */
  setSeats(seats, onPick) {
    for (const el of this.seats) el.remove();
    this.seats = seats.map(({ color, text = '', out }, i) => {
      const el = document.createElement(onPick ? 'button' : 'span');
      el.className = 'seat';
      el.classList.toggle('out', !!out);
      el.style.setProperty('--team', color);
      el.style.setProperty('--at', `${(i * 360) / seats.length}deg`);
      el.textContent = text;
      if (onPick) {
        el.type = 'button';
        el.addEventListener('click', () => onPick(i));
      } else {
        el.setAttribute('aria-hidden', 'true');
      }
      this.root.append(el);
      return el;
    });
  }

  highlight(seat) {
    const partner = (seat + this.seats.length / 2) % this.seats.length;
    this.seats.forEach((el, i) => {
      el.classList.toggle('active', i === seat);
      el.classList.toggle('partner', i === partner);
    });
  }

  /** Turn clockwise round the table until this seat is at the bottom. */
  turnTo(seat, animate = true) {
    const n = this.seats.length;
    this.turned += (((seat - this.turned) % n) + n) % n;
    if (!animate) this.root.style.transition = 'none';
    this.root.style.setProperty('--rot', `${(-this.turned * 360) / n}deg`);
    if (!animate) {
      void this.root.offsetWidth;
      this.root.style.transition = '';
    }
    this.highlight(seat);
  }

  /** One full turn, ending where it started. */
  spin() {
    this.turned += this.seats.length;
    this.root.style.setProperty('--rot', `${(-this.turned * 360) / this.seats.length}deg`);
  }

  /** How much of the ring stays lit, from 1 (full) to 0. */
  setRing(fraction) {
    this.left.style.strokeDashoffset = RING * (1 - fraction);
  }
}
