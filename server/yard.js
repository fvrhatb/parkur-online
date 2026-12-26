'use strict';
const { roll } = require('./teams');

const KICKOFF_MS = 1500;
/** Lobi alanındaki top. Skor tutulmaz, ödül ve görev sayılmaz. */
class Yard {
  constructor(room) { this.room = room; this.ball = room.S.newBall(); this.at = this.scoredAt = 0; this.last = 0; }
  tick(now) {
    const { room, ball } = this, dt = Math.min(0.2, (now - (this.at || now)) / 1000);
    this.at = now;
    if (dt <= 0) return;
    const goal = roll(room, ball, room.S.YARD.field, dt, now < this.scoredAt + KICKOFF_MS, (id) => { this.last = id; });
    if (!goal) return;
    this.scoredAt = now;
    room.out.room('fx', { k: 'yardGoal', id: this.last, s: goal }); this.last = 0;
    Object.assign(ball, room.S.newBall());
  }
}
module.exports = { Yard };
