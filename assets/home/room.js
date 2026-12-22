import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { parsePath } from './outline.js';

// Room space: the screen is one unit wide and centred on the origin, +z runs towards the viewer.
const WALL = 0.78;
const FLOOR = 0.36;
const CEILING = 0.62;
const VIEWER = 2.1;
const GAP = 0.06;

// Values are display colours, written straight to the canvas.
const raw = (hex) => new THREE.Color().setHex(parseInt(hex.slice(1), 16), THREE.LinearSRGBColorSpace);
export const THEMES = {
    opening: { paint: '#d3170d', shade: '#3a0408', letter: '#ffa6d6' },
    pink: { paint: '#ffa6d6', shade: '#7d0f4b', letter: '#e3170a' },
    yellow: { paint: '#ffd21f', shade: '#a8320a', letter: '#2b2bff' },
    cobalt: { paint: '#4a4aff', shade: '#0a0a5c', letter: '#ffa6d6' },
    green: { paint: '#19e06d', shade: '#00452b', letter: '#ffa6d6' },
    red: { paint: '#ff3a22', shade: '#5c0a12', letter: '#ffd21f' },
};

const COMMON = /* glsl */ `
uniform vec3 uPaintA, uPaintB, uShadeA, uShadeB, uEye;
uniform float uT, uFloor, uCeiling, uSeats, uGlow;
uniform vec2 uHalf;

// Paint spreads from the screen towards the viewer as the next project comes in.
float front(vec3 p) {
    vec2 q = max(abs(p.xy) - uHalf, 0.);
    return smoothstep(0., .5, uT * 3.4 - length(vec3(q, p.z)));
}
float lit(vec3 p, vec3 n) {
    float sum = 0.;
    for (int i = -1; i <= 1; i++) {
        vec3 v = vec3(float(i) * .66 * uHalf.x, 0., 0.) - p;
        float d2 = dot(v, v);
        v /= sqrt(d2);
        sum += max(dot(n, v), 0.) * max(-v.z, 0.) / (d2 + .12);
    }
    return sum / 3. * uGlow;
}`;

const SLIDES = /* glsl */ `
uniform sampler2D uSlideA, uSlideB;
uniform vec3 uBackA, uBackB;
uniform vec4 uFitA, uFitB;

vec3 fitted(sampler2D slide, vec2 uv, vec4 fit, vec3 back, float blur) {
    uv = (uv - .5) * fit.xy + .5;
    vec2 edge = step(vec2(0.), uv) * step(uv, vec2(1.));
    return mix(back, textureLod(slide, uv, fit.z + blur).rgb, edge.x * edge.y);
}
vec3 slideAt(vec2 uv, float blur) {
    float x = uv.x + uT * ${1 + GAP};
    if (x < 0.) return vec3(.06, .02, .04);
    if (x <= 1.) return fitted(uSlideA, vec2(x, uv.y), uFitA, uBackA, blur);
    if (x < ${1 + GAP}) return vec3(.06, .02, .04);
    return fitted(uSlideB, vec2(x - ${1 + GAP}, uv.y), uFitB, uBackB, blur);
}`;

const SEATED = /* glsl */ `
attribute float aSeat;
varying vec3 vP, vN;
${COMMON}
vec3 seated(vec3 p) {
    float t = clamp(uSeats * 2. - aSeat * .09, 0., 1.) - 1.;
    float up = 1. + t * t * (2.4 * t + 1.4);
    p.y += uFloor - (1. - up) * .2;
    return p;
}`;

