// The picture a player can send to a friend after a run: their own last scene,
// the numbers the results screen showed, and where to play. Made on the device;
// nothing is uploaded.
import { gameSite } from './site.mjs';

export const CARD_WIDTH = 1080, CARD_HEIGHT = 1350;

export function cardText({ wave, score, daily = '' }) {
  return `${daily ? `Blastline daily run, ${daily}: ` : 'Blastline: '}Wave ${wave}, ${Math.round(score).toLocaleString('en-US')} points. Can you hold the bridge longer?`;
}

const fitFont = (target, text, size, width, weight = 900) => {
  for (; size > 14; size -= 2) { target.font = `${weight} ${size}px system-ui, sans-serif`; if (target.measureText(text).width <= width) break; }
};

/** `scene` is the game canvas, `logo` the title artwork; either may be missing. */
export function drawScoreCard(target, facts, { scene = null, logo = null } = {}) {
  const W = CARD_WIDTH, H = CARD_HEIGHT;
  target.fillStyle = '#0b2f46'; target.fillRect(0, 0, W, H);
  if (scene?.width > 1 && scene.height > 1) {
    // The fight itself, not the empty sky, belongs in the clear band of the card.
    const zoom = Math.max(W / scene.width, H * 1.3 / scene.height), wide = scene.width * zoom, tall = scene.height * zoom;
    target.drawImage(scene, (W - wide) / 2, Math.max(H - tall, Math.min(0, 470 - tall * .7)), wide, tall);
  }
  const shade = target.createLinearGradient(0, 0, 0, H);
  for (const [stop, colour] of [[0, 'rgba(3,18,30,.86)'], [.23, 'rgba(3,18,30,.12)'], [.42, 'rgba(3,18,30,.18)'], [.56, 'rgba(3,18,30,.9)'], [1, 'rgba(3,14,24,.97)']]) shade.addColorStop(stop, colour);
  target.fillStyle = shade; target.fillRect(0, 0, W, H);
  target.textAlign = 'center'; target.textBaseline = 'alphabetic';
  if (logo?.width > 1) {
    const wide = Math.min(620, 210 * logo.width / logo.height), tall = wide * logo.height / logo.width;
    target.drawImage(logo, (W - wide) / 2, 58, wide, tall);
  } else { target.fillStyle = '#ffe06b'; fitFont(target, 'BLASTLINE', 120, 800, 1000); target.fillText('BLASTLINE', W / 2, 180); }

  target.lineJoin = 'round';
  const line = (text, y, size, colour, width = 940, weight = 900) => {
    fitFont(target, text, size, width, weight);
    target.lineWidth = Math.max(4, size * .09); target.strokeStyle = 'rgba(2,14,24,.75)'; target.strokeText(text, W / 2, y);
    target.fillStyle = colour; target.fillText(text, W / 2, y);
  };
  line(facts.daily ? `DAILY RUN · ${facts.daily.toUpperCase()}` : `${facts.mode.toUpperCase()} RUN`, 690, 38, '#9fe9ff');
  line(`WAVE ${facts.wave.toLocaleString('en-US')}`, 850, 168, '#ffe06b', 940, 1000);
  line(`${Math.round(facts.score).toLocaleString('en-US')} POINTS`, 936, 64, '#ffffff');
  const cells = [['KILLS', facts.kills], ['BEST STREAK', facts.streak], ['BOSSES', facts.bosses]];
  cells.forEach(([label, value], index) => {
    const left = 90 + index * 306;
    target.fillStyle = 'rgba(28,84,112,.55)'; target.beginPath(); target.roundRect(left, 984, 288, 132, 18); target.fill();
    target.fillStyle = '#9fc6d8'; target.font = '800 25px system-ui, sans-serif'; target.fillText(label, left + 144, 1026);
    target.fillStyle = '#ffffff'; fitFont(target, Math.round(value).toLocaleString('en-US'), 56, 264); target.fillText(Math.round(value).toLocaleString('en-US'), left + 144, 1088);
  });
  if (facts.missions) line(`${facts.missions.done} OF ${facts.missions.all} MISSIONS DONE`, 1186, 34, '#9dffb0');
  line(gameSite(), 1276, 40, '#ffd56a', 900, 800);
}
