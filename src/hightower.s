# ============================================================================
#  H I G H T O W E R          a 64k intro for Linux / x86-64
#
#  - pure x86-64 assembly (GNU as, intel syntax)
#  - SDL2 for window / GL context / audio, OpenGL for the raymarcher
#  - realtime-precalculated softsynth: kick, snare, hats, bass, pad, arp, lead,
#    ping-pong delay, sidechain pumping, all generated sample by sample below
#
#  usage:  ./hightower        fullscreen
#          ./hightower -w     windowed (1280x720)
#          ./hightower -l     fullscreen, low internal resolution (540p)
#          ./hightower -o     render soundtrack to hightower.wav and exit
#          ./hightower -v     render the whole intro to hightower.mp4 (1080p60, needs ffmpeg)
# ============================================================================

        .intel_syntax noprefix

        .set SR,      44100
        .set STEP,    5512              # one 16th note @ 120 bpm
        .set NSTEPS,  1408              # 88 bars
        .set NSAMP,   7760896           # NSTEPS * STEP
        .set FADELEN, 176384            # 2 bars fade out
        .set DLEN,    16536             # delay: dotted 8th (3 steps)
        .set DMASK,   32767
        .set LAUNCH,  6085800           # 138 s: the crown lifts off

# ---------------------------------------------------------------------------
#  helper macros
# ---------------------------------------------------------------------------

# wrap phase register into [0,1)
        .macro WRAP r
        comiss  \r, [rip+F1]
        jb      77f
        subss   \r, [rip+F1]
77:
        .endm

# xmm0 = phase += inc  (memory operands)
        .macro OSC ph, inc
        movss   xmm0, [rip+\ph]
        addss   xmm0, [rip+\inc]
        WRAP    xmm0
        movss   [rip+\ph], xmm0
        .endm

# xmm0 (phase 0..1)  ->  xmm0 = sin(2*pi*phase)      clobbers xmm1, xmm2
        .macro SINE
        addss   xmm0, xmm0
        subss   xmm0, [rip+F1]                  # x in [-1,1)
        movaps  xmm1, xmm0
        andps   xmm1, [rip+ABSMASK]             # |x|
        movss   xmm2, [rip+F1]
        subss   xmm2, xmm1
        mulss   xmm0, xmm2
        mulss   xmm0, [rip+F4]                  # y = 4x(1-|x|)
        movaps  xmm1, xmm0
        andps   xmm1, [rip+ABSMASK]
        mulss   xmm1, xmm0
        subss   xmm1, xmm0
        mulss   xmm1, [rip+F0225]
        addss   xmm0, xmm1                      # y += .225(y|y|-y)
        xorps   xmm0, [rip+SIGNMASK]
        .endm

# xmm0 (phase) -> saw in [-1,1)
        .macro SAW
        addss   xmm0, xmm0
        subss   xmm0, [rip+F1]
        .endm

# xmm0 = white noise [-1,1)      state in r15d
        .macro NOISE
        imul    r15d, r15d, 1664525
        add     r15d, 1013904223
        cvtsi2ss xmm0, r15d
        mulss   xmm0, [rip+FINV31]
        .endm

# mem *= const
        .macro DECAY v, k
        movss   xmm0, [rip+\v]
        mulss   xmm0, [rip+\k]
        movss   [rip+\v], xmm0
        .endm

# one-pole lowpass: state += c * (xin - state); result in xin
        .macro LP xin, c, st
        subss   \xin, [rip+\st]
        mulss   \xin, \c
        addss   \xin, [rip+\st]
        movss   [rip+\st], \xin
        .endm

# ===========================================================================
        .section .rodata
        .balign 16
ABSMASK:  .long 0x7fffffff, 0x7fffffff, 0x7fffffff, 0x7fffffff
SIGNMASK: .long 0x80000000, 0x80000000, 0x80000000, 0x80000000

F1:       .float 1.0
F4:       .float 4.0
FHALF:    .float 0.5
F0225:    .float 0.225
FINV31:   .float 4.656612873e-10
FEPS:     .float 0.0001
FINC0:    .float 1.853922e-4            # 8.1757989 Hz / 44100 (MIDI note 0)
FSEMI:    .float 1.0594631
F3:       .float 3.0
FM3:      .float -3.0
F27:      .float 27.0
F9:       .float 9.0
FEND:     .float 176.0
FINV60:   .float 0.016666668
FINVFADE: .float 5.669448e-6            # 1/FADELEN
FMASTER:  .float 0.85
# kick
FKBASE:   .float 0.00108844             # 48 Hz
FKPR:     .float 0.0049887              # +220 Hz sweep
FKDEC:    .float 0.99984
FKPDEC:   .float 0.9988
FKVOL:    .float 0.95
FDUCK:    .float 0.75
# snare
FSINC:    .float 0.0043084              # 190 Hz
FSDEC:    .float 0.99965
FSNN:     .float 0.55
FSNT:     .float 0.45
FSVOL:    .float 0.42
FROLLB:   .float 0.25
FROLLK:   .float 0.09
# hats
FHOPEN:   .float 0.99975
FHCLOSE:  .float 0.9984
FHVOL:    .float 0.11
FHR:      .float 0.75
FHCLV:    .float 0.55
# bass
FBDEC:    .float 0.99974
FBFBASE:  .float 0.018
FBFENV:   .float 0.22
FBVOL:    .float 0.55
FBDET:    .float 1.0071
# pad
FDETA:    .float 0.9965
FDETB:    .float 1.0035
FPVOL:    .float 0.30
FPATT:    .float 0.000025
FPC_LO:   .float 0.045
FPC_MID:  .float 0.075
FPC_HI:   .float 0.11
# arp
FADEC:    .float 0.99955
FAC:      .float 0.3
FAVOL:    .float 0.13
FADRY:    .float 0.55
FPW:      .float 0.3
# lead
FLDA:     .float 1.006
FLDB:     .float 0.9945
FLC:      .float 0.16
FLATT:    .float 0.0025
FLVOL:    .float 0.075
# delay
FDFB:     .float 0.42
FDMIX:    .float 0.6
# launch rumble
FRINV:    .float 3.779289e-6            # 1/(6 s)
FRCB:     .float 0.006
FRCE:     .float 0.05
FRVOL:    .float 5.0

