import * as THREE from 'three';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLYPH, MORPH_GLSL, parsePath } from './outline.js';
import { OCEAN_FRAGMENT } from './ocean.js';

export const SLICES = 26;
const DEPTH = 0.24;
const FOV = 24;

function buildGeometry(d) {
    const s = 1 / GLYPH.height;
    const X = (x) => (x - GLYPH.cx) * s;
    const Y = (y) => -(y - GLYPH.cy) * s;

    const shape = new THREE.Shape();
    for (const { type, points: p } of parsePath(d)) {
        if (type === 'M') shape.moveTo(X(p[0]), Y(p[1]));
        if (type === 'L') shape.lineTo(X(p[0]), Y(p[1]));
        if (type === 'C') shape.bezierCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3]), X(p[4]), Y(p[5]));
    }

    const bevel = 0.012;
    let geometry = new THREE.ExtrudeGeometry(shape, {
        depth: DEPTH - bevel * 2,
        curveSegments: 7,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelOffset: -bevel,
        bevelSegments: 4,
    });
    geometry.translate(0, 0, bevel - DEPTH / 2);
    geometry.deleteAttribute('uv');
    geometry = toCreasedNormals(geometry, 0.7);
    // The two flat faces must not inherit the bevel's rounded normals.
    const { position: raw, normal } = geometry.attributes;
    for (let i = 0; i < raw.count; i += 3) {
        const z = [raw.getZ(i), raw.getZ(i + 1), raw.getZ(i + 2)];
        if (z.every((v) => Math.abs(Math.abs(v) - DEPTH / 2) < 1e-5)) {
            for (let v = 0; v < 3; v++) normal.setXYZ(i + v, 0, 0, Math.sign(z[0]));
        }
    }
    geometry = new TessellateModifier(0.11, 7).modify(geometry);

    const position = geometry.attributes.position;
    const count = position.count;
    const center = new Float32Array(count * 3);
    const random = new Float32Array(count * 3);
    for (let i = 0; i < count; i += 3) {
        const r = [Math.random(), Math.random(), Math.random()];
        for (let axis = 0; axis < 3; axis++) {
            const mean = (position.array[i * 3 + axis] + position.array[i * 3 + 3 + axis] + position.array[i * 3 + 6 + axis]) / 3;
            for (let v = 0; v < 3; v++) {
                center[(i + v) * 3 + axis] = mean;
                random[(i + v) * 3 + axis] = r[axis];
            }
        }
    }

    const instanced = new THREE.InstancedBufferGeometry();
    instanced.setAttribute('position', position);
    instanced.setAttribute('normal', geometry.attributes.normal);
    instanced.setAttribute('aCenter', new THREE.BufferAttribute(center, 3));
    instanced.setAttribute('aRandom', new THREE.BufferAttribute(random, 3));
    instanced.setAttribute('aSlice', new THREE.InstancedBufferAttribute(Float32Array.from({ length: SLICES }, (_, i) => i), 1));
    instanced.instanceCount = 1;
    return instanced;
}

const VERTEX_HEAD = /* glsl */ `
attribute vec3 aCenter; attribute vec3 aRandom; attribute float aSlice;
uniform float uSlices, uTwist, uDepth, uBlast; uniform vec2 uMorph;
varying vec3 vLocal; varying vec3 vFacing; varying float vSlice;
${MORPH_GLSL}
mat2 spin(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec3 tumble(vec3 p, vec3 r, float t) {
    p.xy = spin(t * (r.x * 14. - 7.)) * p.xy;
    p.yz = spin(t * (r.y * 14. - 7.)) * p.yz;
    return p;
}
float sliceAngle() { return uTwist * ((aSlice + .5) / uSlices - .5); }
float shardTime() { return smoothstep(0., 1., clamp(uBlast * 1.9 - (.5 - aCenter.x * .7) * .6 - aRandom.x * .3, 0., 1.)); }
#include <common>`;

const VERTEX_POSITION = /* glsl */ `
vec3 transformed = position;
vec2 font = morphPoint(vec2(position.x, -position.y) * ${GLYPH.height}. + vec2(${GLYPH.cx}., ${GLYPH.cy}.), uMorph);
transformed.xy = (font - vec2(${GLYPH.cx}., ${GLYPH.cy}.)) / ${GLYPH.height}. * vec2(1., -1.);
transformed.z *= uDepth;
vLocal = position; vFacing = normal; vSlice = aSlice;
if (uBlast > 0.) {
    float t = shardTime();
    vec3 local = tumble(transformed - aCenter, aRandom, t) * (1. - t * .35);
    vec3 drift = vec3(.9 + aRandom.y * 1.5, (aRandom.z - .42) * 1.7, (aRandom.x - .4) * 1.6);
    drift.y += sin(t * 3.14 + aRandom.y * 6.) * .22;
    transformed = aCenter + local + drift * t;
}
transformed.xz = spin(sliceAngle()) * transformed.xz;`;

