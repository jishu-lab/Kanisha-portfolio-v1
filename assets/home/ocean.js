// The plate behind the K once the green screen is keyed: overcast sea, fogged hills,
// and a reflection sampled from a mirrored render of the letter.
export const OCEAN_FRAGMENT = /* glsl */ `
uniform vec2 uRes, uOrigin;
uniform float uTime, uKey, uHorizon, uPush, uBoundary;
uniform sampler2D uMirror;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3. - 2. * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) {
    float v = 0., a = .5;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; }
    return v;
}

vec3 sky(vec2 uv, float aspect) {
    float h = clamp((uv.y - uHorizon) / (1. - uHorizon), 0., 1.);
    vec3 col = mix(vec3(.90, .90, .85), vec3(.30, .47, .55), pow(h, .62));
    vec2 q = vec2((uv.x - .5) * aspect, h) ;
    q = vec2(q.x / (h + .35), 1. / (h + .35));
    float cloud = fbm(q * vec2(1.3, 3.2) + vec2(3., 1.));
    col = mix(col, vec3(.95, .94, .90), smoothstep(.42, .8, cloud) * .75);
    col = mix(col, vec3(.25, .37, .43), smoothstep(.52, .25, cloud) * .35 * h);
    vec2 sun = vec2((uv.x - .2) * aspect, uv.y - uHorizon - .1);
    col += vec3(1., .72, .42) * exp(-dot(sun, sun) * 9.) * .34;
    for (int i = 0; i < 3; i++) {
        float f = float(i);
        float x = (uv.x - .5) * aspect * (1. + uPush * .05 * (f + 1.));
        float ridge = fbm(vec2(x * (1.7 + f * .9) + f * 7.3, f * 3.1)) * (.30 - f * .07) - .045 - f * .012;
        ridge *= smoothstep(-.15, .75, abs(x + .15 - f * .2));
        float mask = smoothstep(.003, -.003, uv.y - uHorizon - ridge);
        vec3 hill = mix(vec3(.66, .73, .74), vec3(.22, .33, .36), f * .42);
        hill = mix(vec3(.86, .87, .84), hill, smoothstep(-.01, .16, uv.y - uHorizon));
        col = mix(col, hill, mask);
    }
    return col;
}

void main() {
    vec2 uv = gl_FragCoord.xy / uRes;
    if (1. - uv.y > uBoundary) discard;
    float aspect = uRes.x / uRes.y;

    vec2 away = (uv - uOrigin) * vec2(aspect, 1.);
    float edge = length(away) * .62 + (fbm(uv * vec2(aspect, 1.) * 5.) - .5) * .42;
    float open = uKey * 1.7 - .25;
    float alpha = smoothstep(open, open - .025, edge);
    if (alpha <= 0.) discard;

    vec3 col;
    if (uv.y >= uHorizon) {
        col = sky(uv, aspect);
    } else {
        float d = uHorizon - uv.y;
        float z = 1. / (d + .018);
        vec2 w = vec2((uv.x - .5) * aspect * z, z * 1.6);
        float a = fbm(w * vec2(1.1, 1.8) + vec2(0., uTime * .35));
        float b = fbm(w * vec2(2.6, 4.2) - vec2(uTime * .22, uTime * .5));
        vec2 slope = vec2(a - .5, b - .5);
        float reach = smoothstep(0., .12, d);
        vec2 mirrored = vec2(uv.x + slope.x * .05 * reach, uHorizon + d + slope.y * .16 * reach);
        vec3 refl = sky(vec2(mirrored.x, max(mirrored.y, uHorizon + .002)), aspect);
        float fresnel = mix(.92, .34, smoothstep(0., .32, d));
        col = mix(vec3(.035, .10, .12), refl * vec3(.86, .92, .94), fresnel);
        vec4 k = texture2D(uMirror, mirrored);
        col = mix(col, pow(max(k.rgb, 0.), vec3(1. / 2.2)) * .72, k.a * mix(.9, .45, smoothstep(0., .3, d)));
        col += smoothstep(.62, .8, b) * .10 * reach;
        col = mix(vec3(.84, .86, .83), col, smoothstep(0., .035, d) * .8 + .2);
    }
    col += (hash(gl_FragCoord.xy + fract(uTime) * 61.) - .5) * .035;
    gl_FragColor = vec4(col, alpha);
}`;