# --- song data -------------------------------------------------------------
# per bar instrument flags: 1 pad, 2 arp, 4 kick, 8 bass, 0x10 hats,
#                           0x20 snare, 0x40 lead, 0x80 snare roll
bartab:
        .byte 0x01,0x01,0x01,0x01, 0x03,0x03,0x03,0x03        # 0  intro
        .byte 0x0f,0x0f,0x0f,0x0f, 0x0f,0x0f,0x0f,0x0f        # 8  kick+bass
        .byte 0x3f,0x3f,0x3f,0x3f, 0x3f,0x3f,0x3f,0x3f        # 16 full beat
        .byte 0x7f,0x7f,0x7f,0x7f, 0x7f,0x7f,0x7f,0x7f        # 24 + lead
        .byte 0x03,0x03,0x03,0x03, 0x03,0x03,0x03,0x03        # 32 breakdown
        .byte 0x93,0x93,0x93,0x93, 0x9b,0x9b,0x9b,0x9b        # 40 build
        .byte 0x7f,0x7f,0x7f,0x7f, 0x7f,0x7f,0x7f,0x7f        # 48 drop
        .byte 0x7f,0x7f,0x7f,0x7f                             # 56
        .byte 0x1e,0x1e,0x1e,0x1e                             # 60 machine room
        .byte 0x3e,0x3e,0x3e,0x3e                             # 64 core charging
        .byte 0x03,0x03,0x03,0x03                             # 68 launch
        .byte 0x01,0x01,0x03,0x03                             # 72 orbit
        .byte 0x43,0x43,0x43,0x43                             # 76 sunrise
        .byte 0x43,0x7f,0x7f,0x7f                             # 80 moon landing
        .byte 0x43,0x43,0x03,0x01                             # 84 earthrise

# Am F C G  (pad/arp chord tones)
chords: .byte 57,60,64,69,  53,57,60,65,  55,60,64,67,  55,59,62,67
bassn:  .byte 45,41,36,43
arpseq: .byte 0,2,1,3, 2,0,3,1, 0,2,1,3, 2,3,1,2
# lead melody, 0 = hold, 255 = off
lead:   .byte 76,0,0,81, 0,0,84,0, 83,0,81,0, 76,0,0,0
        .byte 77,0,0,81, 0,0,84,0, 0,0,81,0, 79,0,77,0
        .byte 76,0,0,79, 0,0,84,0, 0,0,86,0, 88,0,0,0
        .byte 86,0,0,83, 0,0,79,0, 0,0,0,0, 255,0,0,0

title:    .asciz "hightower"
# ask for the discrete NVIDIA GPU on hybrid laptops (same as prime-run),
# never overriding what the user already set
env1n:    .asciz "__NV_PRIME_RENDER_OFFLOAD"
env1v:    .asciz "1"
env2n:    .asciz "__GLX_VENDOR_LIBRARY_NAME"
env2v:    .asciz "nvidia"
env3n:    .asciz "__VK_LAYER_NV_optimus"
env3v:    .asciz "NVIDIA_only"
nvjson:   .asciz "/usr/share/glvnd/egl_vendor.d/10_nvidia.json"
uname:    .asciz "U"
msg_gen:  .asciz "hightower :: synthesizing soundtrack..."
msg_wav:  .asciz "wrote hightower.wav"
msg_vid0: .asciz "hightower :: rendering 1080p60 video through ffmpeg..."
msg_vid:  .asciz "wrote hightower.mp4"
ffcmd:    .ascii "ffmpeg -loglevel error -stats -y -f rawvideo -pix_fmt rgb24 -s 1920x1080 -r 60 -i - "
          .ascii "-i hightower.wav -vf vflip -c:v libx264 -preset slow -crf 16 -x264-params aq-mode=3 -pix_fmt yuv420p "
          .asciz "-c:a aac -b:a 320k -shortest hightower.mp4"
wmode:    .asciz "w"
wavname:  .asciz "hightower.wav"
wbmode:   .asciz "wb"

wavhdr: .ascii "RIFF"
        .long  36 + NSAMP*8
        .ascii "WAVEfmt "
        .long  16
        .short 3, 2                     # IEEE float, stereo
        .long  SR, SR*8
        .short 8, 32
        .ascii "data"
        .long  NSAMP*8

shader_src:
        .incbin "build/shader.glsl"
        .byte 0
post_src:
        .incbin "build/post.glsl"
        .byte 0

# ===========================================================================
        .data
        .balign 8
srcptr: .quad shader_src
postptr:.quad post_src
maxh:   .long 1080                      # internal render height cap
aspec:  .long  SR                       # freq
        .short 0x8120                   # AUDIO_F32SYS
        .byte  2, 0                     # channels, silence
        .short 4096, 0                  # samples, padding
        .long  0                        # size
        .quad  0, 0                     # callback, userdata

