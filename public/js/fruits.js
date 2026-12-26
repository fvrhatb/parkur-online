// Meyve resimleri: karolarda, toplarda ve ekrandaki ipucunda aynı çizim kullanılır.
export const FRUIT_BG = ['#ffd3dd', '#d9ecff', '#ffe0d6', '#d8f3e4', '#fff0c9', '#e6e0ff'];
export const FRUIT_COLORS = ['#e6284e', '#ffd02e', '#2f9e52', '#ff8a1f', '#7a3fc4', '#c21f2f'];

const circle = (g, x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
const leaf = (g, x, y, a, c = '#2f9e52', l = 0.17) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = c; g.beginPath(); g.ellipse(l, 0, l, l * 0.42, 0, 0, 7); g.fill(); g.restore(); };
const DRAW = [
  (g) => {   // çilek
    g.fillStyle = '#e6284e'; g.beginPath(); g.moveTo(0, 0.4);
    g.bezierCurveTo(-0.52, 0.1, -0.4, -0.27, 0, -0.2); g.bezierCurveTo(0.4, -0.27, 0.52, 0.1, 0, 0.4); g.fill();
    for (const [x, y] of [[-0.17, -0.03], [0.02, -0.05], [0.19, -0.02], [-0.09, 0.12], [0.1, 0.12], [0, 0.25]]) circle(g, x, y, 0.022, '#ffe08a');
    for (const a of [-2.7, -2.1, -1.57, -1, -0.45]) leaf(g, 0, -0.2, a, '#2f9e52', 0.11);
  },
  (g) => {   // muz
    g.fillStyle = '#ffd02e'; g.beginPath(); g.moveTo(-0.36, -0.2); g.quadraticCurveTo(-0.22, 0.25, 0.36, 0.13);
    g.quadraticCurveTo(0.4, 0.2, 0.33, 0.25); g.quadraticCurveTo(-0.3, 0.48, -0.44, -0.16); g.fill();
    circle(g, -0.4, -0.2, 0.05, '#7a5a1a'); circle(g, 0.35, 0.19, 0.045, '#7a5a1a');
  },
  (g) => {   // karpuz dilimi
    for (const [r, c] of [[0.44, '#2f9e52'], [0.38, '#e9f7d0'], [0.34, '#ff4f5e']]) { g.fillStyle = c; g.beginPath(); g.arc(0, -0.16, r, 0, Math.PI); g.fill(); }
    for (const [x, y] of [[-0.17, -0.06], [0, 0], [0.17, -0.06], [-0.08, 0.1], [0.09, 0.1]]) circle(g, x, y, 0.026, '#2b1b4d');
  },
  (g) => { circle(g, 0, 0.05, 0.33, '#ff8a1f'); circle(g, -0.1, -0.06, 0.07, '#ffb469'); leaf(g, 0, -0.27, -0.5); },
  (g) => {   // üzüm
    for (const [x, y] of [[-0.21, -0.1], [0, -0.1], [0.21, -0.1], [-0.105, 0.08], [0.105, 0.08], [0, 0.26]]) { circle(g, x, y, 0.125, '#7a3fc4'); circle(g, x - 0.035, y - 0.04, 0.032, '#c9a4f5'); }
    leaf(g, 0, -0.24, -0.6);
  },
  (g) => { circle(g, -0.11, 0.06, 0.27, '#c21f2f'); circle(g, 0.11, 0.06, 0.27, '#c21f2f'); circle(g, -0.17, -0.03, 0.055, '#f08b93'); g.fillStyle = '#6b4320'; g.fillRect(-0.02, -0.36, 0.045, 0.2); leaf(g, 0.02, -0.28, -0.35); },
];
/** i. meyveyi (x, y) merkezli `s` boyunda çizer. */
export function drawFruit(g, i, x, y, s) { g.save(); g.translate(x, y); g.scale(s, s); DRAW[i](g); g.restore(); }
