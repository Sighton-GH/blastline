const defaultBitmapFactory = () => typeof globalThis.createImageBitmap === 'function'
  ? source => globalThis.createImageBitmap(source)
  : null;

// Convert only canvases whose pixels are finished. Call releaseSources after
// every live reference and derivative lookup has been redirected to the result.
export function createImmutableSurfaceStore(createBitmap = defaultBitmapFactory()) {
  const results = new WeakMap();
  const releasable = new Set();
  let converted = 0;
  let failed = 0;
  let releasedPixels = 0;
  return {
    convert(source) {
      if (!source || typeof source.getContext !== 'function' || !createBitmap) return Promise.resolve(source);
      if (results.has(source)) return results.get(source);
      const pending = (async () => {
        try {
          const bitmap = await createBitmap(source);
          if (!bitmap || bitmap === source) return source;
          converted += 1;
          releasable.add(source);
          return bitmap;
        } catch {
          failed += 1;
          return source;
        }
      })();
      results.set(source, pending);
      return pending;
    },
    releaseSources() {
      for (const source of releasable) {
        releasedPixels += Math.max(0, source.width * source.height - 1);
        source.width = source.height = 1;
      }
      releasable.clear();
    },
    audit: () => ({ supported: Boolean(createBitmap), converted, failed, releasedPixels, pendingRelease: releasable.size }),
  };
}

// The environment builder remains mutable for resize/context recovery. Keep a
// single immutable presentation image, and close superseded/stale bitmaps.
export function createReplaceableSurfaceSnapshot(createBitmap = defaultBitmapFactory()) {
  let generation = 0;
  let image = null;
  let converted = 0;
  let failed = 0;
  function invalidate() {
    generation += 1;
    image?.close?.();
    image = null;
  }
  return {
    refresh(source) {
      invalidate();
      if (!createBitmap) return Promise.resolve(null);
      const current = generation;
      try {
        return Promise.resolve(createBitmap(source)).then(bitmap => {
          if (current !== generation) { bitmap?.close?.(); return null; }
          image = bitmap;
          converted += 1;
          return bitmap;
        }, () => { failed += 1; return null; });
      } catch {
        failed += 1;
        return Promise.resolve(null);
      }
    },
    current: () => image,
    invalidate,
    audit: () => ({ supported: Boolean(createBitmap), generation, ready: Boolean(image), converted, failed }),
  };
}