# ===========================================================================
        .bss
        .balign 16
ntab:    .skip 128*4
dbufl:   .skip (DMASK+1)*4
dbufr:   .skip (DMASK+1)*4
padph:   .skip 6*4
padinc:  .skip 6*4
lph:     .skip 3*4
linc:    .skip 3*4
kenv: .skip 4
kpe:  .skip 4
kph:  .skip 4
senv: .skip 4
sph:  .skip 4
henv: .skip 4
hdec: .skip 4
hprev:.skip 4
benv: .skip 4
binc: .skip 4
binc2:.skip 4
bph:  .skip 4
bph2: .skip 4
by1:  .skip 4
by2:  .skip 4
pamp: .skip 4
ptgt: .skip 4
pc:   .skip 4
pl1:  .skip 4
pl2:  .skip 4
pr1:  .skip 4
pr2:  .skip 4
aenv: .skip 4
ainc: .skip 4
aph:  .skip 4
ay:   .skip 4
lamp: .skip 4
lgate:.skip 4
ly1:  .skip 4
ly2:  .skip 4
ry1:  .skip 4
ry2:  .skip 4
        .balign 8
musbuf: .skip 8
win:    .skip 8
t0:     .skip 8
pfreq:  .skip 8
uloc:   .skip 4
puloc:  .skip 4
prog:   .skip 4
pprog:  .skip 4
fbo:    .skip 4
tex:    .skip 4
ofbo:   .skip 4                         # post pass target: 0 = window, else video
orbo:   .skip 4
vmode:  .skip 4
iw:     .skip 4
ih:     .skip 4
allocw: .skip 4
alloch: .skip 4
adev:   .skip 4
ww:     .skip 4
wh:     .skip 4
status: .skip 4
event:  .skip 64
logbuf: .skip 4096

# ===========================================================================
        .text
        .globl main

# ---------------------------------------------------------------------------
#  on_step: trigger instruments for 16th step ebx
# ---------------------------------------------------------------------------
on_step:
        mov     eax, ebx
        shr     eax, 4                          # bar
        mov     ecx, ebx
        and     ecx, 15                         # step in bar
        lea     rdx, [rip+bartab]
        movzx   edx, byte ptr [rdx+rax]         # flags
        mov     esi, eax
        and     esi, 3                          # chord
        lea     r8, [rip+chords]
        lea     r8, [r8+rsi*4]
        lea     r9, [rip+ntab]
        lea     r10, [rip+padinc]

        # --- pad: 3 chord notes, 2 detuned saws each
        xor     edi, edi
1:      movzx   r11d, byte ptr [r8+rdi]
        movss   xmm0, [r9+r11*4]
        movss   xmm1, xmm0
        mulss   xmm0, [rip+FDETA]
        mulss   xmm1, [rip+FDETB]
        movss   [r10+rdi*8], xmm0
        movss   [r10+rdi*8+4], xmm1
        inc     edi
        cmp     edi, 3
        jb      1b
        xorps   xmm0, xmm0
        test    dl, 1
        jz      2f
        movss   xmm0, [rip+F1]
2:      movss   [rip+ptgt], xmm0
        movss   xmm0, [rip+FPC_LO]
        test    dl, 4
        jz      3f
        movss   xmm0, [rip+FPC_MID]
        test    dl, 0x40
        jz      3f
        movss   xmm0, [rip+FPC_HI]
3:      movss   [rip+pc], xmm0

        # --- kick on every beat
        test    dl, 4
        jz      4f
        test    cl, 3
        jnz     4f
        mov     r11d, 0x3f800000
        mov     [rip+kenv], r11d
        mov     [rip+kpe], r11d
        mov     dword ptr [rip+kph], 0
4:
        # --- snare on 2 and 4
        test    dl, 0x20
        jz      5f
        cmp     cl, 4
        je      51f
        cmp     cl, 12
        jne     5f
51:     mov     dword ptr [rip+senv], 0x3f800000
5:
        # --- snare roll (build-up): 4ths, 8ths, then 16ths
        test    dl, 0x80
        jz      6f
        mov     r11d, 3
        cmp     eax, 44
        jb      61f
        mov     r11d, 1
        cmp     eax, 46
        jb      61f
        xor     r11d, r11d
61:     test    ecx, r11d
        jnz     6f
        mov     r11d, eax
        sub     r11d, 40
        cvtsi2ss xmm0, r11d
        mulss   xmm0, [rip+FROLLK]
        addss   xmm0, [rip+FROLLB]
        movss   [rip+senv], xmm0
6:
        # --- hats: open on offbeat, closed elsewhere
        test    dl, 0x10
        jz      7f
        mov     r11d, ecx
        and     r11d, 3
        cmp     r11d, 2
        jne     71f
        mov     dword ptr [rip+henv], 0x3f800000
        movss   xmm0, [rip+FHOPEN]
        movss   [rip+hdec], xmm0
        jmp     7f
71:     movss   xmm0, [rip+FHCLV]
        movss   [rip+henv], xmm0
        movss   xmm0, [rip+FHCLOSE]
        movss   [rip+hdec], xmm0
