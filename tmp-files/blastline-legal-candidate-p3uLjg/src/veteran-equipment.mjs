import { SQUAD_MUZZLE_ANCHORS } from './projectiles.mjs';

export const VETERAN_BARREL_OFFSET = .055;
const MICRO_ART_HEIGHT = 80;

export function veteranEquipmentGeometry(width, height, frame) {
  const anchor = SQUAD_MUZZLE_ANCHORS[((Math.floor(frame) % 4) + 4) % 4];
  // The original infantry images are tightly cropped. Extend both horizontal
  // sides equally so the approved body retains its height and bottom-centre
  // pivot when its left barrel projects beyond the source image.
  const collarReach = height <= MICRO_ART_HEIGHT ? .031 : .023;
  const left = (anchor.x - VETERAN_BARREL_OFFSET - collarReach) * height;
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
function paintEquipment(g, anchor, micro = false) {
  g.save(); g.translate(anchor.x, anchor.y);
  g.lineJoin = 'round'; g.lineCap = 'round';

  // The approved pose holds its old rifle above/right of the muzzle. An
  // underslung carry grip reaches that same wrist, behind the existing hand;
  // it does not move the body or the two forward-facing ports.
  g.save(); g.globalCompositeOperation = 'destination-over';
  g.fillStyle = '#14212a';
  g.beginPath(); g.moveTo(.050, .052); g.lineTo(.084, -.040);
  g.lineTo(.109, -.047); g.lineTo(.119, -.028); g.lineTo(.081, .078); g.closePath(); g.fill();
  g.fillStyle = '#56636c';
  g.beginPath(); g.moveTo(.058, .048); g.lineTo(.089, -.034);
  g.lineTo(.104, -.037); g.lineTo(.099, -.026); g.lineTo(.070, .057); g.closePath(); g.fill();
  g.restore();

  // A small contact shadow is clipped to the existing hand/gear alpha. It
  // cannot make a floating dark patch in transparent space around the body.
  g.save(); g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(3,10,15,.24)';
  g.beginPath(); g.ellipse(.094, -.029, .022, .030, -.28, 0, Math.PI * 2); g.fill();
  g.restore();

  // Short gunmetal faces and a narrow upper bevel keep the receiver compact
  // and dimensional at gameplay scale, without a bright cyan box outline.
  const receiver = g.createLinearGradient(-.075, .025, .075, .11);
  receiver.addColorStop(0, '#57636a'); receiver.addColorStop(.24, '#36434c'); receiver.addColorStop(1, '#13212c');
  g.fillStyle = '#0c202b';
  g.beginPath(); g.moveTo(-.074, .030); g.lineTo(.075, .030); g.lineTo(.084, .078);
  g.lineTo(.059, .111); g.lineTo(-.037, .095); g.closePath(); g.fill();
  g.fillStyle = receiver;
  g.beginPath(); g.moveTo(-.065, .033); g.lineTo(.067, .033); g.lineTo(.073, .075);
  g.lineTo(.054, .096); g.lineTo(-.030, .083); g.closePath(); g.fill();
  g.fillStyle = '#748087';
  g.beginPath(); g.moveTo(-.065, .033); g.lineTo(-.054, .024); g.lineTo(.062, .027);
  g.lineTo(.067, .033); g.closePath(); g.fill();
  g.fillStyle = '#1b2934';
  g.beginPath(); g.moveTo(.067, .033); g.lineTo(.073, .075); g.lineTo(.054, .096);
  g.lineTo(.049, .081); g.lineTo(.057, .039); g.closePath(); g.fill();
  g.fillStyle = '#091c27';
  g.beginPath(); g.roundRect(.030, .088, .028, .038, .006); g.fill();
  g.strokeStyle = '#677986'; g.lineWidth = .003;
  g.beginPath(); g.moveTo(-.035, .078); g.lineTo(.021, .092); g.stroke();

  for (const side of [-1, 1]) {
    const x = side * VETERAN_BARREL_OFFSET;
    // Two separately shaded steel tubes, with a thicker armored muzzle cuff.
    const steel = g.createLinearGradient(x - .019, 0, x + .019, 0);
    steel.addColorStop(0, '#132b38'); steel.addColorStop(.25, '#b6cbd0');
    steel.addColorStop(.46, '#728f9b'); steel.addColorStop(.78, '#284653'); steel.addColorStop(1, '#122733');
    g.fillStyle = '#091c27';
    g.beginPath(); g.roundRect(x - .022, -.003, .044, .077, .009); g.fill();
    g.fillStyle = steel;
    g.beginPath(); g.roundRect(x - .017, 0, .034, .069, .006); g.fill();
    g.fillStyle = '#19394a';
    g.fillRect(x - .022, .040, .044, .012);
    g.fillStyle = '#8a9da6';
    g.fillRect(x - .017, .040, .009, .003);
    // The opening is centred exactly on the firing anchor. The cuff extends
    // around it, so a round visibly emerges from its bore at every scale.
    g.fillStyle = '#c0d4d5';
    if (micro) {
      // At 80 source pixels the standard elliptic rim is less than two
      // pixels tall. A wider steel collar and deeper bore keep both openings
      // visible through texture filtering while preserving their centres.
      g.fillRect(x - .031, -.021, .062, .042);
    } else {
      g.beginPath(); g.ellipse(x, 0, .021, .010, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#07141d';
    g.beginPath(); g.ellipse(x, 0, .0125, micro ? .0125 : .0065, 0, 0, Math.PI * 2); g.fill();
    if (!micro) {
      g.fillStyle = '#416575';
      g.beginPath(); g.ellipse(x + .003, .002, .006, .0022, 0, 0, Math.PI * 2); g.fill();
    }
  }

  // A recessed cross brace replaces the old lone barrel's visual centre.
  g.fillStyle = '#26333d';
  g.beginPath(); g.roundRect(-.035, -.004, .070, .033, .006); g.fill();
  g.fillStyle = '#7c8b93'; g.fillRect(-.028, -.001, .056, .003);
  g.fillStyle = '#0e2531';
  for (const y of [.052, .065, .078]) g.fillRect(-.017, y, .034, .004);
  g.restore();
}

export function createVeteranSprite(image, frame, createCanvas = () => document.createElement('canvas')) {
  const geometry = veteranEquipmentGeometry(image.width, image.height, frame);
  const canvas = createCanvas(); canvas.width = geometry.width; canvas.height = geometry.height;
  const g = canvas.getContext('2d');
  g.drawImage(image, geometry.pad, 0);
  g.translate(canvas.width / 2, canvas.height); g.scale(canvas.height, canvas.height);
  paintEquipment(g, geometry.anchor, canvas.height <= MICRO_ART_HEIGHT);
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