const FRAGMENT_HEAD = /* glsl */ `
uniform float uSlices, uFlat, uBoundary, uWater, uPx, uHeight, uClay, uFinal;
uniform vec3 uAbove, uBelow, uCut, uLine; uniform vec2 uPasses;
varying vec3 vLocal; varying vec3 vFacing; varying float vSlice;
vec3 kColor; float kClay;
#include <common>`;

const FRAGMENT_STYLE = /* glsl */ `
if (uSlices > 1.) {
    float slice = clamp(floor((vLocal.y + .5) * uSlices), 0., uSlices - 1.);
    if (abs(slice - vSlice) > .5) discard;
}
vec2 px = vec2(gl_FragCoord.x / uPx, uHeight - gl_FragCoord.y / uPx);
if (px.y > uWater) discard;
bool below = px.y > uBoundary;
kColor = below ? uBelow : uAbove;
kClay = 0.;
bool passes = (below ? uPasses.y : uPasses.x) > .5;
bool wire = passes && px.x > uClay;
if (wire) {
    // Quad topology: only the grid directions that run along this surface are drawn.
    vec3 g = vLocal * 15. + .5;
    vec3 e = abs(fract(g - .5) - .5) / fwidth(g) + step(.86, abs(normalize(vFacing))) * 99.;
    if (min(e.x, min(e.y, e.z)) > .95) discard;
} else if (passes && px.x > uFinal) {
    kClay = 1.;
    kColor = vec3(.62, .6, .58);
}
diffuseColor.rgb = kColor;`;

const FRAGMENT_OUTPUT = /* glsl */ `
#include <opaque_fragment>
if (wire) gl_FragColor.rgb = uLine;
else if (uSlices > 1. && !gl_FrontFacing) gl_FragColor.rgb = uCut;
gl_FragColor.rgb = mix(gl_FragColor.rgb, kColor, uFlat);`;

function buildEnvironment(renderer) {
    const room = new THREE.Scene();
    const box = new THREE.BoxGeometry();
    const panel = (color, strength, scale, position) => {
        const mesh = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(strength), side: THREE.DoubleSide }));
        mesh.scale.set(...scale);
        mesh.position.set(...position);
        room.add(mesh);
    };
    panel('#8a8c90', 0.3, [20, 20, 20], [0, 0, 0]);
    panel('#ffffff', 7, [9, 0.2, 6], [-1, 8, 3]);
    panel('#ffffff', 5, [0.2, 9, 5], [-8, 1, 3]);
    panel('#eef2f6', 3.5, [0.2, 7, 3], [8, 1, 1]);
    panel('#ffffff', 1, [8, 2, 0.2], [2, 5.5, 9]);
    panel('#3a3a3c', 0.5, [16, 0.2, 16], [0, -8, 0]);
    const pmrem = new THREE.PMREMGenerator(renderer);
    const { texture } = pmrem.fromScene(room, 0.02);
    pmrem.dispose();
    return texture;
}