7:
        # --- rolling bass on all non-kick 16ths
        test    dl, 8
        jz      8f
        test    cl, 3
        jz      8f
        lea     r11, [rip+bassn]
        movzx   r11d, byte ptr [r11+rsi]
        movss   xmm0, [r9+r11*4]
        movss   [rip+binc], xmm0
        mulss   xmm0, [rip+FBDET]
        movss   [rip+binc2], xmm0
        mov     dword ptr [rip+benv], 0x3f800000
8:
        # --- arpeggio
        test    dl, 2
        jz      9f
        lea     r11, [rip+arpseq]
        movzx   r11d, byte ptr [r11+rcx]
        movzx   r11d, byte ptr [r8+r11]
        add     r11d, 12
        movss   xmm0, [r9+r11*4]
        movss   [rip+ainc], xmm0
        mov     dword ptr [rip+aenv], 0x3f800000
9:
        # --- lead
        test    dl, 0x40
        jnz     10f
        mov     dword ptr [rip+lgate], 0
        ret
10:     mov     r11d, eax
        and     r11d, 3
        shl     r11d, 4
        add     r11d, ecx
        lea     rdi, [rip+lead]
        movzx   r11d, byte ptr [rdi+r11]
        test    r11d, r11d
        jz      12f
        cmp     r11d, 255
        jne     11f
        mov     dword ptr [rip+lgate], 0
        ret
11:     movss   xmm0, [r9+r11*4]
        movss   [rip+linc], xmm0
        movss   xmm1, xmm0
        mulss   xmm1, [rip+FLDA]
        movss   [rip+linc+4], xmm1
        mulss   xmm0, [rip+FLDB]
        movss   [rip+linc+8], xmm0
        mov     dword ptr [rip+lgate], 0x3f800000
12:     ret

# ---------------------------------------------------------------------------
#  synth: render the whole soundtrack into musbuf (stereo float)
# ---------------------------------------------------------------------------
synth:
        push    rbx
        push    r12
        push    r13
        push    r14
        push    r15

        # note -> phase increment table
        movss   xmm0, [rip+FINC0]
        lea     rdi, [rip+ntab]
        mov     ecx, 128
1:      movss   [rdi], xmm0
        mulss   xmm0, [rip+FSEMI]
        add     rdi, 4
        dec     ecx
        jnz     1b

        mov     r12, [rip+musbuf]
        xor     ebx, ebx                        # step
        xor     r14d, r14d                      # sample index
        mov     r15d, 0x1337                    # noise seed

.Lstep:
        call    on_step
        mov     r13d, STEP
.Lsamp:
        xorps   xmm14, xmm14                    # L
        xorps   xmm15, xmm15                    # R
        xorps   xmm9, xmm9                      # delay send

        # ---------------- kick
        movss   xmm0, [rip+kenv]
        comiss  xmm0, [rip+FEPS]
        jb      .Lnokick
        movss   xmm3, [rip+kpe]
        mulss   xmm3, [rip+FKPR]
        addss   xmm3, [rip+FKBASE]
        movss   xmm0, [rip+kph]
        addss   xmm0, xmm3
        WRAP    xmm0
        movss   [rip+kph], xmm0
        SINE
        mulss   xmm0, [rip+kenv]
        mulss   xmm0, [rip+FKVOL]
        addss   xmm14, xmm0
        addss   xmm15, xmm0
        DECAY   kenv, FKDEC
        DECAY   kpe, FKPDEC
.Lnokick:
        movss   xmm13, [rip+kenv]               # sidechain duck
        mulss   xmm13, [rip+FDUCK]
        movss   xmm0, [rip+F1]
        subss   xmm0, xmm13
        movaps  xmm13, xmm0

        # ---------------- snare
        movss   xmm0, [rip+senv]
        comiss  xmm0, [rip+FEPS]
        jb      .Lnosnare
        NOISE
        mulss   xmm0, [rip+FSNN]
        movaps  xmm3, xmm0
        OSC     sph, FSINC
        SINE
        mulss   xmm0, [rip+FSNT]
        addss   xmm0, xmm3
        mulss   xmm0, [rip+senv]
        mulss   xmm0, [rip+FSVOL]
        addss   xmm14, xmm0
        addss   xmm15, xmm0
        mulss   xmm0, [rip+FHALF]
        addss   xmm9, xmm0                      # a bit of snare into the delay
        DECAY   senv, FSDEC
.Lnosnare:

        # ---------------- hats
        movss   xmm0, [rip+henv]
        comiss  xmm0, [rip+FEPS]
        jb      .Lnohat
        NOISE
        movaps  xmm1, xmm0
        subss   xmm0, [rip+hprev]
        movss   [rip+hprev], xmm1
        mulss   xmm0, [rip+henv]
        mulss   xmm0, [rip+FHVOL]
        addss   xmm14, xmm0
        mulss   xmm0, [rip+FHR]
        addss   xmm15, xmm0
        DECAY   henv, hdec
.Lnohat:

        # ---------------- bass
        movss   xmm0, [rip+benv]
        comiss  xmm0, [rip+FEPS]
        jb      .Lnobass
        OSC     bph, binc
        SAW
        movaps  xmm4, xmm0
        OSC     bph2, binc2
        SAW
        addss   xmm4, xmm0
        mulss   xmm4, [rip+FHALF]
        movss   xmm5, [rip+benv]
        mulss   xmm5, [rip+FBFENV]
        addss   xmm5, [rip+FBFBASE]
        LP      xmm4, xmm5, by1
        LP      xmm4, xmm5, by2
        mulss   xmm4, [rip+benv]
        mulss   xmm4, [rip+FBVOL]
        mulss   xmm4, xmm13
        addss   xmm14, xmm4
        addss   xmm15, xmm4
        DECAY   benv, FBDEC
