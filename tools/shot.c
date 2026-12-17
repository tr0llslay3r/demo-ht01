// Headless frame renderer for testing the shader: shot shader.glsl W H out_prefix t1 t2 ...
#include <EGL/egl.h>
#include <GL/gl.h>
#include <GL/glext.h>
#include <stdio.h>
#include <stdlib.h>
int main(int c, char **v) {
  int W = atoi(v[2]), H = atoi(v[3]);
  EGLDisplay d = eglGetDisplay(EGL_DEFAULT_DISPLAY);
  eglInitialize(d, 0, 0);
  EGLint ca[] = {EGL_SURFACE_TYPE, EGL_PBUFFER_BIT, EGL_RENDERABLE_TYPE, EGL_OPENGL_BIT,
                 EGL_RED_SIZE, 8, EGL_GREEN_SIZE, 8, EGL_BLUE_SIZE, 8, EGL_NONE};
  EGLConfig cf; EGLint n;
  eglChooseConfig(d, ca, &cf, 1, &n);
  EGLint pa[] = {EGL_WIDTH, W, EGL_HEIGHT, H, EGL_NONE};
  EGLSurface s = eglCreatePbufferSurface(d, cf, pa);
  eglBindAPI(EGL_OPENGL_API);
  EGLContext ctx = eglCreateContext(d, cf, EGL_NO_CONTEXT, 0);
  eglMakeCurrent(d, s, s, ctx);
  printf("%s\n", glGetString(GL_RENDERER));
  FILE *f = fopen(v[1], "rb"); static char src[200000]; src[fread(src, 1, sizeof src - 1, f)] = 0;
  const char *p = src;
  GLuint sh = glCreateShader(GL_FRAGMENT_SHADER);
  glShaderSource(sh, 1, &p, 0); glCompileShader(sh);
  GLint ok; glGetShaderiv(sh, GL_COMPILE_STATUS, &ok);
  if (!ok) { char log[8192]; glGetShaderInfoLog(sh, 8192, 0, log); puts(log); return 1; }
  GLuint pr = glCreateProgram(); glAttachShader(pr, sh); glLinkProgram(pr); glUseProgram(pr);
  GLint loc = glGetUniformLocation(pr, "U");
  glViewport(0, 0, W, H);
  unsigned char *buf = malloc(W * H * 3);
  for (int i = 5; i < c; i++) {
    float t = atof(v[i]);
    glUniform4f(loc, t, W, H, 0);
    glRecti(-1, -1, 1, 1);
    glFinish();
    glReadPixels(0, 0, W, H, GL_RGB, GL_UNSIGNED_BYTE, buf);
    char fn[256]; sprintf(fn, "%s_%06.2f.ppm", v[4], t);
    FILE *o = fopen(fn, "wb"); fprintf(o, "P6 %d %d 255\n", W, H);
    for (int y = H - 1; y >= 0; y--) fwrite(buf + y * W * 3, 1, W * 3, o);
    fclose(o);
  }
  return 0;
}
