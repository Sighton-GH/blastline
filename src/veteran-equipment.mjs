import { SQUAD_MUZZLE_ANCHORS } from './projectiles.mjs';

export const VETERAN_BARREL_OFFSET = .055;

export function veteranEquipmentGeometry(width, height, frame) {
  const anchor = SQUAD_MUZZLE_ANCHORS[((Math.floor(frame) % 4) + 4) % 4];
  // The original infantry images are tightly cropped. Extend both horizontal
  // sides equally so the approved body retains its height and bottom-centre
  // pivot when its left barrel projects beyond the source image.
  const left = (anchor.x - VETERAN_BARREL_OFFSET - .023) * height;
  const right = (anchor.x + .12) * height;
  const pad = Math.max(0, Math.ceil(Math.max(-width / 2 - left, right - width / 2) + 1));
  const outputWidth = width + pad * 2;
  return { width: outputWidth, height, pad, anchor,
    tips: [-1, 1].map(barrel => ({ barrel,
      x: outputWidth / 2 + (anchor.x + barrel * VETERAN_BARREL_OFFSET) * height,
      y: height + anchor.y * height })) };
}

// Original vector artwork for a compact twin-barrel carbine. Paint in units of
// actor height around the same bottom-centre pivot as the approved blue body.
// This runs at asset preparation only, at each existing LOD; live veterans
// still render as one complete sprite. Both dark bore centres are the actual
// existing +/-1 projectile origins, rather than decorative extra weapons.
function paintEquipment(g, anchor) {
  g.save(); g.translate(anchor.x, anchor.y);
  g.lineJoin = 'round'; g.lineCap = 'round';

  // Receiver, grip and stock connect the paired bores to the existing hand.
  const receiver = g.createLinearGradient(-.075, .025, .075, .14);
  receiver.addColorStop(0, '#567784'); receiver.addColorStop(.28, '#294754'); receiver.addColorStop(1, '#132a37');
  g.fillStyle = '#0c202b';
  g.beginPath(); g.moveTo(-.074, .039); g.lineTo(.075, .039); g.lineTo(.091, .104);
  g.lineTo(.063, .145); g.lineTo(-.037, .12); g.closePath(); g.fill();
  g.fillStyle = receiver;
  g.beginPath(); g.moveTo(-.065, .043); g.lineTo(.067, .043); g.lineTo(.077, .100);
  g.lineTo(.055, .128); g.lineTo(-.030, .109); g.closePath(); g.fill();
  g.fillStyle = '#091c27';
  g.beginPath(); g.roundRect(.035, .105, .035, .063, .009); g.fill();
  g.fillStyle = '#183c55';
  g.beginPath(); g.moveTo(.068, .096); g.lineTo(.116, .127); g.lineTo(.107, .149);
  g.lineTo(.055, .126); g.closePath(); g.fill();
  g.strokeStyle = '#5bb8dd'; g.lineWidth = .004;
  g.beginPath(); g.moveTo(-.048, .101); g.lineTo(.024, .121); g.stroke();

  for (const side of [-1, 1]) {
    const x = side * VETERAN_BARREL_OFFSET;
    // Two separately shaded steel tubes, with a thicker armored muzzle cuff.
    const steel = g.createLinearGradient(x - .019, 0, x + .019, 0);
    steel.addColorStop(0, '#132b38'); steel.addColorStop(.25, '#b6cbd0');
    steel.addColorStop(.46, '#728f9b'); steel.addColorStop(.78, '#284653'); steel.addColorStop(1, '#122733');
    g.fillStyle = '#091c27';
    g.beginPath(); g.roundRect(x - .022, -.003, .044, .091, .009); g.fill();
    g.fillStyle = steel;
    g.beginPath(); g.roundRect(x - .017, 0, .034, .083, .006); g.fill();
    g.fillStyle = '#19394a';
    g.fillRect(x - .022, .040, .044, .012);
    g.fillStyle = '#76a5b8';
    g.fillRect(x - .017, .040, .009, .003);
    // The opening is centred exactly on the firing anchor. The cuff extends
    // around it, so a round visibly emerges from its bore at every scale.
    g.fillStyle = '#c0d4d5';
    g.beginPath(); g.ellipse(x, 0, .021, .010, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#07141d';
    g.beginPath(); g.ellipse(x, 0, .0125, .0065, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#416575';
    g.beginPath(); g.ellipse(x + .003, .002, .006, .0022, 0, 0, Math.PI * 2); g.fill();
  }

  // A recessed cross brace replaces the old lone barrel's visual centre.
  g.fillStyle = '#203d49';
  g.beginPath(); g.roundRect(-.035, -.004, .070, .033, .006); g.fill();
  g.fillStyle = '#668e9e'; g.fillRect(-.028, -.001, .056, .003);
  g.fillStyle = '#0e2531';
  for (const y of [.060, .075, .090]) g.fillRect(-.017, y, .034, .005);
  g.restore();
}

export function createVeteranSprite(image, frame, createCanvas = () => document.createElement('canvas')) {
  const geometry = veteranEquipmentGeometry(image.width, image.height, frame);
  const canvas = createCanvas(); canvas.width = geometry.width; canvas.height = geometry.height;
  const g = canvas.getContext('2d');
  g.drawImage(image, geometry.pad, 0);
  g.translate(canvas.width / 2, canvas.height); g.scale(canvas.height, canvas.height);
  paintEquipment(g, geometry.anchor);
  return canvas;
}

// Four bounded equipment-only sprites keep the same visible barrels when a
// character image fails to load. The procedural body is still drawn normally.
export function createVeteranFallbackEquipment(frame, createCanvas = () => document.createElement('canvas')) {
  const geometry = veteranEquipmentGeometry(180, 256, frame);
  const canvas = createCanvas(); canvas.width = geometry.width; canvas.height = geometry.height;
  const g = canvas.getContext('2d'), anchor = geometry.anchor;
  g.translate(canvas.width / 2, canvas.height); g.scale(canvas.height, canvas.height);
  paintEquipment(g, anchor);
  return canvas;
}