.Lnobass:

        # ---------------- pad (6 saws, stereo, 2-pole lowpass, pumping)
        movss   xmm0, [rip+ptgt]
        subss   xmm0, [rip+pamp]
        mulss   xmm0, [rip+FPATT]
        addss   xmm0, [rip+pamp]
        movss   [rip+pamp], xmm0
        comiss  xmm0, [rip+FEPS]
        jb      .Lnopad
        xorps   xmm4, xmm4
        xorps   xmm5, xmm5
        lea     rsi, [rip+padph]
        lea     rdi, [rip+padinc]
        xor     ecx, ecx
.Lpad:  movss   xmm0, [rsi+rcx*4]
        addss   xmm0, [rdi+rcx*4]
        WRAP    xmm0
        movss   [rsi+rcx*4], xmm0
        SAW
        test    ecx, 1
        jnz     1f
        addss   xmm4, xmm0
        jmp     2f
1:      addss   xmm5, xmm0
2:      inc     ecx
        cmp     ecx, 6
        jb      .Lpad
        movss   xmm6, [rip+pc]
        LP      xmm4, xmm6, pl1
        LP      xmm4, xmm6, pl2
        LP      xmm5, xmm6, pr1
        LP      xmm5, xmm6, pr2
        movss   xmm6, [rip+pamp]
        mulss   xmm6, [rip+FPVOL]
        mulss   xmm6, xmm13
        mulss   xmm4, xmm6
        mulss   xmm5, xmm6
        addss   xmm14, xmm4
        addss   xmm15, xmm5
.Lnopad:

        # ---------------- arp (pulse wave pluck -> delay)
        movss   xmm0, [rip+aenv]
        comiss  xmm0, [rip+FEPS]
        jb      .Lnoarp
        OSC     aph, ainc
        movss   xmm4, [rip+F1]
        comiss  xmm0, [rip+FPW]
        jb      1f
        xorps   xmm4, [rip+SIGNMASK]
1:      movss   xmm5, [rip+FAC]
        LP      xmm4, xmm5, ay
        mulss   xmm4, [rip+aenv]
        mulss   xmm4, [rip+FAVOL]
        addss   xmm9, xmm4
        mulss   xmm4, [rip+FADRY]
        addss   xmm14, xmm4
        addss   xmm15, xmm4
        DECAY   aenv, FADEC
.Lnoarp:

        # ---------------- lead (3-saw supersaw)
        movss   xmm0, [rip+lgate]
        subss   xmm0, [rip+lamp]
        mulss   xmm0, [rip+FLATT]
        addss   xmm0, [rip+lamp]
        movss   [rip+lamp], xmm0
        comiss  xmm0, [rip+FEPS]
        jb      .Lnolead
        OSC     lph, linc
        SAW
        movaps  xmm4, xmm0
        OSC     lph+4, linc+4
        SAW
        addss   xmm4, xmm0
        OSC     lph+8, linc+8
        SAW
        addss   xmm4, xmm0
        movss   xmm5, [rip+FLC]
        LP      xmm4, xmm5, ly1
        LP      xmm4, xmm5, ly2
        mulss   xmm4, [rip+lamp]
        mulss   xmm4, [rip+FLVOL]
        addss   xmm14, xmm4
        addss   xmm15, xmm4
        addss   xmm9, xmm4
.Lnolead:

        # ---------------- ping-pong delay
        mov     eax, r14d
        sub     eax, DLEN
        and     eax, DMASK
        mov     edx, r14d
        and     edx, DMASK
        lea     rsi, [rip+dbufl]
        lea     rdi, [rip+dbufr]
        movss   xmm4, [rsi+rax*4]               # dl
        movss   xmm5, [rdi+rax*4]               # dr
        movss   xmm0, xmm5
        mulss   xmm0, [rip+FDFB]
        addss   xmm0, xmm9
        movss   [rsi+rdx*4], xmm0
        movss   xmm0, xmm4
        mulss   xmm0, [rip+FDFB]
        movss   [rdi+rdx*4], xmm0
        mulss   xmm4, [rip+FDMIX]
        mulss   xmm5, [rip+FDMIX]
        addss   xmm14, xmm4
        addss   xmm15, xmm5

        # ---------------- launch rumble: lowpassed noise, bright at ignition,
        #                  darker and quieter as the rocket climbs away
        cmp     r14d, LAUNCH
        jb      .Lnolaunch
        mov     eax, r14d
        sub     eax, LAUNCH
        cvtsi2ss xmm6, eax
        mulss   xmm6, [rip+FRINV]
        minss   xmm6, [rip+F1]
        movss   xmm7, [rip+F1]
        subss   xmm7, xmm6                      # env = 1 - x
        NOISE
        movss   xmm5, xmm7
        mulss   xmm5, xmm7
        mulss   xmm5, [rip+FRCE]
        addss   xmm5, [rip+FRCB]                # cutoff falls with env^2
        LP      xmm0, xmm5, ry1
        LP      xmm0, xmm5, ry2
        mulss   xmm0, xmm7
        mulss   xmm0, [rip+FRVOL]
        addss   xmm14, xmm0
        mulss   xmm0, [rip+FHR]                 # slightly wider in stereo
        addss   xmm15, xmm0
