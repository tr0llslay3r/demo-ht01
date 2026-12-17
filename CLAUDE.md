# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

HT-01 "HIGHTOWER": a 176-second 64k demoscene intro (the first of a series, hence `ht-01` for the binaries, the main source `src/ht-01.s` and the output files; HIGHTOWER stays the title shown inside the intro) for Linux x86-64. The CPU side is hand-written GNU `as` (intel syntax) assembly using SDL2 + OpenGL. The visuals come from a single sphere-traced GLSL 1.30 fragment shader. The size budget is the main constraint: the plain ELF is about 44 KB and the packed dropper about 14 KB, and both must stay well under 64 KB. Check sizes after changes (`make` prints them with `ls -l`).

## Commands

```sh
make                 # build ht-01 (stripped ELF) + ht-01.packed (xz dropper)
make clean
make wav             # ./ht-01 -o -> ht-01.wav (soundtrack only, no GL needed)
make video           # ./ht-01 -v -> ht-01.mp4, offline 1080p60 render piped into ffmpeg
make shot            # build/shot: headless EGL frame grabber, renders both passes like the intro
tools/sheet.sh 4 20 36 52 68 84 100 124   # render up to 8 times (seconds) -> build/shots/sheet.png (needs ffmpeg, make shot first)

./ht-01 -w       # windowed 1280x720; -l = 540p internal res; ESC quits
```

Dependencies: GNU as, gcc (linker only), python3, xz, SDL2, libGL (EGL + ffmpeg for the shot tools).

There are no tests. Check shader changes visually with `build/shot build/shader.glsl build/post.glsl W H prefix t1 t2 ...` (pass `-` instead of the post shader to see the raw scene; it prints the GL compile log on failure and writes PPMs) or with `tools/sheet.sh`. For flicker, render two frames 1/60 s apart and compare them: that is how the moon shimmer was measured and fixed. Check audio changes with `make wav`.

The built binaries `ht-01`, `ht-01.packed` and `preview.png` are committed. Rebuild them and commit them along with source changes (`preview.png` comes from `tools/sheet.sh`).

## Build pipeline (it spans several files)

1. `tools/genfont.py` -> `build/text.glsl`: the 5x5 font bitmap `F[]`, the text string glyph indices `X[]`, and `#define Ln offset,len` plus `#define Nn len` for each line in `LINES`. **The shader refers to text by line index (`L0`..`L12`, `N5` sizes the scroller)**, so if you reorder or insert lines, update the shader's uses.
2. `tools/minify.py` concatenates `src/header.glsl` (`#version 130`), `build/text.glsl` and `src/tower.frag` into `build/shader.glsl`. It strips comments and whitespace and keeps preprocessor lines. It is regex-based, not a parser, so avoid constructs that it could break.
3. `src/post.frag` is minified the same way into `build/post.glsl` (header + post only, no text).
4. `src/ht-01.s` pulls in both minified shaders with `.incbin "build/shader.glsl"` / `"build/post.glsl"` (path relative to the repo root, so run `as` from the root).
5. It is linked with `gcc -no-pie ... -s`, then `tools/pack.sh` prepends a `sed|xzcat` shell stub to an lzma payload.

## Architecture

**CPU ↔ GPU contract**: the only interface is one `uniform vec4 U = (time, width, height, 0)`. The shader derives everything else from time. The scene index is `S = int(T/16)` (16 s = 8 bars at 120 BPM) up to 112 s. After that, explicit ranges at the top of `main()` set it, and they are not in numeric order: 6 drop, 9 machine room (120 s), 7 launch (136 s), 8 orbit (144 s), 10 moon (160 s). and each `S` branch in `main()` sets the camera and globals (`TW` twist, `RON` rings, `WH` white breakdown, `LIT` window lighting, `CH`, `K` kick pulse). The kick envelope in the shader is computed from time to match the synth's bar flags. **Timing changes must be made in both `src/tower.frag` and the `bartab` song data in `src/ht-01.s`**. See the timeline table in README.md. Changing the total length also means `NSTEPS`/`NSAMP`/`FEND` in the assembly and the global fade at the end of `main()` in the shader.

**Scenes 8–10 have their own renderers** and skip the city `march`/`shade`/fog path: `space()` (orbit, analytic planet), `machine()` (Menger lattice with its own march) and `moon()` (crater heightfield + lander, its own march and soft shadows). They use the sine-free hash `hs`/`n3`/`fb`, because `h1`'s `sin` hash breaks down at large inputs on GPUs. The countdown digits come from text line 11 via its `O11` offset define.

**`src/ht-01.s` layout**:
- `.set` constants at the top: SR 44100, `STEP` = samples per 16th note, `NSTEPS` = 1024 (64 bars), `NSAMP`, delay length/mask. These depend on each other; recompute `NSAMP = NSTEPS*STEP` if you change one.
- Macros for the DSP primitives (phase wrap, parabolic sine, saw, LCG noise in `r15d`, one-pole LP). No libm.
- `.rodata`: instrument constants, then song data: `bartab` (per-bar instrument bit flags: 1 pad, 2 arp, 4 kick, 8 bass, 0x10 hats, 0x20 snare, 0x40 lead, 0x80 snare roll), `chords`, `bassn`, `arpseq`, `lead` (0 = hold, 255 = off), the WAV header, and the shader blob.
- `.bss`: synth state and runtime globals.
- The launch rumble in `synth` is keyed to the sample index `LAUNCH` (138 s), not to `bartab`. It matches the rocket liftoff in shader scene `S == 7` (`LT > 2`).
- `on_step`: triggers instruments on each 16th step. `synth`: renders the whole track into `musbuf` (stereo float) before the show starts. `softclip`: tanh approximation.
- `-v` (`.Lvideo` in `main`): writes the wav, opens a hidden 1920x1080 window, sets `vmode` so `draw` renders the post pass into the offscreen `ofbo` at a fixed 1080p and skips the swap, then reads every frame at t = n/60 with `glReadPixels` and `popen`s it into ffmpeg (`ffcmd`). Headless test: `SDL_VIDEODRIVER=offscreen ./ht-01 -v` (with `FEND` lowered in a scratch copy of the .s for a short run).
- `main`: parses args, sets PRIME offload env vars (only when the NVIDIA EGL vendor json exists and nothing is set yet), sets up SDL/GL, compiles both shaders with `mkprog`, then runs the loop. `draw` has two passes. First, the scene goes into an RGBA16F texture capped at `maxh` (1080, or 540 with `-l`). Then the texture's mipmaps are generated, and `post.frag` scales it up to the window, adding FXAA, bloom from the mip chain, chromatic aberration, letterbox and film grain. The scene's output alpha is the bloom mask: the white breakdown and the light-filled transitions (`tw` window light at 120 s, `tz` sun glare at 160 s) set it near 0 so they do not blow out.

Scene changes after 112 s are transitions, not cuts: they live in the colour section after the scene render (`tw`, `tz`, fades) plus camera blends at the end of the outgoing scene (the window dive in `S == 6`, the rocket follow in `S == 7`). Windows on the tower and the city are antialiased in the shader: edges are softened by the pixel footprint `pw = t * 1.25 / U.z`, and when a window gets smaller than a pixel it fades to its average glow. Tower windows pick their face by the normal in the tower's local frame (`TA` is the twist angle that `tower()` stores), and the 45° chamfers get none. Stars and craters use the sine-free `hq` hash: the `sin`-based `h2` shows diagonal line patterns when sampled on a dense grid.

Register/clobber conventions are documented in comments above each macro and routine. Keep them intact, because the synth loop relies on xmm registers and `r15d` surviving across calls.
