# hightower - 64k intro for Linux x86-64
AS      ?= as
CC      ?= gcc
LIBS    = -lSDL2 -lGL

all: hightower hightower.packed

build/text.glsl: tools/genfont.py
	@mkdir -p build
	python3 tools/genfont.py $@

build/shader.glsl: src/header.glsl build/text.glsl src/tower.frag tools/minify.py
	python3 tools/minify.py $@ src/header.glsl build/text.glsl src/tower.frag

build/post.glsl: src/header.glsl src/post.frag tools/minify.py
	@mkdir -p build
	python3 tools/minify.py $@ src/header.glsl src/post.frag

build/hightower.o: src/hightower.s build/shader.glsl build/post.glsl
	$(AS) --64 -o $@ src/hightower.s

hightower: build/hightower.o
	$(CC) -no-pie -o $@ build/hightower.o $(LIBS) -s -Wl,--build-id=none -Wl,-z,norelro -Wl,--hash-style=gnu
	@ls -l $@

# self-extracting xz dropper (the classic linux intro packing trick)
hightower.packed: hightower tools/pack.sh
	sh tools/pack.sh hightower $@
	@ls -l $@

shot: tools/shot.c
	$(CC) -O2 -DGL_GLEXT_PROTOTYPES -o build/shot tools/shot.c -lEGL -lGL

wav: hightower
	./hightower -o

# render the whole intro offline to hightower.mp4 (1080p60, needs ffmpeg)
video: hightower
	./hightower -v

clean:
	rm -f build/*.o build/*.glsl build/payload.xz build/stub hightower hightower.packed hightower.wav hightower.mp4

.PHONY: all clean wav video shot
