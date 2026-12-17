#!/usr/bin/env python3
"""Generate src/text.glsl: 5x5 pixel font + demo text lines as GLSL const arrays.

Bit layout per glyph: bit (row*5 + col), row 0 = top, col 0 = left.
"""
import sys

G = {
' ': ["     ","     ","     ","     ","     "],
'!': ["  #  ","  #  ","  #  ","     ","  #  "],
'*': ["     "," # # ","  #  "," # # ","     "],
'+': ["     ","  #  "," ### ","  #  ","     "],
',': ["     ","     ","     ","  #  "," #   "],
'-': ["     ","     "," ### ","     ","     "],
'.': ["     ","     ","     ","     ","  #  "],
'/': ["    #","   # ","  #  "," #   ","#    "],
'0': [" ### ","#  ##","# # #","##  #"," ### "],
'1': ["  #  "," ##  ","  #  ","  #  "," ### "],
'2': ["#### ","    #"," ### ","#    ","#####"],
'3': ["#### ","    #"," ### ","    #","#### "],
'4': ["#   #","#   #","#####","    #","    #"],
'5': ["#####","#    ","#### ","    #","#### "],
'6': [" ### ","#    ","#### ","#   #"," ### "],
'7': ["#####","    #","   # ","  #  ","  #  "],
'8': [" ### ","#   #"," ### ","#   #"," ### "],
'9': [" ### ","#   #"," ####","    #"," ### "],
':': ["     ","  #  ","     ","  #  ","     "],
'A': [" ### ","#   #","#####","#   #","#   #"],
'B': ["#### ","#   #","#### ","#   #","#### "],
'C': [" ####","#    ","#    ","#    "," ####"],
'D': ["#### ","#   #","#   #","#   #","#### "],
'E': ["#####","#    ","#### ","#    ","#####"],
'F': ["#####","#    ","#### ","#    ","#    "],
'G': [" ####","#    ","#  ##","#   #"," ### "],
'H': ["#   #","#   #","#####","#   #","#   #"],
'I': [" ### ","  #  ","  #  ","  #  "," ### "],
'J': ["  ###","    #","    #","#   #"," ### "],
'K': ["#   #","#  # ","###  ","#  # ","#   #"],
'L': ["#    ","#    ","#    ","#    ","#####"],
'M': ["#   #","## ##","# # #","#   #","#   #"],
'N': ["#   #","##  #","# # #","#  ##","#   #"],
'O': [" ### ","#   #","#   #","#   #"," ### "],
'P': ["#### ","#   #","#### ","#    ","#    "],
'Q': [" ### ","#   #","# # #","#  # "," ## #"],
'R': ["#### ","#   #","#### ","#  # ","#   #"],
'S': [" ####","#    "," ### ","    #","#### "],
'T': ["#####","  #  ","  #  ","  #  ","  #  "],
'U': ["#   #","#   #","#   #","#   #"," ### "],
'V': ["#   #","#   #","#   #"," # # ","  #  "],
'W': ["#   #","#   #","# # #","## ##","#   #"],
'X': ["#   #"," # # ","  #  "," # # ","#   #"],
'Y': ["#   #"," # # ","  #  ","  #  ","  #  "],
'Z': ["#####","   # ","  #  "," #   ","#####"],
}

# (text) -- order matters, index used by shader
LINES = [
    "A HIGHTOWER PRODUCTION",                       # 0
    "HIGHTOWER",                                    # 1
    "X86-64 ASSEMBLER + GLSL IN 14 KB",             # 2
    "CODE + SYNTH + SHADERS",                       # 3
    "REACH FOR THE SKY",                            # 4
    "GREETINGS TO  FARBRAUSCH * CONSPIRACY * FAIRLIGHT * "
    "ASD * MERCURY * LOONIES * TBC * LNX * RAZOR 1911 * "
    "AND ALL LINUX SCENERS   * * *   THIS INTRO WAS WRITTEN BY CLAUDE OPUS 5.5, "
    "AN AI MADE BY ANTHROPIC: THE X86-64 ASSEMBLY, THE SOFTSYNTH, THE MUSIC, "
    "THE RAYMARCHER AND EVEN THE FONT YOU ARE READING   * * *",  # 5
    "THE END",                                      # 6
    "HT-01",                                        # 7
    "BY CLAUDE, AN AI MADE BY ANTHROPIC",           # 8
    "IGNITION SEQUENCE",                            # 9
    "ONE SMALL STEP FOR A TOWER",                   # 10
    "0123456789",                                   # 11 countdown digits
    "NO SAMPLES. NO TEXTURES.",                     # 12
]

def glyph_bits(ch):
    rows = G[ch]
    v = 0
    for r, row in enumerate(rows):
        assert len(row) == 5, (ch, row)
        for c, x in enumerate(row):
            if x == '#':
                v |= 1 << (r * 5 + c)
    return v

chars = sorted(G.keys())
index = {c: i for i, c in enumerate(chars)}
font = [glyph_bits(c) for c in chars]

tx, offs = [], []
for s in LINES:
    offs.append((len(tx), len(s)))
    tx += [index[c] for c in s]

out = []
out.append("const int F[%d]=int[%d](%s);" % (len(font), len(font), ",".join(map(str, font))))
out.append("const int X[%d]=int[%d](%s);" % (len(tx), len(tx), ",".join(map(str, tx))))
for i, (o, l) in enumerate(offs):
    out.append("#define L%d %d,%d" % (i, o, l))
    out.append("#define N%d %d" % (i, l))
    out.append("#define O%d %d" % (i, o))
open(sys.argv[1], "w").write("\n".join(out) + "\n")
