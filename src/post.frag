// hightower :: post pass
// B = the rendered frame (mipmapped), U = (time, window width, window height, 0)
uniform sampler2D B;
uniform vec4 U;

// FXAA (after Lottes): find the edge direction from the luma of the 4 diagonal
// neighbours and blur along it, never across it
vec3 fxaa(vec2 uv){
    vec2 px = 1. / vec2(textureSize(B, 0));
    vec3 lw = vec3(.299, .587, .114);
    float nw = dot(texture(B, uv + vec2(-1, -1) * px).rgb, lw), ne = dot(texture(B, uv + vec2(1, -1) * px).rgb, lw);
    float sw = dot(texture(B, uv + vec2(-1, 1) * px).rgb, lw), se = dot(texture(B, uv + vec2(1, 1) * px).rgb, lw);
    vec3 cm = texture(B, uv).rgb;
    float lm = dot(cm, lw);
    float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
    vec2 d = vec2(sw + se - nw - ne, nw + sw - ne - se);
    float rd = 1. / (min(abs(d.x), abs(d.y)) + max((nw + ne + sw + se) * .03125, .0078));
    d = clamp(d * rd, -8., 8.) * px;
    vec3 a = .5 * (texture(B, uv - d / 6.).rgb + texture(B, uv + d / 6.).rgb);
    vec3 b = a * .5 + .25 * (texture(B, uv - d * .5).rgb + texture(B, uv + d * .5).rgb);
    float lb = dot(b, lw);
    return lb < lo || lb > hi ? a : b;
}

void main(){
    vec2 uv = gl_FragCoord.xy / U.yz;
    vec2 d = uv - .5;

    // chromatic aberration, growing towards the edges like a real lens
    float ca = .0035 * dot(d, d) * 4.;
    vec3 c = fxaa(uv);
    c.r = fxaa(uv - d * ca).r;
    c.b = fxaa(uv + d * ca).b;

    // bloom from the mip chain: every level adds a wider, softer halo
    vec3 bl = vec3(0);
    float w = 1.;
    for (int i = 1; i < 8; i++){
        vec4 m = textureLod(B, uv, float(i));
        bl += max(m.rgb - .58, 0.) * m.a * w;      // alpha = how much this scene may bloom
        w *= 1.15;
    }
    c += bl * .3 * vec3(1., .95, 1.05);

    // letterbox again (the bloom must not bleed into the bars), soft film grain
    vec2 s = (2. * gl_FragCoord.xy - U.yz) / U.z;
    c *= step(abs(s.y), .82);
    c += (fract(sin(dot(gl_FragCoord.xy + fract(U.x * 7.) * 99., vec2(12.9898, 78.233))) * 43758.5453) - .5) * .025;
    gl_FragColor = vec4(c, 1.);
}