export function createStage(canvas, d) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setClearColor(0, 0);
    renderer.autoClear = false;

    const scene = new THREE.Scene();
    scene.environment = buildEnvironment(renderer);
    const key = new THREE.DirectionalLight('#ffffff', 1.75);
    key.position.set(-0.5, 0.9, 1);
    scene.add(key);
    const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 100);

    const linear = (hex) => new THREE.Color(hex);
    const uniforms = {
        uSlices: { value: 1 },
        uTwist: { value: 0 },
        uDepth: { value: 1 },
        uMorph: { value: new THREE.Vector2() },
        uBlast: { value: 0 },
        uFlat: { value: 0 },
        uBoundary: { value: 1e5 },
        uWater: { value: 1e5 },
        uPx: { value: 1 },
        uHeight: { value: 1 },
        uClay: { value: 0 },
        uFinal: { value: 0 },
        uAbove: { value: linear('#070707') },
        uBelow: { value: linear('#070707') },
        uPasses: { value: new THREE.Vector2() },
        uCut: { value: linear('#4b4b4d') },
        uLine: { value: linear('#141414') },
    };

    const material = new THREE.MeshPhysicalMaterial({ roughness: 0.5, specularIntensity: 0.6, clearcoat: 0.2, clearcoatRoughness: 0.45, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', VERTEX_HEAD)
            .replace('#include <beginnormal_vertex>', `vec3 objectNormal = normal;
                if (uBlast > 0.) objectNormal = tumble(objectNormal, aRandom, shardTime());
                objectNormal.xz = spin(sliceAngle()) * objectNormal.xz;`)
            .replace('#include <begin_vertex>', VERTEX_POSITION);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', FRAGMENT_HEAD)
            .replace('#include <color_fragment>', FRAGMENT_STYLE)
            .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 1., kClay);')
            .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - kClay;')
            .replace('#include <opaque_fragment>', FRAGMENT_OUTPUT);
    };

    const geometry = buildGeometry(d);
    const makeLetter = () => {
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.rotation.order = 'XYZ';
        scene.add(mesh);
        return mesh;
    };
    const letter = makeLetter();
    const takes = Array.from({ length: 8 }, makeLetter);

    const mirror = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
    const ocean = {
        uRes: { value: new THREE.Vector2(1, 1) },
        uTime: { value: 0 },
        uKey: { value: 0 },
        uHorizon: { value: 0.3 },
        uPush: { value: 0 },
        uOrigin: { value: new THREE.Vector2(0.5, 0.5) },
        uBoundary: { value: 0 },
        uMirror: { value: mirror.texture },
    };
    const plate = new THREE.Scene();
    const quad = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
            uniforms: ocean,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
            fragmentShader: OCEAN_FRAGMENT,
        }),
    );
    quad.frustumCulled = false;
    plate.add(quad);

    // The opening screen as one picture, so the cinema can show it: the lettering and portrait
    // are painted on a 2D canvas, and the live K is drawn over them.
    const art = new THREE.Scene();
    const artUniforms = { uMap: { value: null } };
    const artwork = new THREE.Mesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.ShaderMaterial({
            uniforms: artUniforms,
            depthTest: false,
            depthWrite: false,
            vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
            fragmentShader: 'varying vec2 vUv; uniform sampler2D uMap; void main() { gl_FragColor = texture2D(uMap, vUv); }',
        }),
    );
    artwork.frustumCulled = false;
    art.add(artwork);
    let film = new THREE.FramebufferTexture(1, 1);

    function setArt(canvas) {
        artUniforms.uMap.value?.dispose();
        const texture = new THREE.CanvasTexture(canvas);
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        renderer.initTexture(texture);
        artUniforms.uMap.value = texture;
    }

    let width = 1;
    let height = 1;
    let ratio = 1;

    function resize(w, h) {
        width = w;
        height = h;
        ratio = Math.min(devicePixelRatio, w * h > 1.6e6 ? 1.5 : 2);
        renderer.setPixelRatio(ratio);
        renderer.setSize(w, h, false);
        mirror.setSize(Math.ceil(w * ratio * 0.5), Math.ceil(h * ratio * 0.5));
        camera.aspect = w / h;
        // One world unit is one CSS pixel at z = 0.
        camera.position.z = h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
        camera.near = camera.position.z / 20;
        camera.far = camera.position.z * 4;
        camera.updateProjectionMatrix();
        uniforms.uHeight.value = h;
        ocean.uRes.value.set(w * ratio, h * ratio);
        film.dispose();
        film = new THREE.FramebufferTexture(Math.floor(w * ratio), Math.floor(h * ratio));
        film.minFilter = film.magFilter = THREE.LinearFilter;
    }

    // Front face sits on z = 0, so a K facing the camera matches its DOM outline.
    function place(mesh, x, y, size, rx, ry, rz, correct = 0) {
        mesh.scale.setScalar(size);
        mesh.position.set(x - width / 2, height / 2 - y, (-DEPTH / 2) * size * uniforms.uDepth.value);
        mesh.rotation.set(rx, ry + correct * Math.atan2(x - width / 2, camera.position.z), rz);
    }

    function render({ sea, waterline }) {
        renderer.setRenderTarget(null);
        renderer.clear();
        if (sea) {
            uniforms.uPx.value = ratio * 0.5;
            uniforms.uWater.value = waterline;
            renderer.setRenderTarget(mirror);
            renderer.clear();
            renderer.render(scene, camera);
            renderer.setRenderTarget(null);
            renderer.render(plate, camera);
        } else {
            uniforms.uWater.value = 1e5;
        }
        uniforms.uPx.value = ratio;
        renderer.render(scene, camera);
    }

    // Films the opening with the K where it currently is, for the cinema screen.
    function shootOpening() {
        uniforms.uWater.value = 1e5;
        uniforms.uPx.value = ratio;
        renderer.setRenderTarget(null);
        renderer.clear();
        renderer.render(art, camera);
        renderer.render(scene, camera);
        renderer.copyFramebufferToTexture(film);
        return film;
    }

    // Draws the room between two heights (CSS pixels), then the K in front of it.
    function renderRoom(room, from, to) {
        renderer.setRenderTarget(null);
        renderer.clear();
        uniforms.uWater.value = 1e5;
        uniforms.uPx.value = ratio;
        const start = Math.max(0, from);
        const end = Math.min(height, to);
        if (end > start) {
            renderer.setScissorTest(true);
            renderer.setScissor(0, height - end, width, end - start);
            renderer.render(room.scene, camera);
            renderer.setScissorTest(false);
        }
        renderer.clearDepth();
        renderer.render(scene, camera);
    }

    // One full pass up front, so every shader variant compiles now and not mid-scroll.
    resize(64, 64);
    render({ sea: true, waterline: 1e5 });
    shootOpening();

    return {
        renderer, uniforms, ocean, letter, takes, geometry, camera,
        resize, place, render, setArt, shootOpening, renderRoom,
        ratio: () => ratio,
    };
}