.Lnolaunch:

        # ---------------- master: fade out, soft clip
        mov     eax, NSAMP
        sub     eax, r14d
        cvtsi2ss xmm6, eax
        mulss   xmm6, [rip+FINVFADE]
        minss   xmm6, [rip+F1]
        mulss   xmm6, [rip+FMASTER]
        mulss   xmm14, xmm6
        mulss   xmm15, xmm6
        movaps  xmm0, xmm14
        call    softclip
        movss   [r12], xmm0
        movaps  xmm0, xmm15
        call    softclip
        movss   [r12+4], xmm0
        add     r12, 8

        inc     r14d
        dec     r13d
        jnz     .Lsamp
        inc     ebx
        cmp     ebx, NSTEPS
        jb      .Lstep

        pop     r15
        pop     r14
        pop     r13
        pop     r12
        pop     rbx
        ret

# xmm0 -> tanh-ish(xmm0)      clobbers xmm1, xmm2
softclip:
        maxss   xmm0, [rip+FM3]
        minss   xmm0, [rip+F3]
        movaps  xmm1, xmm0
        mulss   xmm1, xmm1                      # x^2
        movaps  xmm2, xmm1
        addss   xmm1, [rip+F27]                 # 27 + x^2
        mulss   xmm0, xmm1
        mulss   xmm2, [rip+F9]
        addss   xmm2, [rip+F27]                 # 27 + 9x^2
        divss   xmm0, xmm2
        ret

# ---------------------------------------------------------------------------
#  main
# ---------------------------------------------------------------------------
main:
        push    rbp
        push    rbx
        push    r12
        push    r13
        push    r14
        push    r15
        sub     rsp, 8

        xor     ebx, ebx                        # mode char
        cmp     edi, 2
        jb      1f
        mov     rax, [rsi+8]
        movzx   ebx, byte ptr [rax+1]
1:
        mov     edi, NSAMP*2
        mov     esi, 4
        call    calloc
        mov     [rip+musbuf], rax
        lea     rdi, [rip+msg_gen]
        call    puts
        call    synth

        cmp     bl, 'o'
        je      2f
        cmp     bl, 'v'                         # -v: wav first, ffmpeg muxes it
        jne     .Lplay
2:      lea     rdi, [rip+wavname]
        lea     rsi, [rip+wbmode]
        call    fopen
        mov     r12, rax
        lea     rdi, [rip+wavhdr]
        mov     esi, 1
        mov     edx, 44
        mov     rcx, r12
        call    fwrite
        mov     rdi, [rip+musbuf]
        mov     esi, 8
        mov     edx, NSAMP
        mov     rcx, r12
        call    fwrite
        mov     rdi, r12
        call    fclose
        lea     rdi, [rip+msg_wav]
        call    puts
        cmp     bl, 'o'
        jne     .Lplay
        xor     eax, eax
        jmp     .Lexit

.Lplay:
        cmp     bl, 'l'                         # -l: low res (540p internal)
        jne     1f
        mov     dword ptr [rip+maxh], 540
1:      lea     rdi, [rip+nvjson]               # only if the NVIDIA driver exists
        xor     esi, esi                        # F_OK
        call    access
        test    eax, eax
        jnz     1f
        lea     rdi, [rip+env1n]
        lea     rsi, [rip+env1v]
        xor     edx, edx
        call    setenv
        lea     rdi, [rip+env2n]
        lea     rsi, [rip+env2v]
        xor     edx, edx
        call    setenv
        lea     rdi, [rip+env3n]
        lea     rsi, [rip+env3v]
        xor     edx, edx
        call    setenv
1:      mov     edi, 0x30                       # SDL_INIT_VIDEO | SDL_INIT_AUDIO
        call    SDL_Init
        mov     edi, 5                          # SDL_GL_DOUBLEBUFFER
        mov     esi, 1
        call    SDL_GL_SetAttribute

        lea     rdi, [rip+title]
        mov     esi, 0x2FFF0000                 # SDL_WINDOWPOS_CENTERED
        mov     edx, 0x2FFF0000
        mov     ecx, 1280
        mov     r8d, 720
        mov     r9d, 0x1003                     # OPENGL | FULLSCREEN_DESKTOP
        cmp     bl, 'w'
        jne     1f
        mov     r9d, 0x22                       # OPENGL | RESIZABLE
1:      cmp     bl, 'v'
        jne     1f
        mov     ecx, 1920
        mov     r8d, 1080
        mov     r9d, 0x0A                       # OPENGL | HIDDEN
1:      call    SDL_CreateWindow
        test    rax, rax
        jz      .Lsdlerr
        mov     [rip+win], rax
        mov     rdi, rax
        call    SDL_GL_CreateContext
        test    rax, rax
        jz      .Lsdlerr
        mov     edi, 1
        call    SDL_GL_SetSwapInterval
        xor     edi, edi
        call    SDL_ShowCursor

        # ---- shaders: the scene, and the post pass (bloom, lens, grain)
        lea     rdi, [rip+srcptr]
        call    mkprog
        mov     [rip+prog], eax
        mov     edi, eax
        lea     rsi, [rip+uname]
        call    glGetUniformLocation
        mov     [rip+uloc], eax
        lea     rdi, [rip+postptr]
        call    mkprog
        mov     [rip+pprog], eax
        mov     edi, eax
        lea     rsi, [rip+uname]
        call    glGetUniformLocation
        mov     [rip+puloc], eax
        mov     edi, 1
        lea     rsi, [rip+fbo]
        call    glGenFramebuffers
        mov     edi, 1
        lea     rsi, [rip+tex]
        call    glGenTextures

        # warm-up frame so the driver finishes compiling before music starts
        call    draw_black
        cmp     bl, 'v'
        je      .Lvideo

        # ---- audio
        xor     edi, edi
        xor     esi, esi
        lea     rdx, [rip+aspec]
        xor     ecx, ecx
        xor     r8d, r8d
        call    SDL_OpenAudioDevice
        mov     [rip+adev], eax
        mov     edi, eax
        mov     rsi, [rip+musbuf]
        mov     edx, NSAMP*8
        call    SDL_QueueAudio
        mov     edi, [rip+adev]
        xor     esi, esi
        call    SDL_PauseAudioDevice

        call    SDL_GetPerformanceFrequency
        cvtsi2sd xmm0, rax
        movsd   [rip+pfreq], xmm0
        call    SDL_GetPerformanceCounter
        mov     [rip+t0], rax

