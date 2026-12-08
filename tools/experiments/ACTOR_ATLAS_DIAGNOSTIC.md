# Padded actor atlas diagnostic

Production imports none of this experiment. The preceding actual 595-image
comparison found 531 contiguous GL batches across 68 images, but only three
blend/filter runs: 414 source-over images, 61 additive images, then 120
source-over images. Its GL-to-Canvas copy was slower than Canvas controls, and
synchronized readback costs overlapped substantially. No renderer port follows
from that evidence.

This next experiment removes texture switching while retaining every original
image pixel, command, crop, transformation, opacity and order. It does not cull
actors, scale source images, reduce backing resolution or remove render layers
from only one comparison arm.

## Source, padding and cropping

The deterministic shelf packer tries power-of-two rectangles within the lesser
of the observed context texture limit and a 2048-pixel diagnostic cap. Failure
to fit is reported; images are never reduced or omitted. The actual chosen
dimensions, occupied/padded area and RGBA byte count are recorded. The 68-image
workload is one captured fixture, not a proof that every possible production
asset/LOD/status combination fits a single texture.

Each original image has a two-pixel guard on every side. Pixel-aligned nearest
copies extrude its actual edge and corner texels into those guards. This keeps
the original full-image clamp-to-edge behavior under the existing non-mipmapped
linear/nearest sampler. Interior source crops retain their original source
clipping, destination rectangle and sampling behavior from the previous GL
control. This experiment does not quietly change the known GL/Canvas crop-edge
differences or claim exact Canvas equivalence.

The browser checks every interior and guard pixel against the canonical source,
including alpha. It checks actual destination/transform/order/alpha/blend/filter
parity across all recorded commands. It compares static atlas output against
both Canvas and the original GL output, then requires the rebuilt/uploaded atlas
to produce exactly the same pixels as the static atlas. Visual differences are
retained numerically and in real screenshots; no convenient visual tolerance
is substituted for review.

## Static versus streaming vertices

The original static GL draw loop remains the control. The static atlas uploads
its vertices once. A distinct atlas context uses a `DYNAMIC_DRAW` buffer and,
before every draw, recomputes all affine-transformed corners and UVs in place
and uploads the entire buffer with `bufferSubData`. Its exact byte count and
strategy are recorded. Pure tests compare the resulting Float32 bytes against
the original static vertex builder.

The streaming case still uses the same frozen input matrices and rectangles.
It measures vertex rebuild/upload overhead, including any buffer reuse stalls;
it does not measure physics, world projection, choosing changing animation
frames, a moving scene, or every possible driver response to changing data.
No runtime speedup may be extrapolated from batch-count ratios.

## Run order

The runner acquires the shared browser flock and serves a committed immutable
snapshot. Start with pixels only, with the unchanged Chromium launch options:

```sh
BLASTLINE_PROFILE_ROOT=/absolute/path/to/current/checkout \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/actor-quad-validation.mjs --atlas
```

Only after independently inspecting those pixels and all structural checks:

```sh
BLASTLINE_PROFILE_ROOT=/absolute/path/to/current/checkout \
BLASTLINE_CHROMIUM_PATH=/absolute/path/to/chromium-headless-shell \
node tools/actor-quad-validation.mjs --atlas --timing
```

Five native ABBA groups compare Canvas/current GL, current GL/static atlas,
static/streaming atlas, current GL copy/static atlas copy, and static/streaming
atlas copy. Each trial retains all samples over four seconds after a distinct
500 ms warmup. Separate CPU and Chrome traces follow for every backend. Finally,
the same groups receive explicit full-surface completion fences, using 1.5-second
samples after separate 250 ms warmups. Both APIs allocate/read a complete RGBA
surface, so this synchronized diagnostic includes readback and allocation costs.
Native measurements always precede readback-dependent measurements.

Both copy variants transfer the combined actor stream once. Production places
other drawing between enemies and the squad and may require multiple ordered
passes/copies. The complete game, moving actors, real hardware/mobile behavior,
context restoration of a production GL renderer and release gates remain outside
this experiment. A successful collection is not product acceptance.
