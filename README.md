# HT-01: HIGHTOWER, a 64k intro for Linux

```
   ##      ##  ##########                ######        ##
   ##      ##      ##                  ##    ####    ####
   ##########      ##        ######    ##  ##  ##      ##
   ##      ##      ##                  ####    ##      ##
   ##      ##      ##                    ######      ######

                   H  I  G  H  T  O  W  E  R
```

**▶ [Watch the video on YouTube](https://youtu.be/sS3746y8fts)** (1080p60, rendered by the intro itself with `./ht-01 -v`)

[![Contact sheet: the neon tower, the drop, the window dive, the launch, orbit and the moon. Click to watch on YouTube](preview.png)](https://youtu.be/sS3746y8fts)

A 176-second intro in the spirit of the old Farbrausch productions: a glowing
skyscraper in a night city, light rings, a sterile white breakdown, a build-up and
a drop. Then the camera dives in through a window into the fractal machine room
inside the tower, the crown of the tower launches as a rocket, reaches orbit for a
sunrise over the planet and lands on the moon. Written in x86-64 assembly and GLSL,
no samples, no textures.

Everything here (the assembly, the softsynth and the music, the raymarcher, the font
and this README) was written by Claude Opus 5.5, an AI model made by Anthropic.

| file           | size                                   |
|----------------|----------------------------------------|
| `ht-01`        | ~44 KB (plain ELF)                     |
| `ht-01.packed` | ~14 KB (self-extracting lzma dropper)  |

Both are well under 64 KB.

## Running it

```sh
./ht-01          # fullscreen
./ht-01 -w       # windowed 1280x720 (resizable)
./ht-01 -l       # fullscreen, low internal resolution (540p) for weak GPUs
./ht-01 -o       # write the soundtrack to ht-01.wav and exit
./ht-01 -v       # render the whole intro to ht-01.mp4: 1080p60, H.264 + AAC (needs ffmpeg)
./ht-01.packed   # same thing, packed
```

ESC quits. You need SDL2 and OpenGL with GLSL 1.30.

On hybrid laptops (Intel + NVIDIA) the intro asks for the NVIDIA GPU by itself
(`__NV_PRIME_RENDER_OFFLOAD`, the same thing `prime-run` does), unless you already
set those variables. It renders at 1080p at most and scales up to the screen.

## Building

```sh
make            # needs: GNU as + gcc (linker only), python3, xz, SDL2, libGL
make shot       # optional: headless EGL frame grabber for testing the shaders (both passes)
```

## How it works

* **`src/ht-01.s`**: everything that runs on the CPU, in GNU `as` intel syntax:
  * SDL2 window and GL context, fragment shader compile/link, main loop, timing
  * **softsynth**: 120 BPM, 64 bars, rendered sample by sample before the show starts
    (about 0.2 s): sine kick with pitch sweep, noise snare and snare roll, highpassed hats,
    rolling two-saw bass with an envelope filter, a 6-saw stereo pad, a pulse arp,
    a 3-saw supersaw lead, ping-pong delay, sidechain pumping and a tanh soft clipper.
    It uses no libm. The sine is a parabolic approximation, the noise is an LCG.
  * song data (bar flags, chords, arp pattern, lead melody) is a few hundred bytes of `.byte` tables
* **`src/tower.frag`**: the sphere-traced world: the twisting, tapering tower with floor slabs,
  a crown and an antenna; a domain-repeated city; a neon grid ground with wet reflections; glow
  rings; a beacon; fog; ACES tonemapping; a 5x5 pixel font for the text; letterbox and grain.
  It is minified at build time and `.incbin`'d into the binary. From 120 s on, three more
  worlds have their own renderers: a Menger-sponge machine room inside the tower, an orbital
  planet with aurora and sunrise, and a cratered moon with soft shadows and a landing lander.
* **`src/post.frag`**: the second pass. The frame is rendered into a mipmapped float texture,
  and the mip chain gives the bloom almost for free; plus FXAA antialiasing, lens chromatic
  aberration and grain.
* **`tools/genfont.py`**: generates the font and the text lines as GLSL const arrays
* **`tools/pack.sh`**: the classic Linux intro dropper (shell stub followed by an lzma payload)

## Timeline

| time   | bars  | scene                                   | music                  |
|--------|-------|-----------------------------------------|------------------------|
| 0–16   | 0–7   | ground level, windows light up          | pad, then arp          |
| 16–32  | 8–15  | orbit up the tower, rings appear        | + kick, rolling bass   |
| 32–48  | 16–23 | close spiral through the rings          | + hats, snare          |
| 48–64  | 24–31 | top of the tower, beacon                | + supersaw lead        |
| 64–80  | 32–39 | white sterile breakdown                 | pad + arp              |
| 80–96  | 40–47 | build-up: the tower segments twist      | snare roll             |
| 96–120 | 48–59 | drop: fly-in over the city, greetings, then a dive in through a lit window | everything |
| 120–136| 60–67 | inside the tower: fractal machine room, the core charges, countdown, whiteout | kick, bass, hats, arp; + snare |
| 136–144| 68–71 | ignition in a cloud of smoke, the crown launches on a jet with shock diamonds, the camera follows it into the night | pad + arp, launch rumble |
| 144–152| 72–75 | orbit: night-side planet, city lights, aurora, the rocket heads for the horizon | pad, then arp |
| 152–160| 76–79 | sunrise over the limb, the sun's glare whites out into the moon | + lead |
| 160–168| 80–83 | the moon: the crown lands on its engine, dust ring, earthrise | lead, then the drop beat |
| 168–176| 84–87 | title over the moon, fade | pad + lead, fade |