.Lframe:
        lea     rdi, [rip+event]
        call    SDL_PollEvent
        test    eax, eax
        jz      .Ldraw
        mov     eax, [rip+event]
        cmp     eax, 0x100                      # SDL_QUIT
        je      .Lquit
        cmp     eax, 0x300                      # SDL_KEYDOWN
        jne     .Lframe
        cmp     dword ptr [rip+event+20], 27    # SDLK_ESCAPE
        je      .Lquit
        jmp     .Lframe
.Ldraw:
        call    SDL_GetPerformanceCounter
        sub     rax, [rip+t0]
        cvtsi2sd xmm0, rax
        divsd   xmm0, [rip+pfreq]
        cvtsd2ss xmm0, xmm0
        comiss  xmm0, [rip+FEND]
        jae     .Lquit
        call    draw
        jmp     .Lframe

# ---- -v: render every frame at t = n/60 into an offscreen 1080p target and
#      pipe the raw pixels to ffmpeg, which muxes them with hightower.wav
.Lvideo:
        lea     rdi, [rip+msg_vid0]
        call    puts
        mov     edi, 1
        lea     rsi, [rip+ofbo]
        call    glGenFramebuffers
        mov     edi, 1
        lea     rsi, [rip+orbo]
        call    glGenRenderbuffers
        mov     edi, 0x8D41                     # GL_RENDERBUFFER
        mov     esi, [rip+orbo]
        call    glBindRenderbuffer
        mov     edi, 0x8D41
        mov     esi, 0x8058                     # GL_RGBA8
        mov     edx, 1920
        mov     ecx, 1080
        call    glRenderbufferStorage
        mov     edi, 0x8D40                     # GL_FRAMEBUFFER
        mov     esi, [rip+ofbo]
        call    glBindFramebuffer
        mov     edi, 0x8D40
        mov     esi, 0x8CE0                     # GL_COLOR_ATTACHMENT0
        mov     edx, 0x8D41
        mov     ecx, [rip+orbo]
        call    glFramebufferRenderbuffer
        mov     dword ptr [rip+vmode], 1
        mov     edi, 1920*1080*3
        call    malloc
        mov     r12, rax
        lea     rdi, [rip+ffcmd]
        lea     rsi, [rip+wmode]
        call    popen
        test    rax, rax
        jz      .Lsdlerr
        mov     r13, rax
        xor     r14d, r14d                      # frame number
.Lvframe:
        cvtsi2ss xmm0, r14d
        mulss   xmm0, [rip+FINV60]
        comiss  xmm0, [rip+FEND]
        jae     .Lvdone
        call    draw                            # leaves the video target bound
        mov     [rsp], r12                      # 7th argument: pixel buffer
        xor     edi, edi
        xor     esi, esi
        mov     edx, 1920
        mov     ecx, 1080
        mov     r8d, 0x1907                     # GL_RGB
        mov     r9d, 0x1401                     # GL_UNSIGNED_BYTE
        call    glReadPixels
        mov     rdi, r12
        mov     esi, 1
        mov     edx, 1920*1080*3
        mov     rcx, r13
        call    fwrite
        inc     r14d
        jmp     .Lvframe
.Lvdone:
        mov     rdi, r13
        call    pclose
        lea     rdi, [rip+msg_vid]
        call    puts
        jmp     .Lquit

.Lsdlerr:
        call    SDL_GetError
        mov     rdi, rax
        call    puts
        mov     eax, 1
        jmp     .Lexit
.Lquit:
        call    SDL_Quit
        xor     eax, eax
.Lexit:
        add     rsp, 8
        pop     r15
        pop     r14
        pop     r13
        pop     r12
        pop     rbx
        pop     rbp
        ret

# rdi = address of a source pointer -> eax = linked program
# (prints the log and exits on a compile error)
mkprog:
        push    rbx
        push    r12
        push    r13
        mov     r13, rdi
        mov     edi, 0x8B30                     # GL_FRAGMENT_SHADER
        call    glCreateShader
        mov     r12d, eax
        mov     edi, r12d
        mov     esi, 1
        mov     rdx, r13
        xor     ecx, ecx
        call    glShaderSource
        mov     edi, r12d
        call    glCompileShader
        mov     edi, r12d
        mov     esi, 0x8B81                     # GL_COMPILE_STATUS
        lea     rdx, [rip+status]
        call    glGetShaderiv
        cmp     dword ptr [rip+status], 0
        jne     1f
        mov     edi, r12d
        mov     esi, 4096
        xor     edx, edx
        lea     rcx, [rip+logbuf]
        call    glGetShaderInfoLog
        lea     rdi, [rip+logbuf]
        call    puts
        mov     edi, 1
        call    exit
