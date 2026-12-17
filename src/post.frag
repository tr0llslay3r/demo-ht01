// hightower :: post pass
// B = the rendered frame (mipmapped), U = (time, window width, window height, 0)
uniform sampler2D B;
uniform vec4 U;

void main(){
    vec2 uv = gl_FragCoord.xy / U.yz;
    vec2 d = uv - .5;

    // chromatic aberration, growing towards the edges like a real lens
    float ca = .0035 * dot(d, d) * 4.;
    vec3 c = vec3(texture(B, uv - d * ca).r, texture(B, uv).g, texture(B, uv + d * ca).b);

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