function letterRow(outlines, text, em, z, firstSeat) {
    const parts = [];
    let x = 0;
    [...text].forEach((char, i) => {
        const { d, advance } = outlines[char];
        const path = new THREE.ShapePath();
        for (const { type, points: p } of parsePath(d)) {
            if (type === 'M') path.moveTo(p[0], -p[1]);
            if (type === 'L') path.lineTo(p[0], -p[1]);
            if (type === 'C') path.bezierCurveTo(p[0], -p[1], p[2], -p[3], p[4], -p[5]);
        }
        const geometry = new THREE.ExtrudeGeometry(path.toShapes(), {
            depth: 190, curveSegments: 6, bevelThickness: 26, bevelSize: 20, bevelOffset: -20, bevelSegments: 3,
        });
        geometry.deleteAttribute('uv');
        geometry.translate(x, 0, 0);
        geometry.setAttribute('aSeat', new THREE.BufferAttribute(new Float32Array(geometry.attributes.position.count).fill(firstSeat + i), 1));
        parts.push(geometry);
        x += advance - 6;
    });
    const row = mergeGeometries(parts);
    row.translate(-x / 2, 0, 0);
    row.scale(em, em, em);
    row.translate(0, 0, z);
    return row;
}

export function createRoom(outlines) {
    const blank = new THREE.DataTexture(new Uint8Array([27, 7, 16, 255]), 1, 1);
    blank.needsUpdate = true;
    const uniforms = {
        uPaintA: { value: raw('#000000') }, uPaintB: { value: raw('#000000') },
        uShadeA: { value: raw('#000000') }, uShadeB: { value: raw('#000000') },
        uBackA: { value: raw('#000000') }, uBackB: { value: raw('#000000') },
        uSlideA: { value: blank }, uSlideB: { value: blank },
        uFitA: { value: new THREE.Vector4(1, 1, 0, 0) }, uFitB: { value: new THREE.Vector4(1, 1, 0, 0) },
        uEye: { value: new THREE.Vector3(0, 0, VIEWER) },
        uHalf: { value: new THREE.Vector2(0.5, 0.28) },
        uT: { value: 0 }, uAspect: { value: 16 / 9 }, uFloor: { value: -FLOOR }, uCeiling: { value: CEILING },
        uSeats: { value: 0 }, uGlow: { value: 0 }, uBeam: { value: 0 },
    };
    const scene = new THREE.Scene();
    const group = new THREE.Group();
    group.matrixAutoUpdate = false;
    scene.add(group);
    const add = (geometry, vertexShader, fragmentShader, options = {}) => {
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side: THREE.DoubleSide, ...options }));
        mesh.frustumCulled = false;
        return mesh;
    };

    // The five surfaces, unit sized; floor and ceiling heights are applied in the shader.
    const surfaces = [];
    const surface = (corners, normal) => {
        const geometry = new THREE.BufferGeometry();
        const order = [0, 1, 2, 0, 2, 3];
        geometry.setAttribute('position', new THREE.Float32BufferAttribute(order.flatMap((i) => corners[i]), 3));
        geometry.setAttribute('normal', new THREE.Float32BufferAttribute(order.flatMap(() => normal), 3));
        surfaces.push(geometry);
    };
    const [w, l] = [WALL, 2.6];
    surface([[-w, 0, 0], [w, 0, 0], [w, 1, 0], [-w, 1, 0]], [0, 0, 1]);
    surface([[-w, 0, 0], [w, 0, 0], [w, 0, l], [-w, 0, l]], [0, 1, 0]);
    surface([[-w, 1, 0], [w, 1, 0], [w, 1, l], [-w, 1, l]], [0, -1, 0]);
    surface([[-w, 0, 0], [-w, 1, 0], [-w, 1, l], [-w, 0, l]], [1, 0, 0]);
    surface([[w, 0, 0], [w, 1, 0], [w, 1, l], [w, 0, l]], [-1, 0, 0]);
    group.add(add(mergeGeometries(surfaces), /* glsl */ `
        varying vec3 vP, vN;
        ${COMMON}
        void main() {
            vP = vec3(position.x, mix(uFloor, max(uCeiling, uHalf.y + .08), position.y), position.z);
            vN = normal;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.);
        }`, /* glsl */ `
        varying vec3 vP, vN;
        ${COMMON}
        ${SLIDES}
        void main() {
            float m = front(vP);
            vec3 paint = mix(uPaintA, uPaintB, m), shade = mix(uShadeA, uShadeB, m);
            vec3 n = vN;
            float light;
            if (vN.z > .5) {
                light = .16 + .62 * uGlow * exp(-length(max(abs(vP.xy) - uHalf, 0.)) * 5.);
            } else {
                // Side walls hang in folds, so the screen light catches every pleat.
                if (abs(vN.x) > .5) n = normalize(n + vec3(0., 0., .75 * sin(vP.z * 46.)));
                light = lit(vP, n) * (vN.y < -.5 ? .5 : 1.15);
            }
            vec3 col = mix(shade, paint, clamp(light, 0., 1.)) + paint * max(light - 1., 0.) * .35;
            if (vN.y > .5) {
                vec3 ray = vP - uEye;
                vec3 hit = vP + vec3(ray.x, -ray.y, ray.z) * (-vP.z / ray.z);
                vec2 uv = hit.xy / uHalf * .5 + .5;
                vec2 soft = smoothstep(vec2(-.02), vec2(.06), uv) * smoothstep(vec2(1.02), vec2(.94), uv);
                float shine = soft.x * soft.y * .42 * uGlow * exp(-vP.z * .9);
                col = mix(col, slideAt(clamp(uv, 0., 1.), 2.5), shine);
                float strip = smoothstep(${WALL - 0.018}, ${WALL - 0.014}, abs(vP.x));
                // Fades out before it reaches the captions in the corners.
                col = mix(col, mix(paint, vec3(1.), .55), strip * uGlow * smoothstep(.75, .2, vP.z));
            }
            gl_FragColor = vec4(col, 1.);
        }`));

    const picture = add(new THREE.PlaneGeometry(1, 1), /* glsl */ `
        varying vec2 vUv;
        uniform vec2 uHalf;
        void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * uHalf * 2., 0., 1.);
        }`, /* glsl */ `
        varying vec2 vUv;
        uniform float uT;
        ${SLIDES}
        void main() { gl_FragColor = vec4(slideAt(vUv, 0.), 1.); }`, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8, transparent: true });
    // After the beam, which would otherwise tint the work.
    picture.renderOrder = 2;
    group.add(picture);

    const audience = mergeGeometries([letterRow(outlines, 'Kanisha', 0.000152, 0.26, 0), letterRow(outlines, 'Arora', 0.00016, 0.66, 7)]);
    group.add(add(audience, /* glsl */ `
        ${SEATED}
        void main() {
            vP = seated(position);
            vN = normal;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(vP, 1.);
        }`, /* glsl */ `
        varying vec3 vP, vN;
        ${COMMON}
        void main() {
            if (vP.y < uFloor) discard;
            vec3 n = normalize(vN);
            float m = front(vP);
            vec3 paint = mix(uPaintA, uPaintB, m), shade = mix(uShadeA, uShadeB, m);
            float light = lit(vP, n) * 1.5;
            gl_FragColor = vec4(mix(mix(shade * .55, paint, .1 + .12 * max(n.y, 0.)), mix(paint, vec3(1.), .4), clamp(light * 1.3, 0., 1.)), 1.);
        }`));

    // Their shadows, thrown across the floor by the screen.
    group.add(add(audience, /* glsl */ `
        ${SEATED}
        void main() {
            vP = seated(position);
            vN = normal;
            vec3 lamp = vec3(vP.x * .5, -.02, 0.);
            vP.y = min(vP.y, -.08);
            vec3 p = lamp + (vP - lamp) * ((uFloor - lamp.y) / (max(vP.y, uFloor) - lamp.y));
            vP = p;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`, /* glsl */ `
        varying vec3 vP, vN;
        ${COMMON}
        void main() {
            float m = front(vP);
            gl_FragColor = vec4(mix(mix(uShadeA, uShadeB, m), mix(uPaintA, uPaintB, m), .16), 1.);
        }`, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }));

    // Four sides of light between the K and the corners of the screen.
    const beamGeometry = new THREE.BufferGeometry();
    beamGeometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(36), 3));
    beamGeometry.setAttribute('aFar', new THREE.BufferAttribute(Float32Array.from({ length: 12 }, (_, i) => (i % 3 ? 1 : 0)), 1));
    const beam = add(beamGeometry, /* glsl */ `
        attribute float aFar;
        varying float vFar;
        void main() { vFar = aFar; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, /* glsl */ `
        varying float vFar;
        uniform float uBeam, uT;
        uniform vec3 uPaintA, uPaintB;
        void main() {
            float shutter = 1. - .75 * sin(uT * 3.14159);
            gl_FragColor = vec4(mix(mix(uPaintA, uPaintB, uT), vec3(1.), .5), uBeam * shutter * mix(.3, .035, sqrt(vFar)));
        }`, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    scene.add(beam);

    const cable = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#1b0710' }));
    scene.add(cable);

    const inverse = new THREE.Matrix4();
    const corner = new THREE.Vector3();

    // `look` is where the room ends up on screen once the camera has pulled back (p = 1).
    // Below zero the camera is closer than the screen's full width, for flying into a project.
    function pose({ p, aspect, look, width, height, depth, top, lamp }) {
        const apparent = width * (look.width / width) ** p;
        const back = (width / apparent - 1) * depth;
        const q = Math.max(0, p);
        // The screen takes the shape of the work, within a 16:9 area once the room is in view.
        const fit = THREE.MathUtils.lerp(1, Math.min(1, (aspect * 9) / 16), q);
        const side = 0.5 * fit;
        const half = side / aspect;
        const screenY = THREE.MathUtils.lerp(height / 2, look.y, q) + top;
        const eyeline = (height / 2 - THREE.MathUtils.lerp(height / 2, look.eyeline, q) - top) / depth;
        const stretch = (depth * width) / look.width / (width * VIEWER);
        group.matrix.set(
            width, 0, 0, 0,
            0, width, -eyeline * width * stretch, ((height / 2 - screenY) * (depth + back)) / depth,
            0, 0, width * stretch, -back,
            0, 0, 0, 1,
        );
        group.matrixWorldNeedsUpdate = true;
        uniforms.uHalf.value.set(side, half);
        uniforms.uAspect.value = aspect;
        uniforms.uCeiling.value = height > width ? CEILING * 1.7 : CEILING;
        uniforms.uFloor.value = -Math.max(FLOOR, half + 0.03);
        uniforms.uEye.value.set(0, 0, depth).applyMatrix4(inverse.copy(group.matrix).invert());

        const at = beamGeometry.attributes.position;
        const source = [0, height / 2 - lamp.y, 0];
        const corners = [[-side, half], [side, half], [side, -half], [-side, -half]].map(([x, y]) => corner.set(x, y, 0.01).applyMatrix4(group.matrix).toArray());
        corners.forEach((from, i) => at.array.set([...source, ...from, ...corners[(i + 1) % 4]], i * 9));
        at.needsUpdate = true;

        const length = lamp.y + height;
        cable.scale.set(Math.max(3, lamp.size * 0.035), length, 2);
        cable.position.set(0, height / 2 - lamp.y + length / 2, -lamp.size * 0.35);
    }

    function show({ a, b, t, glow, beam: power, seats }) {
        const theme = (slot, slide) => {
            uniforms[`uPaint${slot}`].value.copy(raw(THEMES[slide.room].paint));
            uniforms[`uShade${slot}`].value.copy(raw(THEMES[slide.room].shade));
            uniforms[`uBack${slot}`].value.copy(raw(slide.back ?? '#1b0710'));
            uniforms[`uSlide${slot}`].value = slide.texture ?? blank;
            const ratio = (slide.aspect ?? uniforms.uAspect.value) / uniforms.uAspect.value;
            uniforms[`uFit${slot}`].value.set(Math.max(1, 1 / ratio), Math.max(1, ratio), slide.lod ?? 0, 0);
        };
        theme('A', a);
        theme('B', b);
        uniforms.uT.value = t;
        uniforms.uGlow.value = glow;
        uniforms.uBeam.value = power;
        uniforms.uSeats.value = seats;
    }

    return { scene, pose, show };
}