1:      call    glCreateProgram
        mov     ebx, eax
        mov     edi, ebx
        mov     esi, r12d
        call    glAttachShader
        mov     edi, ebx
        call    glLinkProgram
        mov     eax, ebx
        pop     r13
        pop     r12
        pop     rbx
        ret

# draw one frame at t = 0
draw_black:
        xorps   xmm0, xmm0
# draw one frame at time xmm0: render at capped resolution into an FBO,
# then scale up to the window with a linear blit
draw:
        push    rbx
        sub     rsp, 48                         # 4 stack args + saved time
        movss   [rsp+32], xmm0
        mov     rdi, [rip+win]
        lea     rsi, [rip+ww]
        lea     rdx, [rip+wh]
        call    SDL_GL_GetDrawableSize
        cmp     dword ptr [rip+vmode], 0
        je      1f
        mov     dword ptr [rip+ww], 1920
        mov     dword ptr [rip+wh], 1080
1:      mov     ecx, [rip+wh]
        test    ecx, ecx
        jz      .Ldone                          # minimized
        mov     eax, [rip+maxh]
        cmp     ecx, eax
        cmovb   eax, ecx                        # ih = min(wh, maxh)
        mov     [rip+ih], eax
        imul    eax, [rip+ww]
        xor     edx, edx
        div     ecx                             # iw = ww * ih / wh
        mov     [rip+iw], eax
        cmp     eax, [rip+allocw]
        jne     1f
        mov     eax, [rip+ih]
        cmp     eax, [rip+alloch]
        je      2f
1:      mov     eax, [rip+iw]
        mov     [rip+allocw], eax
        mov     eax, [rip+ih]
        mov     [rip+alloch], eax
        mov     edi, 0x0DE1                     # GL_TEXTURE_2D
        mov     esi, [rip+tex]
        call    glBindTexture
        mov     qword ptr [rsp], 0x1908         # GL_RGBA
        mov     qword ptr [rsp+8], 0x1406       # GL_FLOAT
        mov     qword ptr [rsp+16], 0           # no pixels
        mov     edi, 0x0DE1
        xor     esi, esi
        mov     edx, 0x881A                     # GL_RGBA16F
        mov     ecx, [rip+iw]
        mov     r8d, [rip+ih]
        xor     r9d, r9d
        call    glTexImage2D
        mov     edi, 0x0DE1
        mov     esi, 0x2801                     # GL_TEXTURE_MIN_FILTER
        mov     edx, 0x2703                     # GL_LINEAR_MIPMAP_LINEAR
        call    glTexParameteri
        mov     edi, 0x0DE1
        mov     esi, 0x2802                     # GL_TEXTURE_WRAP_S
        mov     edx, 0x812F                     # GL_CLAMP_TO_EDGE
        call    glTexParameteri
        mov     edi, 0x0DE1
        mov     esi, 0x2803                     # GL_TEXTURE_WRAP_T
        mov     edx, 0x812F
        call    glTexParameteri
        mov     edi, 0x8D40                     # GL_FRAMEBUFFER
        mov     esi, [rip+fbo]
        call    glBindFramebuffer
        mov     edi, 0x8D40
        mov     esi, 0x8CE0                     # GL_COLOR_ATTACHMENT0
        mov     edx, 0x0DE1
        mov     ecx, [rip+tex]
        xor     r8d, r8d
        call    glFramebufferTexture2D
        # pass 1: the scene into the texture at capped resolution
2:      mov     edi, 0x8D40
        mov     esi, [rip+fbo]
        call    glBindFramebuffer
        xor     edi, edi
        xor     esi, esi
        mov     edx, [rip+iw]
        mov     ecx, [rip+ih]
        call    glViewport
        mov     edi, [rip+prog]
        call    glUseProgram
        mov     edi, [rip+uloc]
        movss   xmm0, [rsp+32]
        cvtsi2ss xmm1, dword ptr [rip+iw]
        cvtsi2ss xmm2, dword ptr [rip+ih]
        xorps   xmm3, xmm3
        call    glUniform4f
        mov     edi, -1
        mov     esi, -1
        mov     edx, 1
        mov     ecx, 1
        call    glRecti
        # pass 2: mipmaps for the bloom, then post-process up to the window
        mov     edi, 0x8D40
        mov     esi, [rip+ofbo]                 # 0, or the video target
        call    glBindFramebuffer
        mov     edi, 0x0DE1
        mov     esi, [rip+tex]
        call    glBindTexture
        mov     edi, 0x0DE1
        call    glGenerateMipmap
        xor     edi, edi
        xor     esi, esi
        mov     edx, [rip+ww]
        mov     ecx, [rip+wh]
        call    glViewport
        mov     edi, [rip+pprog]
        call    glUseProgram
        mov     edi, [rip+puloc]
        movss   xmm0, [rsp+32]
        cvtsi2ss xmm1, dword ptr [rip+ww]
        cvtsi2ss xmm2, dword ptr [rip+wh]
        xorps   xmm3, xmm3
        call    glUniform4f
        mov     edi, -1
        mov     esi, -1
        mov     edx, 1
        mov     ecx, 1
        call    glRecti
        cmp     dword ptr [rip+vmode], 0
        jne     .Ldone
        mov     rdi, [rip+win]
        call    SDL_GL_SwapWindow
.Ldone:
        add     rsp, 48
        pop     rbx
        ret

        .section .note.GNU-stack,"",@progbits
