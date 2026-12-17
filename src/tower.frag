// hightower :: fragment shader
// U = (time, width, height, 0)
uniform vec4 U;

float T, K, LT, TW, SP, LIT, CH, RON, WH;
int S;
vec3 G, TQ;
float M, TD, LF, FL;

const float H = 48.;

mat2 R(float a){ float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float h1(float n){ return fract(sin(n * 91.7) * 43758.5453); }
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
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
        vec2 sc = vec2(atan(rd.z, rd.x), asin(rd.y)) * 380.;
        float st = step(.996, h2(floor(sc))) * h2(floor(sc) + 7.);
        float mw = fb(rd * 4.) * exp(-abs(dot(rd, normalize(vec3(.5, .8, .3)))) * 5.);
        col = vec3(st) * .9 + vec3(.35, .3, .6) * mw * mw * .25;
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

// ---------------------------------------------------------------- scene
float tower(vec3 p){
    float y = clamp(p.y, 0., H);
    float seg = floor(y / 4.);
    p.xz *= R(y * TW + SP * (h1(seg) - .5) * 3.);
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
    return length(p - vec3(0, y0 - k * l, 0)) - .5 - k * 4.;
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
    c += step(.997, h2(s)) * .8 * max(rd.y, 0.);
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
            st = min(st, max(pd * .5, .1));
            G += vec3(1., .45, .12) * FL * exp(-max(pd, 0.) * 1.2) * st * (1.2 + .3 * h1(floor(T * 40.)));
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
        float u = abs(q.x) > abs(q.z) ? q.z : q.x;
        vec2 cell = floor(vec2(u * 2., q.y * 1.));
        vec2 f = fract(vec2(u * 2., q.y)) - .5;
        float win = step(abs(f.x), .32) * step(abs(f.y), .28) * step(0., q.y) * step(abs(mod(q.y, 4.) - 2.), 1.7);
        float hr = h2(cell + sign(q.x + q.z));
        float on = step(.35, hr) * step(q.y, LIT);
        vec3 wc = mix(vec3(1., .6, .3), vec3(.4, .8, 1.), step(.7, hr));
        em = win * on * wc * (1.2 + .6 * sin(T * 3. + hr * 40.)) * (1. - WH);
        base = mix(base, vec3(.02), win);
        if (TQ.y < 0.) base = vec3(.3, .32, .35);
    } else if (m == 2.){
        float u = abs(n.x) > .5 ? p.z : p.x;
        vec2 wc = vec2(u * 1.5, p.y * 1.2);
        float win = step(.8, h2(floor(wc) + floor(p.xz / 10.) * 7.)) * step(.35, fract(wc.x)) * step(.4, fract(wc.y)) * step(.5, abs(n.y - 1.));
        em = win * mix(vec3(1., .65, .35), vec3(.5, .8, 1.), step(.9, h2(floor(wc)))) * .7 * (1. - WH) * step(.05, p.y);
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
    return c;
}

void main(){
    T = U.x;
    vec2 uv = (2. * gl_FragCoord.xy - U.yz) / U.z;
    S = int(T / 16.);
    LT = T - float(S) * 16.;
    if (T >= 112.){ S = T < 120. ? 6 : 7; LT = T - (T < 120. ? 96. : 120.); }
    if (T >= 128.){ S = 8; LT = T - 128.; }
    // kick envelope (bars 8..31 and 48..59)
    float bt = T * 2.;
    K = ((T >= 16. && T < 64.) || (T >= 96. && T < 120.)) ? exp(-fract(bt) * 7.) : 0.;
    TW = .0; SP = 0.; LF = 0.; FL = 0.; LIT = 999.; CH = 1.; RON = 0.; WH = 0.;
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
        LT = mod(LT, 8.);
    } else if (S == 7){
        // the crown ignites and lifts off: reach for the sky
        ro = vec3(0., 22. + LT * 6., 40. + LT * 24.);
        ta = vec3(0, 26. + LT * 2.5, 0);
        RON = 1. - LT / 8.;
        float lo = max(LT - 2., 0.);
        LF = 4.5 * lo * lo;
        FL = smoothstep(1.2, 2., LT) * (1. + 2. * exp(-lo * 2.));
        float sh = smoothstep(1.2, 2., LT) * exp(-lo * .7) * 1.5;
        ro += vec3(h1(T * 61.) - .5, h1(T * 67.) - .5, 0) * sh;
    } else {
        // orbit: the planet turns below, the sun comes up over the limb
        float a = LT * .012 - .03;
        ro = vec3(0, 5., 0);
        ta = ro + vec3(sin(a), -.36 + LT * .004, -cos(a));
        roll = -.06 + LT * .004;
    }

    vec3 fw = normalize(ta - ro);
    vec3 rt = normalize(cross(fw, vec3(sin(roll), cos(roll), 0)));
    vec3 up = cross(rt, fw);
    vec3 rd = normalize(uv.x * rt + uv.y * up + 1.6 * fw);

    vec3 col;
    if (S == 8) col = space(ro, rd, fw, rt, up); else {
    G = vec3(0);
    float t = march(ro, rd, 220);
    float m = M;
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
    col += G * (1. - WH * .6);
    }

    // flashes on section starts
    if (S == 1 || S == 2 || S == 3 || S == 6 || S == 8) col += exp(-LT * 2.5) * .8;
    if (S == 7 && LT > 2.) col += vec3(1., .8, .6) * exp(-(LT - 2.) * 3.) * .7;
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
    if (T > 3. && T < 11.){ tf = smoothstep(3., 4., T) * smoothstep(11., 10., T); tx = txt(uv, L0, .025, vec2(0, -.55)); }
    if (T > 18. && T < 27.){ tf = smoothstep(18., 18.5, T) * smoothstep(27., 26., T); tx = txt(uv, L1, .07 + (T - 18.) * .002, vec2(0, .1)); }
    if (T > 50. && T < 58.){ tf = smoothstep(50., 51., T) * smoothstep(58., 57., T); tx = txt(uv, L2, .02, vec2(0, -.6)); }
    if (T > 66. && T < 74.){ tf = smoothstep(66., 67., T) * smoothstep(74., 73., T); tx = max(txt(uv, L3, .025, vec2(0, -.52)), txt(uv, L8, .015, vec2(0, -.68))); }
    if (T > 82. && T < 90.){ tf = smoothstep(82., 83., T) * smoothstep(90., 89., T); tx = txt(uv, L4, .035, vec2(0, 0)); }
    if (T > 97.5 && T < 120.){
        float hw = float(N5) * 3. * .022;
        tf = 1.; tx = txt(uv, L5, .022, vec2(1.9 + hw - (T - 97.5) * (2. * hw + 3.8) / 22.5, -.62));
    }
    if (T > 137.5 && T < 143.5){ tf = smoothstep(137.5, 138.5, T) * smoothstep(143.5, 142.5, T); tx = txt(uv, L1, .05, vec2(0, .42)); tx = max(tx, txt(uv, L7, .016, vec2(0, .2))); }
    float fl = .85 + .15 * h1(floor(T * 30.));
    // backing plate: dark halo at night, white halo in the white scene
    col = mix(col, vec3(WH), min(tx.y * .3, .85) * tf);
    col = mix(col, tc * fl, tx.x * tf);
    col += tc * tx.y * .03 * tf * (1. - WH);

    // letterbox, vignette, grain, global fades
    col *= step(abs(uv.y), .82);
    col *= 1. - .35 * dot(uv * .5, uv * .5);
    col += (h2(uv * 100. + fract(T * 7.)) - .5) * .04;
    col *= smoothstep(0., 2., T) * smoothstep(144., 142., T);
    gl_FragColor = vec4(col, 1.);
}
