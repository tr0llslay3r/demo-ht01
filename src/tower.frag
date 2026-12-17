// hightower :: fragment shader
// U = (time, width, height, 0)
uniform vec4 U;

float T, K, LT, TW, SP, LIT, CH, RON, WH;
int S;
vec3 G, TQ;
float M, TD, LF, FL, TA, SM, SA;
float mh(vec2 p);

const float H = 48.;

mat2 R(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float h1(float n){ return fract(sin(n * 91.7) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// sine-free 2D hash: no diagonal line patterns, used for stars and craters
float hq(vec2 p){ vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float bx(vec3 p, vec3 b){ vec3 q = abs(p) - b; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.); }

// ---------------------------------------------------------------- text
float px(ivec2 c, int o, int l){
    if (c.x < 0 || c.y < 0 || c.y > 4 || c.x >= l * 6) return 0.;
    int ci = c.x / 6, cx = c.x - ci * 6;
    if (cx > 4) return 0.;
    int g = F[X[o + ci]];
    return float((g >> ((4 - c.y) * 5 + cx)) & 1);
}

// returns (core, glow)
vec2 txt(vec2 uv, int o, int l, float sz, vec2 pos){
    vec2 p = (uv - pos) / sz + vec2(float(l) * 3. - .5, 2.5);
    ivec2 c = ivec2(floor(p));
    vec2 f = fract(p);
    float core = 0., gl = 0.;
    for (int y = -1; y <= 1; y++)
    for (int x = -1; x <= 1; x++){
        if (px(c + ivec2(x, y), o, l) > 0.){
            vec2 d = abs(f - .5 - vec2(x, y));
            float bd = length(max(d - .36, 0.));
            core = max(core, smoothstep(.08, 0., bd));
            gl += exp(-bd * 4.);
        }
    }
    return vec2(core, gl);
}

// ---------------------------------------------------------------- space
// sine-free hash: stays stable for large inputs on every GPU
float hs(float p){ p = fract(p * .1031); p *= p + 33.33; return fract(p * (p + p)); }
float n3(vec3 p){
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    float n = dot(i, vec3(1., 57., 113.));
    return mix(mix(mix(hs(n), hs(n + 1.), f.x), mix(hs(n + 57.), hs(n + 58.), f.x), f.y),
               mix(mix(hs(n + 113.), hs(n + 114.), f.x), mix(hs(n + 170.), hs(n + 171.), f.x), f.y), f.z);
}
float fb(vec3 p){
    float a = .5, s = 0.;
    for (int i = 0; i < 5; i++){ s += a * n3(p); p = p * 2.03 + 1.7; a *= .5; }
    return s;
}

const float PR = 50.;           // planet radius, centre at (0, -PR, 0)

// glow of a point q seen along ray (ro, rd)
float pg(vec3 ro, vec3 rd, vec3 q, float k){
    vec3 v = q - ro;
    return dot(v, rd) > 0. ? exp(-length(cross(v, rd)) / length(v) * k) : 0.;
}

vec3 stars(vec3 rd){
    vec2 sc = vec2(atan(rd.z, rd.x), asin(rd.y)) * 300., ci = floor(sc);
    vec2 sp = vec2(hq(ci + 11.), hq(ci + 37.)) * .7 + .15;
    float st = step(.9975, hq(ci)) * pow(hq(ci + 5.), 2.) * smoothstep(.35, .05, length(fract(sc) - sp)) * 1.6;
    float mw = fb(rd * 4.) * exp(-abs(dot(rd, normalize(vec3(.5, .8, .3)))) * 5.);
    return vec3(st) * .9 + vec3(.35, .3, .6) * mw * mw * .25;
}

vec3 space(vec3 ro, vec3 rd, vec3 fw, vec3 rt, vec3 up){
    vec3 C = vec3(0, -PR, 0), oc = ro - C;
    // sun: rises over the limb on bar 68 (LT = 8)
    float el = radians(-24.6 + (LT - 8.) * .9);
    vec3 L = normalize(vec3(sin(LT * .01) * .2, sin(el), -cos(el)));
    float b = dot(oc, rd), c = dot(oc, oc) - PR * PR, ds = b * b - c;
    float th = ds > 0. ? -b - sqrt(ds) : -1.;
    // altitude of the ray's closest approach and the light there
    float qa = sqrt(max(dot(oc, oc) - b * b, 0.)) - PR;
    vec3 qn = normalize(oc - rd * b);
    float lit = dot(qn, L);
    vec3 ac = mix(vec3(1., .3, .08), vec3(.25, .5, 1.), smoothstep(-.02, .25, lit)) * smoothstep(-.3, .05, lit);
    float ph = pow(max(dot(rd, L), 0.), 6.);
    vec3 col;

    if (th > 0.){
        // ---- planet surface
        vec3 n = normalize(oc + rd * th);
        vec3 np = n; np.yz *= R(T * .012); np.xz *= R(.6);
        float land = smoothstep(.5, .56, fb(np * 2.6));
        float cl = smoothstep(.52, .8, fb(np * 5. + vec3(T * .015, 0, 0)));
        float dif = max(dot(n, L), 0.);
        float ngt = smoothstep(.08, -.06, dot(n, L));
        vec3 day = mix(vec3(.01, .04, .12), vec3(.1, .11, .06), land);
        day = mix(day, vec3(.8), cl);
        col = day * dif * mix(vec3(1., .5, .25), vec3(1.), smoothstep(0., .3, dif)) * 1.4;
        // city lights on the night side, the home city pulses with the beacon
        float ci = land * smoothstep(.5, .75, fb(np * 12.)) * smoothstep(.72, .9, n3(np * 320.));
        col += vec3(1., .6, .28) * ci * (1. - cl * .8) * ngt * 2.5;
        vec3 hd = normalize(vec3(.05, 1., .32));
        float hm = exp(-length(n - hd) * 120.);
        col += vec3(.4, .8, 1.) * hm * 3. * ngt + vec3(1., .25, .1) * step(.5, fract(T)) * exp(-length(n - hd) * 400.) * 4.;
        // atmosphere seen against the ground
        float fr = pow(1. - max(dot(n, -rd), 0.), 6.);
        float gl = dot(n, L);
        vec3 ag = mix(vec3(1., .3, .08), vec3(.25, .5, 1.), smoothstep(-.02, .25, gl)) * smoothstep(-.2, .05, gl);
        col += ag * fr * .5 + vec3(1., .4, .1) * ph * pow(fr, 3.) * 1.5;
    } else {
        // ---- space: stars, milky way, sun
        col = stars(rd);
        float sd = dot(rd, L);
        col += vec3(1., .95, .85) * (smoothstep(.99955, .9997, sd) * 30. + exp((sd - 1.) * 900.) * 4.);
        // atmosphere rim above the limb
        col += ac * exp(-max(qa, 0.) * 2.5) * 1.2 + vec3(1., .45, .15) * ph * exp(-max(qa, 0.) * 1.5) * 2.;
    }
    col += vec3(1., .5, .2) * pow(max(dot(rd, L), 0.), 60.) * .4 * smoothstep(5., 8., LT);

    // ---- aurora: curtains in a shell above the night side
    float h0 = th > 0. ? th : 1e3;
    float bo = dot(oc, rd), co = dot(oc, oc) - (PR + 1.6) * (PR + 1.6);
    float t1 = -bo + sqrt(max(bo * bo - co, 0.));
    float te = min(t1, h0), dt = te / 28.;
    vec3 au = vec3(0);
    vec3 AX = normalize(vec3(.15, .5, -1.));
    for (int i = 0; i < 28; i++){
        vec3 q = oc + rd * (float(i) + h1(rd.x * 99. + rd.y * 7.)) * dt;
        float al = length(q) - PR;
        vec3 qn2 = q / length(q);
        float v = dot(qn2, AX) - .58 - .025 * sin(qn2.x * 18. + T * .4) - .012 * sin(qn2.x * 47. - T * .9);
        float cu = (exp(-abs(v) * 160.) + .6 * exp(-abs(v + .035) * 220.)) * smoothstep(.25, .45, al) * exp(-max(al - .45, 0.) * 1.6);
        cu *= .45 + .55 * pow(.5 + .5 * sin(qn2.x * 520. + qn2.z * 90. + 3. * sin(qn2.x * 60. + T) + T * 2.), 3.);
        au += mix(vec3(.1, 1., .4), vec3(.9, .2, .8), smoothstep(.5, 1.4, al)) * cu;
    }
    col += au * dt * .5 * (1. - smoothstep(6., 12., LT) * .7);

    // ---- the rocket, on its way to the horizon
    vec3 rp = ro + vec3(-5. + LT * 1.3, -2.2 + LT * .55, -16. - LT * .6);
    vec3 tv = normalize(vec3(-1.3, -.55, .6));
    float rk = 0.;
    for (int i = 0; i < 32; i++) rk += pg(ro, rd, rp + tv * float(i) * (.04 + float(i) * .004), 700. - float(i) * 14.) * (1. - float(i) / 32.) * .4;
    col += vec3(1., .55, .2) * rk * .8 + vec3(1.) * pg(ro, rd, rp, 1500.) * 3.;

    // ---- lens flare on sunrise: anamorphic streak + ghosts
    float bl = dot(oc, L);
    float vis = bl > 0. ? 1. : smoothstep(-.03, .1, sqrt(max(dot(oc, oc) - bl * bl, 0.)) - PR);
    if (dot(L, fw) > 0.){
        vec2 sp = vec2(dot(L, rt), dot(L, up)) / dot(L, fw) * 1.6;
        vec2 uv = vec2(dot(rd, rt), dot(rd, up)) / dot(rd, fw) * 1.6;
        vec2 d = uv - sp;
        vec3 fl = vec3(.5, .7, 1.) * exp(-abs(d.y) * 120.) * exp(-abs(d.x) * 1.2) * .8;
        col += fl * vis * (1. + 2. * exp(-max(LT - 8., 0.) * 1.5));
    }
    return col;
}

// ---------------------------------------------------------------- machine room
// inside the tower: an endless Menger lattice around a shaft, the core charging
float CG;

float mg(vec3 p){
    vec3 q = p / 4.;
    float d = -1e3, s = 1.;
    for (int i = 0; i < 4; i++){
        vec3 a = mod(q * s, 2.) - 1.;
        s *= 3.;
        vec3 r = abs(1. - 3. * abs(a));
        d = max(d, (min(max(r.x, r.y), min(max(r.y, r.z), max(r.z, r.x))) - 1.) / s);
    }
    return max(d * 4., 3.2 - length(p.xz));
}

vec3 machine(vec3 ro, vec3 rd){
    float t = .02;
    vec3 g = vec3(0);
    for (int i = 0; i < 130; i++){
        vec3 p = ro + rd * t;
        float d = mg(p), cd = length(p.xz) - .2;
        float st = min(d * .8, max(cd * .6, .05));
        float fl = .6 + .4 * sin(p.y * 2. - T * 12.);
        g += vec3(.3, .7, 1.) * exp(-max(cd, 0.) * 6.) * st * (.15 + CG * 1.2) * fl * (1. + K * 2.);
        if (d < .002 * t || t > 70.) break;
        t += st;
    }
    vec3 col = vec3(0);
    if (t < 70.){
        vec3 p = ro + rd * t;
        vec2 e = vec2(.003, 0);
        vec3 n = normalize(vec3(mg(p + e.xyy) - mg(p - e.xyy), mg(p + e.yxy) - mg(p - e.yxy), mg(p + e.yyx) - mg(p - e.yyx)));
        vec3 lv = vec3(-p.x, 0, -p.z);
        float ld = length(lv); lv /= ld;
        float dif = max(dot(n, lv), 0.) / (1. + ld * ld * .015);
        float sp = pow(max(dot(reflect(rd, n), lv), 0.), 30.);
        // circuit traces on the faces: energy pulses climb towards the top
        vec3 c3 = abs(fract(p * 2.) - .5), an = abs(n);
        float tl = an.x > .5 ? min(c3.y, c3.z) : an.y > .5 ? min(c3.x, c3.z) : min(c3.x, c3.y);
        vec3 cl = floor(p * 2.);
        float on = step(.7, h2(cl.xz + cl.y * 7.31));
        float pu = exp(-fract(p.y * .08 - T * .5 + h2(cl.xz) * .3) * 5.);
        vec3 tc = mix(vec3(1., .45, .1), vec3(.3, .8, 1.), step(.75, h2(cl.zy)));
        col = vec3(.045, .05, .065) * (dif * (.5 + CG * 3.) + .06) + vec3(.6, .8, 1.) * sp * dif * (.3 + CG);
        col += tc * smoothstep(.04, .0, tl) * on * (.15 + pu * 2. * (.3 + CG)) * (1. + K);
        col = mix(col, vec3(.0, .004, .01), 1. - exp(-t * .06));
    }
    return col + g;
}

// ---------------------------------------------------------------- moon
vec3 LP;            // where the crown touches down
vec2 RO;            // camera ground position: small craters fade out with distance
float ML;           // distance to the lander from the last mm() call

// one crater in some of the cells, placed anywhere it still fits inside its cell
float crat(vec2 p, float fill){
    vec2 id = floor(p), f = fract(p) - .5;
    if (hq(id) > fill) return 0.;
    vec2 o = (vec2(hq(id + 17.3), hq(id + 41.9)) - .5) * .5;
    float r = min(.1 + .24 * hq(id + 7.7), (.5 - max(abs(o.x), abs(o.y))) / 1.4);
    float d = length(f - o) / r;
    return r * (d < 1. ? mix(-.5, .15, d * d) : .15 * exp(-(d - 1.) * 6.));
}

float mh(vec2 p){
    // detail smaller than a pixel only shimmers: fade the small craters out with distance
    float dc = length(p - RO);
    // every layer on its own rotated grid, so no crater rows line up
    return crat(R(.4) * p * .1, .8) * 10.
         + crat(R(1.3) * p * .37 + 3., .5) * 2.7 * clamp(2. - dc * .022, 0., 1.)
         + crat(R(2.3) * p * 1.1 + 7., .35) * .91 * clamp(1.5 - dc * .06, 0., 1.);
}

float sgd(vec3 p, vec3 a, vec3 b){
    vec3 pa = p - a, ba = b - a;
    return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0., 1.));
}

// the crown of the tower, now with landing legs
float lander(vec3 q){
    float d = min(bx(q - vec3(0, 1.9, 0), vec3(1.26, 1.5, 1.26)), bx(q - vec3(0, 4.4, 0), vec3(.72, 1., .72)));
    d = min(d, max(length(q.xz) - .1, abs(q.y - 9.4) - 4.));
    q.xz = abs(q.xz);
    return min(d, sgd(q, vec3(1., .9, 1.), vec3(2., 0, 2.)) - .08);
}

float mm(vec3 p){
    vec3 q = p - LP;
    ML = length(q.xz) > 4. || q.y < -1. || q.y > 15. ? max(length(q.xz) - 3., 1.) : lander(q);
    return min((p.y - mh(p.xz)) * .5, ML);
}

vec3 earth(vec3 rd){
    vec3 ED = normalize(vec3(-.25, .2, -1.));
    vec3 er = normalize(cross(ED, vec3(0, 1, 0))), eu = cross(er, ED);
    vec2 q = vec2(dot(rd, er), dot(rd, eu)) / .09;
    float l = length(q);
    if (dot(rd, ED) < 0.) return vec3(0);
    if (l > 1.) return vec3(.2, .4, 1.) * exp(-(l - 1.) * 25.) * .25;
    vec3 n = vec3(q, sqrt(1. - l * l));
    vec3 np = n; np.xz *= R(T * .05);
    float land = smoothstep(.5, .56, fb(np * 2.6));
    float cl = smoothstep(.52, .8, fb(np * 5.));
    vec3 a = mix(mix(vec3(.02, .08, .25), vec3(.15, .2, .08), land), vec3(.9), cl);
    float dif = max(dot(n, normalize(vec3(-.9, .3, .35))), 0.);
    return a * dif * 1.6 + vec3(.2, .4, 1.) * pow(1. - n.z, 3.) * (dif + .05) + vec3(1., .6, .3) * land * (1. - cl) * step(.75, n3(np * 60.)) * smoothstep(.05, 0., dif) * .5;
}

vec3 moon(vec3 ro, vec3 rd){
    vec3 SL = normalize(vec3(-.8, .22, -.35));
    float t = .1;
    vec3 g = vec3(0);
    float dr = (LT - 2.) * 7., df = LT > 2. ? exp(-(LT - 2.) * .9) : 0.;
    for (int i = 0; i < 160; i++){
        vec3 p = ro + rd * t;
        float d = mm(p), st = min(d * (1. + t * .012), ML);
        if (FL > 0.){
            // descent engine
            vec3 q = p - LP;
            float k = clamp(-q.y / 7., 0., 1.);
            float pd = length(q + vec3(0, k * 7., 0)) - .4 - k * 1.6;
            st = min(st, max(pd * .5, .08));
            g += vec3(1., .5, .2) * FL * exp(-max(pd, 0.) * 2.) * st;
        }
        if (df > 0.){
            // dust thrown up by the touchdown, a ring running outwards
            float rr = abs(length(p.xz - LP.xz) - dr);
            g += vec3(.55, .53, .5) * df * exp(-rr * 1.2) * exp(-max(p.y - LP.y, 0.) * 1.2) * min(st, .5) * .2;
            st = min(st, max(rr * .5, .3));
        }
        if (d < .002 * t || t > 260.) break;
        // climbing above every crater rim and the lander: nothing left to hit
        if (rd.y > 0. && p.y > max(1.2, LP.y + 15.)){ t = 999.; break; }
        t += st;
    }
    // the relaxed steps can land a little inside the ground, at a different
    // depth every frame: pull the hit back onto the surface
    if (t < 260.) for (int i = 0; i < 4; i++) t += mm(ro + rd * t);
    vec3 col;
    if (t > 260.) col = stars(rd) * .7 + earth(rd);
    else {
        vec3 p = ro + rd * t;
        vec2 e = vec2(.004 + t * .002, 0);      // wider normal filter far away
        vec3 n = normalize(vec3(mm(p + e.xyy) - mm(p - e.xyy), mm(p + e.yxy) - mm(p - e.yxy), mm(p + e.yyx) - mm(p - e.yyx)));
        float sh = 1., s = .1;
        for (int i = 0; i < 20; i++){
            float h = mm(p + n * .03 + SL * s);
            sh = min(sh, 8. * h / s);
            s += clamp(h, .15, 3.);
            if (sh < .01 || s > 50.) break;
        }
        sh = clamp(sh, 0., 1.);
        mm(p);
        float il = step(ML, p.y - mh(p.xz));    // whichever surface is nearer, no threshold
        vec3 al = mix(vec3(.3 + .12 * n3(p * 2.) + .06 * n3(p * 9.) * exp(-t * .05)), vec3(.45, .47, .5), il);
        col = al * (max(dot(n, SL), 0.) * sh * vec3(1., .97, .92) * 2.2 + vec3(.05, .07, .12) * (.5 + .5 * n.y));
        // lit windows on the lander, soft edged so they do not crawl
        vec3 lq = p - LP;
        float lu = abs(lq.x) > abs(lq.z) ? lq.z : lq.x;
        float wd = .02 + t * .002;
        float lw = smoothstep(wd, -wd, abs(fract(lq.y * .5 + .3) - .5) - .22) * smoothstep(wd, -wd, abs(fract(lu * 1.4) - .5) - .2);
        col += vec3(1., .6, .3) * il * lw * step(.4, lq.y) * step(lq.y, 5.4) * .5;
    }
    col += g;
    col += vec3(1., .25, .1) * pg(ro, rd, LP + vec3(0, 13.4, 0), 400.) * step(.5, fract(T)) * 3.;
    return col;
}

// ---------------------------------------------------------------- scene
float tower(vec3 p){
    float y = clamp(p.y, 0., H);
    float seg = floor(y / 4.);
    TA = y * TW + SP * (h1(seg) - .5) * 3.;
    p.xz *= R(TA);
    float tp = 1. - y / H * .4;
    float w = 3. * tp;
    TQ = p;
    float d = bx(p - vec3(0, H * .5, 0), vec3(w, H * .5, w)) - .15;
    vec3 q = p; q.xz *= R(.785);
    d = max(d, bx(q - vec3(0, H * .5, 0), vec3(w * 1.2, H, w * 1.2)));
    float fy = mod(p.y, 4.) - 2.;
    float sl = bx(vec3(p.x, fy, p.z), vec3(w + .4, .1, w + .4)) - .04;
    sl = max(sl, p.y - H);
    d = min(d, sl);
    // crown + antenna
    vec3 c = p - vec3(0, H + LF, 0);
    float cr = bx(c - vec3(0, 1.5, 0), vec3(w * .7, 1.5, w * .7));
    cr = min(cr, bx(c - vec3(0, 4., 0), vec3(w * .4, 1., w * .4)));
    cr = min(cr, max(length(c.xz) - .12 + c.y * .006, abs(c.y - 10.) - 5.));
    if (cr < d) TQ.y = -1.;
    return min(d, cr);
}

float city(vec3 p){
    vec2 id = floor(p.xz / 10.);
    vec2 l = mod(p.xz, 10.) - 5.;
    float h = h2(id);
    float hh = (2. + h * h * 12.) * CH;
    float d = bx(vec3(l.x, p.y - hh * .5, l.y), vec3(2.5 + h, hh * .5, 2.5 + h * .8));
    // only this cell's box is evaluated: never step further than the nearest
    // possible neighbour box (>= 1.5 past the cell border, or below the tallest
    // roof), else rays tunnel into taller neighbours and roofs smear
    float nb = max(min(5. - abs(l.x), 5. - abs(l.y)) + 1.5, p.y - 14. * CH);
    return max(min(d, nb), 24. - length(p.xz));
}

float map(vec3 p){
    float t = tower(p), c = city(p), g = p.y;
    TD = t;
    float d = t; M = 1.;
    if (c < d){ d = c; M = 2.; }
    if (g < d){ d = g; M = 3.; }
    return d;
}

vec3 nrm(vec3 p){
    vec2 e = vec2(.002, -.002);
    return normalize(e.xyy * map(p + e.xyy) + e.yyx * map(p + e.yyx) +
                     e.yxy * map(p + e.yxy) + e.xxx * map(p + e.xxx));
}

float ao(vec3 p, vec3 n){
    float o = 0., s = 1.;
    for (int i = 1; i < 6; i++){
        float h = .15 * float(i);
        o += (h - map(p + n * h)) * s;
        s *= .7;
    }
    return clamp(1. - o * 1.5, 0., 1.);
}

// exhaust plume: distance to a cone below the lifted crown
float plume(vec3 p){
    float y0 = H + LF, l = min(LF * .7, 70.) + 3.;
    float k = clamp((y0 - p.y) / l, 0., 1.);
    return length(p - vec3(0, y0 - k * l, 0)) - .9 - k * 6.5;
}

// the rocket engine: a white-hot core with shock diamonds inside a turbulent flame
vec3 exhaust(vec3 p){
    float y0 = H + LF, dy = y0 - p.y;
    float l = min(LF * .7, 70.) + 3., k = clamp(dy / l, 0., 1.);
    float r = length(p.xz);
    float tb = n3(vec3(p.xz * 1.3, p.y * .45 + T * 28.));
    // the diamonds: bright knots every few metres, dim in between, fading down the jet
    float dm = pow(.5 + .5 * cos(dy * 2.2), 6.);
    float core = exp(-max(r - .22 - .18 * dm - .2 * k, 0.) * 9.) * exp(-max(dy, 0.) * .16) * step(-.3, dy)
               * (.12 + .88 * dm);
    float ow = .45 + k * 4. * (.4 + 1.1 * tb);
    float outer = exp(-max(r - ow, 0.) * 2.2) * (1. - k) * step(-.5, dy) * (.15 + 1.1 * tb * tb);
    return vec3(1., .95, .85) * core * 2.6 + mix(vec3(1., .55, .18), vec3(.8, .15, .04), sqrt(k)) * outer * .45;
}

// exhaust cloud: a ring rolling out from the tower top plus the trail behind the rocket
float smoke(vec3 p){
    vec3 q = p - vec3(0, H, 0);
    float r = length(q.xz);
    float n = n3(q * .5 + vec3(0, T * .7, 0)) * .55 + n3(q * 1.3 - vec3(T * .4, 0, 0)) * .3 + n3(q * 3.1) * .15;
    float ring = length(vec2(r - 2. - SM * 4., q.y + .5 - SM * .9)) - 1.6 - SM * 1.8;
    float trail = r - .5 - max(LF - q.y, 0.) * .035 - SM * .25;
    trail = max(trail, max(-q.y, q.y - LF + 3.));
    return clamp((n - .42) * 3.5 - min(ring, trail * 1.5) * .8, 0., 1.) * exp(-SM * .15);
}

// ring glow distance
float rings(vec3 p){
    float y = mod(p.y - T * 3., 8.) - 4.;
    vec2 q = vec2(length(p.xz) - 6.5 + p.y * .03, y);
    return max(length(q), max(p.y - H - 1., -p.y));
}

vec3 sky(vec3 rd){
    vec3 c = mix(vec3(.002, .003, .01), vec3(.02, .035, .08), pow(1. - max(rd.y, 0.), 8.));
    vec2 s = floor(rd.xz / (rd.y + 1.2) * 300.);
    c += step(.9985, hq(s)) * hq(s + 9.) * .9 * max(rd.y, 0.);
    return mix(c, vec3(.92, .93, .95) - rd.y * .15, WH);
}

float march(vec3 ro, vec3 rd, int n){
    float t = .05;
    for (int i = 0; i < 220; i++){
        if (i >= n) break;
        vec3 p = ro + rd * t;
        float d = map(p);
        float r = rings(p);
        // slow down near the rings only while they glow
        // the twisted tower needs small steps, city and ground are exact bounds
        float st = min(min(d * .9, TD * .6), RON > 0. ? max(r * .5, .1) : 1e3);
        if (FL > 0.){
            float pd = plume(p);
            st = min(st, max(pd * .5, .08));
            if (pd < .5) G += exhaust(p) * FL * st * exp(-SA);
            G += vec3(1., .45, .12) * FL * exp(-max(pd, 0.) * .8) * st * .08;
        }
        if (SM > 0.){
            // smoke: absorbs what lies behind it, lit by the engine from below
            vec3 q = p - vec3(0, H, 0);
            float sb = max(length(q.xz) - 4. - SM * 7., max(-q.y - 4. - SM, q.y - LF - 2.));
            if (sb < 0.){
                st = min(st, .45 + SM * .25);           // coarser as the cloud grows and thins
                float de = smoke(p) * st;
                vec3 sc = vec3(.06, .07, .09) * (.6 + n3(p * .7)) + vec3(1., .45, .15) * FL * exp(-length(p - vec3(0, H + LF - 1., 0)) * .12) * .6;
                G += sc * de * exp(-SA);
                SA += de * .7;
            }
            st = min(st, max(sb * .8, .45 + SM * .25));
        }
        G += vec3(.3, .7, 1.) * RON * exp(-r * 6.) * st * (1.5 + K * 3.);
        float bd = length(p - vec3(0, H + 15. + LF, 0));
        G += vec3(1., .25, .1) * exp(-bd * 2.) * st * (2. + 6. * step(.5, fract(T)));
        if (d < .001 * t) break;
        if (t > 400.) break;
        t += st;
    }
    return t;
}

vec3 shade(vec3 ro, vec3 rd, float t, float m){
    vec3 p = ro + rd * t;
    if (t > 399.) return sky(rd);
    vec3 n = nrm(p);
    map(p); m = M;
    tower(p);
    vec3 L = normalize(vec3(.6, .7, .3));
    float dif = max(dot(n, L), 0.);
    float a = ao(p, n);
    float sk = .5 + .5 * n.y;
    float sp = pow(max(dot(reflect(rd, n), L), 0.), 40.);
    vec3 base = vec3(.12, .13, .16);
    vec3 em = vec3(0);
    if (m == 1.){
        // windows on tower faces
        vec3 q = TQ;
        vec2 nl = n.xz * R(TA);
        bool fx = abs(nl.x) > abs(nl.y);
        float u = fx ? q.z : q.x;
        float fw = 3. * (1. - clamp(q.y, 0., H) / H * .4) * .697;   // face half-width up to the chamfer
        float pw = t * 1.25 / U.z;                                    // world size of one pixel
        vec2 cell = floor(vec2(u * 2., q.y));
        vec2 f = fract(vec2(u * 2., q.y)) - .5;
        float win = smoothstep(pw * 2., -pw * 2., abs(f.x) - .32) * smoothstep(pw, -pw, abs(f.y) - .28)
                  * step(0., q.y) * step(abs(mod(q.y, 4.) - 2.), 1.7)
                  * step(.85, max(abs(nl.x), abs(nl.y))) * step(abs(cell.x + .5) * .5 + .2, fw);
        float hr = h2(cell + (fx ? sign(nl.x) : 3. * sign(nl.y)));
        float on = step(.35, hr) * step(q.y, LIT);
        vec3 wc = mix(vec3(1., .6, .3), vec3(.4, .8, 1.), step(.7, hr));
        em = win * on * wc * (1.2 + .6 * sin(T * 3. + hr * 40.));
        // far away a window is smaller than a pixel: show the average glow instead of noise
        em = mix(em, vec3(.75, .62, .5) * .26 * step(q.y, LIT) * step(.85, max(abs(nl.x), abs(nl.y))), smoothstep(.08, .3, pw)) * (1. - WH);
        base = mix(base, vec3(.02), win);
        if (TQ.y < 0.) base = vec3(.3, .32, .35);
    } else if (m == 2.){
        float u = abs(n.x) > .5 ? p.z : p.x;
        vec2 wc = vec2(u * 1.5, p.y * 1.2);
        float pw = t * 1.25 / U.z;
        vec2 fc = fract(wc);
        float win = step(.8, h2(floor(wc) + floor(p.xz / 10.) * 7.)) * smoothstep(-pw * 1.5, pw * 1.5, fc.x - .35)
                  * smoothstep(-pw * 1.2, pw * 1.2, fc.y - .4) * step(.5, abs(n.y - 1.));
        em = win * mix(vec3(1., .65, .35), vec3(.5, .8, 1.), step(.9, h2(floor(wc)))) * .7;
        em = mix(em, vec3(.75, .68, .6) * .055 * step(.5, abs(n.y - 1.)), smoothstep(.1, .4, pw * 1.5)) * (1. - WH) * step(.05, p.y);
        base = vec3(.05, .055, .07);
    } else {
        vec2 g = abs(fract(p.xz / 10. + .5) - .5) * 10.;
        float ln = exp(-min(g.x, g.y) * 5.);
        float wave = exp(-abs(mod(length(p.xz) - T * 25., 60.) - 30.) * .2);
        em = ln * vec3(.1, .5, 1.) * (.25 + K * 1.5 + wave * RON * 2.) * (1. - WH);
        base = vec3(.03);
    }
    vec3 lc = mix(vec3(.5, .6, .9), vec3(1.), WH);
    vec3 c = base * (dif * lc * 1.2 + sk * mix(vec3(.04, .05, .1), vec3(.8), WH) * a) + sp * .4 * lc * a + em;
    if (FL > 0.){
        vec3 lv = vec3(0, H + LF - 1.5, 0) - p;
        float ld = length(lv);
        c += base * vec3(1., .5, .2) * FL * max(dot(n, lv / ld), 0.) * 80. / (ld * ld + 8.) * (.85 + .3 * h1(floor(T * 40.)));
    }
    return c;
}

void main(){
    T = U.x;
    vec2 uv = (2. * gl_FragCoord.xy - U.yz) / U.z;
    S = int(T / 16.);
    LT = T - float(S) * 16.;
    if (T >= 112.){ S = 6; LT = T - 96.; }
    if (T >= 120.){ S = 9; LT = T - 120.; }
    if (T >= 136.){ S = 7; LT = T - 136.; }
    if (T >= 144.){ S = 8; LT = T - 144.; }
    if (T >= 160.){ S = 10; LT = T - 160.; }
    // kick envelope (bars 8..31 and 48..59)
    float bt = T * 2.;
    K = ((T >= 16. && T < 64.) || (T >= 96. && T < 136.) || (T >= 162. && T < 168.)) ? exp(-fract(bt) * 7.) : 0.;
    TW = .0; SP = 0.; LF = 0.; FL = 0.; SM = 0.; SA = 0.; LIT = 999.; CH = 1.; RON = 0.; WH = 0.;
    vec3 ro, ta; float roll = 0.;

    if (S == 0){
        float a = LT * .05 + .5;
        ro = vec3(sin(a) * 19., 1.2 + LT * .25, cos(a) * 19.);
        ta = vec3(0, 5. + LT * 2.4, 0);
        LIT = LT * 4.;
    } else if (S == 1){
        float a = 1. + LT * .12;
        ro = vec3(sin(a) * 22., 4. + LT * 2.6, cos(a) * 22.);
        ta = vec3(0, ro.y + 5., 0);
        RON = smoothstep(0., 4., LT);
        roll = sin(LT * .3) * .1;
    } else if (S == 2){
        float a = LT * .45;
        ro = vec3(sin(a) * 9.5, 4. + LT * 2.7, cos(a) * 9.5);
        ta = vec3(sin(a + 1.) * 3., ro.y + 3., cos(a + 1.) * 3.);
        RON = 1.; TW = .02 * sin(T * .5);
        roll = .25;
    } else if (S == 3){
        float a = LT * .18;
        ro = vec3(sin(a) * 16., H + 16. - LT * .4, cos(a) * 16.);
        ta = vec3(0, H + 3., 0);
        RON = 1.;
    } else if (S == 4){
        // low glide through the white city, pushing in on the tower
        float a = LT * .16 + 2.;
        float r = 60. - LT * 1.6;
        ro = vec3(sin(a) * r, 9. + LT * 1.4, cos(a) * r);
        ta = vec3(0, 20. + LT, 0);
        roll = sin(LT * .4) * .06;
        WH = 1.; TW = .04 * sin(LT * .3); CH = .6;
    } else if (S == 5){
        float a = LT * .2 + 4.;
        float r = 45. - LT * 1.8;
        ro = vec3(sin(a) * r, 15. + LT, cos(a) * r);
        ta = vec3(0, 24., 0);
        SP = LT / 16.; TW = LT * .004; RON = LT / 16.;
        WH = 1. - smoothstep(0., 3., LT);
        roll = LT * LT * .002;
    } else if (S == 6){
        float a = LT * .13 - 1.4;
        float r = 75. - LT * 1.6;
        ro = vec3(sin(a) * r, 40. + 5. * sin(LT * .5), cos(a) * r);
        ta = vec3(sin(a * 3.) * 6., 30. + LT * .6, 0);
        CH = 2.4; RON = 1.; TW = .015 * sin(T * .7);
        roll = sin(LT * .35) * .3;
        // the last two seconds: dive at the tower and in through a window
        // aim at the centre of one window on the twisted facade that faces us
        // when the dive starts (fixed, so the target never jumps)
        float k = smoothstep(21.4, 23.9, LT);
        k *= k;
        float yw = 34.5, wf = 3. * (1. - yw / H * .4), ang = yw * TW;
        float a0 = 21.4 * .13 - 1.4;
        vec2 lc = vec2(sin(a0), cos(a0)) * R(ang);
        vec2 lf = abs(lc.x) > abs(lc.y) ? vec2(sign(lc.x), 0) : vec2(0, sign(lc.y));
        vec2 lt = vec2(-lf.y, lf.x) * .25;
        vec2 wp = R(ang) * (lf * (wf + .35) + lt), wt = R(ang) * (lf * wf + lt);
        ro = mix(ro, vec3(wp.x, yw, wp.y), k);
        ta = mix(ta, vec3(wt.x, yw, wt.y), k);
        roll *= 1. - k;
        LT = mod(LT, 8.);
    } else if (S == 7){
        // the crown ignites and lifts off: reach for the sky
        // close up at the top for ignition, then pull back and follow the rocket
        float lo = max(LT - 2., 0.);
        LF = 4.5 * lo * lo;
        ro = vec3(9. + LT * 2., 38. + LT * 3.5, 14. + LT * LT * 2.4);
        ta = vec3(0, H + 1. + LF * .85, 0);
        RON = 1. - LT / 8.;
        FL = smoothstep(1.2, 2., LT) * (1. + .8 * exp(-lo * 2.));
        SM = max(LT - 1.4, 0.);
        float sh = smoothstep(1.2, 2., LT) * exp(-lo * .7) * 1.5;
        ro += vec3(h1(T * 61.) - .5, h1(T * 67.) - .5, 0) * sh;
    } else if (S == 9){
        // up the shaft inside the tower, circling the charging core
        float a = LT * .32;
        ro = vec3(sin(a) * 2., LT * 2.6, cos(a) * 2.);
        ta = vec3(sin(a + 1.6) * 1.2, ro.y + 2.5 + LT * .1, cos(a + 1.6) * 1.2);
        CG = LT * LT / 256.;
        roll = sin(LT * .5) * .2;
        ro.xz += (vec2(h1(T * 53.), h1(T * 59.)) - .5) * smoothstep(10., 16., LT) * .15;
    } else if (S == 8){
        // orbit: the planet turns below, the sun comes up over the limb
        float a = LT * .012 - .03;
        ro = vec3(0, 5., 0);
        ta = ro + vec3(sin(a), -.36 + LT * .004, -cos(a));
        roll = -.06 + LT * .004;
    } else {
        // the moon: the crown comes down on its engine, then earthrise
        float lo = max(2. - LT, 0.);
        LP = vec3(0, mh(vec2(0)) + lo * lo * 6., 0);
        FL = smoothstep(2.4, 1.9, LT);
        float a = .3 + LT * .02, r = 24. - LT * .45;
        ro = vec3(sin(a) * r, 0, cos(a) * r);
        RO = ro.xz;
        ro.y = mh(ro.xz) * .3 + mh(vec2(0)) * .7 + 2.6 + LT * .12;
        ta = LP + vec3(0, 3.5 + LT * .15, 0);
        ro += vec3(h1(T * 61.) - .5, h1(T * 67.) - .5, 0) * exp(-abs(LT - 2.) * 3.) * .5;
    }

    vec3 fw = normalize(ta - ro);
    vec3 rt = normalize(cross(fw, vec3(sin(roll), cos(roll), 0)));
    vec3 up = cross(rt, fw);
    vec3 rd = normalize(uv.x * rt + uv.y * up + 1.6 * fw);

    vec3 col;
    if (S == 8) col = space(ro, rd, fw, rt, up);
    else if (S == 9) col = machine(ro, rd);
    else if (S == 10) col = moon(ro, rd);
    else {
    G = vec3(0);
    float t = march(ro, rd, 220);
    float m = M, sa = SA;
    col = shade(ro, rd, t, m);
    vec3 p = ro + rd * t;

    // wet ground reflection
    if (m == 3. && t < 399.){
        vec3 n = vec3(0, 1, 0);
        vec3 rr = reflect(rd, n);
        vec3 g0 = G;
        float t2 = march(p + n * .02, rr, 70);
        float m2 = M;
        vec3 rc = shade(p + n * .02, rr, t2, m2);
        float fr = .15 + .5 * pow(1. - max(dot(-rd, n), 0.), 4.);
        col += rc * fr * (1. - WH * .7);
        G = g0 + (G - g0) * fr;
    }

    // fog
    vec3 fc = mix(vec3(.012, .02, .045), vec3(.9, .92, .95), WH);
    col = mix(col, fc, 1. - exp(-t * mix(.0045, .0055, WH)));
    col = col * exp(-sa) + G * (1. - WH * .6);
    }

    // flashes on section starts
    if (S == 1 || S == 2 || S == 3 || S == 6) col += exp(-LT * 2.5) * .8;
    // transitions: window light into the machine room, night sky into orbit,
    // sun glare into the moon
    vec3 wl = vec3(1.1, .62, .3);
    float tw = S == 6 ? smoothstep(119.65, 120., T) : S == 9 ? exp(-LT * 3.) : 0.;
    col = mix(col, wl, tw);
    if (S == 7) col *= 1. - smoothstep(6.4, 8., LT);
    if (S == 8){
        col *= smoothstep(0., 1.8, LT);
    }
    float tz = S == 8 ? pow(smoothstep(14.7, 16., LT), 2.) : S == 10 ? exp(-LT * 2.2) * step(LT, 2.) : 0.;
    col = mix(col, vec3(2.2, 1.6, 1.), tz);
    if (S == 9) col += vec3(.7, .85, 1.) * pow(smoothstep(13.5, 16., LT), 2.) * 3.;
    if (S == 10 && LT > 2.) col += vec3(.9, .85, .8) * exp(-(LT - 2.) * 4.) * .5;
    if (S == 7 && LT > 2.) col += vec3(1., .8, .6) * exp(-(LT - 2.) * 4.) * .35;
    if (S == 5) col += step(.85, fract(T * (LT < 8. ? 2. : LT < 12. ? 4. : 8.))) * .15 * LT / 16.;
    col += K * vec3(.005, .012, .03) * (1. - WH);

    // tone map
    col = col * (2.51 * col + .03) / (col * (2.43 * col + .59) + .14);
    col = pow(clamp(col, 0., 1.), vec3(.4545));
    // grade
    col = mix(col, col * vec3(.9, 1., 1.12), 1. - WH);

    // text overlay
    vec3 tc = mix(vec3(.78, .93, 1.), vec3(0.), WH);
    vec2 tx = vec2(0);
    float tf = 0.;
    if (T > 3. && T < 11.){ tf = smoothstep(3., 4., T) * smoothstep(11., 10., T); tx = txt(uv, L0, .021, vec2(0, -.55)); }
    if (T > 18. && T < 27.){ tf = smoothstep(18., 18.5, T) * smoothstep(27., 26., T); tx = txt(uv, L1, .044 + (T - 18.) * .0012, vec2(0, .1)); }
    if (T > 50. && T < 58.){ tf = smoothstep(50., 51., T) * smoothstep(58., 57., T); tx = max(txt(uv, L2, .016, vec2(0, -.54)), txt(uv, L12, .012, vec2(0, -.67))); }
    if (T > 66. && T < 74.){ tf = smoothstep(66., 67., T) * smoothstep(74., 73., T); tx = max(txt(uv, L3, .021, vec2(0, -.52)), txt(uv, L8, .013, vec2(0, -.66))); }
    if (T > 82. && T < 90.){ tf = smoothstep(82., 83., T) * smoothstep(90., 89., T); tx = txt(uv, L4, .028, vec2(0, 0)); }
    if (T > 97.5 && T < 120.){
        float hw = float(N5) * 3. * .022;
        tf = 1.; tx = txt(uv, L5, .022, vec2(1.9 + hw - (T - 97.5) * (2. * hw + 3.8) / 22.5, -.62));
    }
    if (T > 123. && T < 129.){ tf = smoothstep(123., 124., T) * smoothstep(129., 128., T); tx = txt(uv, L9, .025, vec2(0, -.6)); }
    if (T > 131. && T < 136.){
        // countdown 5..1, one big digit a second
        float f = fract(T);
        tf = smoothstep(0., .1, f) * smoothstep(1., .7, f);
        tx = txt(uv, O11 + 6 - int(T - 130.), 1, .09 - f * .02, vec2(0));
    }
    if (T > 163.5 && T < 168.){ tf = smoothstep(163.5, 164.5, T) * smoothstep(168., 167., T); tx = txt(uv, L10, .018, vec2(0, -.6)); }
    if (T > 168.5 && T < 174.5){ tf = smoothstep(168.5, 169.5, T) * smoothstep(174.5, 173.5, T); tx = txt(uv, L1, .042, vec2(0, .42)); tx = max(tx, txt(uv, L7, .016, vec2(0, .2))); }
    float fl = .85 + .15 * h1(floor(T * 30.));
    // backing plate: dark halo at night, white halo in the white scene
    col = mix(col, vec3(WH), min(tx.y * .3, .85) * tf);
    col = mix(col, tc * fl, tx.x * tf);
    col += tc * tx.y * .03 * tf * (1. - WH);

    // letterbox, vignette, grain, global fades
    col *= step(abs(uv.y), .82);
    col *= 1. - .35 * dot(uv * .5, uv * .5);
    col *= smoothstep(0., 2., T) * smoothstep(176., 174., T);
    // alpha tells the post pass how much may bloom: not the white breakdown
    gl_FragColor = vec4(col, (1. - WH * .95) * (1. - max(tw, tz) * .9));
}
