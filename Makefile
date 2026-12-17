# ht-01 - 64k intro for Linux x86-64
AS      ?= as
CC      ?= gcc
LIBS    = -lSDL2 -lGL

all: ht-01 ht-01.packed

build/text.glsl: tools/genfont.py
	@mkdir -p build
	python3 tools/genfont.py $@

build/shader.glsl: src/header.glsl build/text.glsl src/tower.frag tools/minify.py
	python3 tools/minify.py $@ src/header.glsl build/text.glsl src/tower.frag

build/post.glsl: src/header.glsl src/post.frag tools/minify.py
	@mkdir -p build
	python3 tools/minify.py $@ src/header.glsl src/post.frag

build/ht-01.o: src/ht-01.s build/shader.glsl build/post.glsl
	$(AS) --64 -o $@ src/ht-01.s

ht-01: build/ht-01.o
	$(CC) -no-pie -o $@ build/ht-01.o $(LIBS) -s -Wl,--build-id=none -Wl,-z,norelro -Wl,--hash-style=gnu
	@ls -l $@

# self-extracting xz dropper (the classic linux intro packing trick)
ht-01.packed: ht-01 tools/pack.sh
	sh tools/pack.sh ht-01 $@
	@ls -l $@

shot: tools/shot.c
	$(CC) -O2 -DGL_GLEXT_PROTOTYPES -o build/shot tools/shot.c -lEGL -lGL

wav: ht-01
	./ht-01 -o

# render the whole intro offline to ht-01.mp4 (1080p60, needs ffmpeg)
video: ht-01
	./ht-01 -v

clean:
	rm -f build/*.o build/*.glsl build/payload.xz build/stub ht-01 ht-01.packed ht-01.wav ht-01.mp4

.PHONY: all clean wav video shot
