export const MUZZLE_FLASH_LIFETIME = .075;

// One short-lived record per visible body. Each actual barrel has its own
// expiry: an old right-hand flash is not refreshed by a later left-hand shot.
export function markMuzzleFlash(flashes, slot, veteran, emittedBarrels) {
  const mask = emittedBarrels & (veteran ? 5 : 2);
  if (!mask) return null;
  let flash = flashes.find(item => item.slot === slot);
  if (!flash) {
    flash = { slot, veteran, life: 0, left: 0, center: 0, right: 0 };
    flashes.push(flash);
  } else if (flash.veteran !== veteran) {
    flash.veteran = veteran; flash.left = flash.center = flash.right = 0;
  }
  if (mask & 1) flash.left = MUZZLE_FLASH_LIFETIME;
  if (mask & 2) flash.center = MUZZLE_FLASH_LIFETIME;
  if (mask & 4) flash.right = MUZZLE_FLASH_LIFETIME;
  flash.life = Math.max(flash.left, flash.center, flash.right);
  return flash;
}

export function advanceMuzzleFlashes(flashes, dt) {
  let write = 0;
  for (const flash of flashes) {
    flash.left = Math.max(0, flash.left - dt);
    flash.center = Math.max(0, flash.center - dt);
    flash.right = Math.max(0, flash.right - dt);
    flash.life = Math.max(flash.left, flash.center, flash.right);
    if (flash.life > 0) flashes[write++] = flash;
  }
  flashes.length = write;
}

export function muzzleFlashPower(flash, barrel) {
  const life = barrel < 0 ? flash.left : barrel > 0 ? flash.right : flash.center;
  return Math.max(0, Math.min(1, life / MUZZLE_FLASH_LIFETIME));
}
