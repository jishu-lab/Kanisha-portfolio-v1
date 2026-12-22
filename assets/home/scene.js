import gsap from 'gsap';
import { createStage, SLICES } from './stage.js';
import { GLYPH, morphPoint, parsePath } from './outline.js';
import { drawHalftone } from './halftone.js';

const COLORS = { pink: '#ffa6d6', red: '#e3170a', cobalt: '#2b2bff' };
const ACTS = ['top', 'design', 'video', 'vfx', 'contact'];
const BAR = {
    top: ['#5c0a12', '#ffa6d6'],
    design: ['#ffffff', '#1a1ad6'],
    video: ['#14106b', '#ffd21f'],
    vfx: ['#00210e', '#3ff08a'],
    contact: ['#fff3f9', '#b80d06'],
};
const TURN = Math.PI * 2;
const FRAME_KEEP = [-2, -1, null, null, 0, null, null, 1, 2];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const lerp = (a, b, t) => a + (b - a) * t;

const LETTER = {
    x: 0, y: 0, size: 1, rx: 0, ry: 0, rz: 0,
    depth: 1, flat: 0, arm: 0, leg: 0, twist: 0, blast: 0, show: 1, follow: 1, dock: 0,
};
const PLATE = { clay: 0, final: 0, key: 0, push: 0, waterline: 0 };
const EDIT = { points: 0, handles: 0, cursor: 0 };

export function start() {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const outline = $('#g-K').getAttribute('d');
    const sections = Object.fromEntries(ACTS.map((id) => [id, document.getElementById(id)]));
    const bar = $('.bar');

    const k = { ...LETTER };
    const plate = { ...PLATE };
    const edit = { ...EDIT };
    const intro = { t: 0 };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const frames = $$('.frame').map((el) => ({ el, x: 0, y: 0, r: 0, show: 0 }));
    const editor = createEditor(outline, k, edit);
    drawHalftone($('.halftone'), outline);

    let stage = null;
    try {
        stage = createStage($('.stage'), outline);
        document.documentElement.classList.add('gl');
    } catch (error) {
        console.warn('WebGL is unavailable, showing the flat version.', error);
    }

    let W = 0;
    let V = 0;
    let H = 0;
    let marks = {};
    let timeline = null;
    let scroll = window.scrollY;
    let dirty = true;

    const visible = (selector, root) => $$(selector, root).find((el) => el.getClientRects().length > 0);

    // Position of an element once its act is pinned (or, for contact, fully scrolled to).
    function settle(el, act) {
        const box = el.getBoundingClientRect();
        const pin = $('.pin', sections[act]);
        const top = pin ? pin.getBoundingClientRect().top : marks.end - window.scrollY;
        return { x: box.left + box.width / 2, y: box.top - top + box.height / 2, size: box.height };
    }

    function build() {
        timeline?.revert();
        Object.assign(k, LETTER);
        Object.assign(plate, PLATE);
        Object.assign(edit, EDIT);
        for (const frame of frames) Object.assign(frame, { x: 0, y: 0, r: 0, show: 0 });

        W = document.documentElement.clientWidth;
        V = $('.pin').offsetHeight;
        H = $('.stage').offsetHeight;
        stage?.resize(W, H);

        const top = (id) => sections[id].getBoundingClientRect().top + window.scrollY;
        marks = Object.fromEntries(ACTS.map((id) => [id, top(id)]));
        marks.end = document.documentElement.scrollHeight - window.innerHeight;

        const tall = W / V < 0.8;
        const at = {
            top: settle(visible('[data-slot]', sections.top), 'top'),
            hero: tall ? { x: W * 0.5, y: V * 0.5, size: W * 0.72 } : { x: W * 0.5, y: V * 0.52, size: V * 0.78 },
            design: tall ? { x: W * 0.4, y: V * 0.36, size: Math.min(V * 0.36, W * 0.52) } : { x: W * 0.61, y: V * 0.54, size: Math.min(V * 0.58, W * 0.32) },
            video: tall ? { x: W * 0.52, y: V * 0.33, size: Math.min(V * 0.36, W * 0.66) } : { x: W * 0.69, y: V * 0.53, size: Math.min(V * 0.68, W * 0.4) },
            vfx: tall ? { x: W * 0.5, y: V * 0.36, size: Math.min(V * 0.42, W * 0.7) } : { x: W * 0.71, y: V * 0.5, size: Math.min(V * 0.7, W * 0.4) },
            contact: settle(visible('[data-slot]', sections.contact), 'contact'),
        };
        plate.waterline = V * (tall ? 0.66 : 0.74);
        const seaSize = tall ? W * 0.66 : Math.min(V * 0.56, W * 0.42);
        at.sea = { x: W * (tall ? 0.5 : 0.6), y: plate.waterline - seaSize * 0.485, size: seaSize };

        const poster = $('.poster-edit').getBoundingClientRect();
        const cover = Math.max(W / poster.width, V / poster.height) * 1.04;
        at.poster = editor.fit({ poster, cover, start: at.design, W, V });

        timeline = gsap.timeline({ paused: true, defaults: { ease: 'none' } });
        compose(timeline, at, { tall, cover, frameWidth: frames[0].el.offsetWidth });
        timeline.set({}, {}, marks.end);

        scroll = window.scrollY;
        dirty = true;
    }

    function compose(tl, at, { tall, cover, frameWidth }) {
        const to = (target, from, until, vars) => tl.to(target, { duration: Math.max(1, until - from), ...vars }, from);
        const move = (from, until, place, ease = 'power1.inOut') => to(k, from, until, { x: place.x, y: place.y, size: place.size, ease });
        Object.assign(k, at.top);

        // Opening: the K leaves its place in the name and knocks the other letters aside.
        const o = marks.top;
        const letters = $$('.letter', visible('.wordmark', sections.top)).filter((el) => !$('[data-slot]', el));
        move(o, o + V, at.hero, 'power2.inOut');
        to(k, o, o + V, { ry: TURN * 0.5, rx: 0.28, rz: -0.12, ease: 'power1.inOut' });
        letters.forEach((el, i) => {
            const side = tall ? (i % 2 ? 1 : -1) : i < 6 ? 1 : -1;
            const begin = o + V * (0.2 + (tall ? i * 0.02 : (i % 6) * 0.05));
            to(el, begin, begin + V * 0.62, {
                x: side * (1500 + (i % 3) * 700) + (tall ? 0 : 1600),
                y: i < 6 ? -500 - (i % 3) * 500 : 900 + (i % 3) * 300,
                rotation: side * (50 + i * 12),
                transformOrigin: '50% 50%',
                ease: 'power2.in',
            });
        });
        to('.roles', o + V * 0.25, o + V * 0.6, { autoAlpha: 0, y: 60, ease: 'power1.in' });

        // Design: the K goes flat, shows its points, gets redrawn, becomes a poster.
        const d = marks.design;
        tl.set('.wall', { scale: cover }, 0);
        tl.set('.wall-col:not([data-col="0"]) .poster, .wall-col[data-col="0"] .poster:not(.poster-edit)', { autoAlpha: 0 }, 0);
        tl.set('.edit-k', { autoAlpha: 0 }, 0);
        move(o + V, d, at.design);
        to(k, o + V, d - V * 0.06, { ry: TURN, rx: 0, rz: 0, ease: 'power2.out' });
        to(k, d - V * 0.4, d, { depth: 0.01, flat: 1, ease: 'power1.in' });
        to(k, d - V * 0.4, d, { follow: 0 });
        tl.set(k, { show: 0 }, d + V * 0.04);
        tl.set('.edit-k', { autoAlpha: 1 }, d + V * 0.04);

        to('.edit-fill', d + V * 0.06, d + V * 0.25, { fillOpacity: 0 });
        to(edit, d + V * 0.08, d + V * 0.5, { points: 1 });
        to(edit, d + V * 0.3, d + V * 0.6, { handles: 1, ease: 'power2.out' });
        tl.set(edit, { cursor: 1 }, d + V * 0.6);
        to(k, d + V * 0.66, d + V * 1.0, { arm: 1, ease: 'power2.inOut' });
        to(edit, d + V * 1.0, d + V * 1.12, { cursor: 2, ease: 'power2.inOut' });
        to(k, d + V * 1.14, d + V * 1.42, { leg: 1, ease: 'power2.inOut' });
        tl.set(edit, { cursor: 0 }, d + V * 1.48);
        to(edit, d + V * 1.45, d + V * 1.6, { handles: 0 });
        to(edit, d + V * 1.5, d + V * 1.65, { points: 0 });

        tl.set('.edit-fill', { fill: COLORS.red }, d + V * 1.44);
        to('.edit-fill', d + V * 1.5, d + V * 1.62, { fillOpacity: 1 });
        to('.edit-line', d + V * 1.5, d + V * 1.62, { strokeOpacity: 0 });
        to('.edit-flood', d + V * 1.56, d + V * 2.0, { attr: { r: 270 }, ease: 'power2.in' });
        to('.design-copy', d + V * 1.42, d + V * 1.66, { autoAlpha: 0, y: -V * 0.12, ease: 'power1.in' });
        to(editor.group, d + V * 1.6, d + V * 2.1, { t: 1, ease: 'power2.inOut' });

        tl.set('.wall .poster', { autoAlpha: 1 }, d + V * 2.02);
        to('.wall', d + V * 2.04, d + V * 3.05, { scale: 1, ease: 'power2.inOut' });
        for (const col of $$('.wall-col')) {
            const side = Number(col.dataset.col);
            if (side) tl.fromTo(col, { y: V * 0.34 * (side % 2 ? -1 : 1), immediateRender: false }, { y: 0, duration: V * 1.05, ease: 'power2.inOut' }, d + V * 2.04);
        }

        // Video: the K lifts off the poster, turns with the scroll, and is sliced in time.
        const v = marks.video;
        const lift = v - V;
        tl.set(k, { ...at.poster, ry: 0, show: 1, depth: 0.01, flat: 1 }, lift);
        tl.set('.edit-k', { autoAlpha: 0 }, lift + 1);
        move(lift + 1, v, at.video, 'power2.inOut');
        to(k, lift + 1, lift + V * 0.4, { depth: 1, flat: 0, ease: 'power1.out' });
        to(k, lift + V * 0.1, v - V * 0.1, { arm: 0, leg: 0, ease: 'power1.inOut' });
        to(k, lift + V * 0.15, v + V * 1.75, { ry: TURN * 2, ease: 'none' });
        to(k, lift + V * 0.3, v, { rx: 0.3, ease: 'power1.inOut' });
        to(k, v - V * 0.25, v + V * 0.75, { twist: 3.6, ease: 'sine.inOut' });
        to(k, v + V * 0.85, v + V * 1.7, { twist: 0, ease: 'sine.inOut' });
        to(k, v + V * 1.35, v + V * 1.75, { rx: 0, ease: 'power1.inOut' });
        to('.video-copy', v + V * 1.3, v + V * 1.6, { autoAlpha: 0, x: -W * 0.12, ease: 'power1.in' });

        // The spin becomes a strip of frames, then two runs of frames are cut out of it.
        const cut = v + V * 1.7;
        const middle = { x: W / 2, y: V / 2, size: frames[0].el.offsetHeight * 0.56 };
        move(cut - V * 0.12, cut + V * 0.24, middle, 'power2.inOut');
        frames.forEach((frame, i) => {
            const step = i - 4;
            tl.set(frame, { show: 1 }, step ? cut + V * 0.22 : cut + V * 0.1);
            tl.fromTo(frame.el, { scaleY: step ? 1 : 0, immediateRender: false }, { scaleY: 1, duration: V * 0.12, ease: 'power2.out' }, cut + V * 0.1);
            to(frame, cut + V * 0.24, cut + V * 0.72, { x: step * frameWidth, ease: 'power3.out' });
            const kept = FRAME_KEEP[i];
            if (kept === null) {
                const lag = Math.abs(step) === 1 ? 0 : 0.05;
                to(frame, cut + V * (1.02 + lag), cut + V * (1.42 + lag), {
                    y: V * 0.95, r: Math.sign(step) * (Math.abs(step) === 1 ? 0.5 : 0.9), x: step * frameWidth * 1.25, ease: 'power2.in',
                });
                tl.set(frame, { show: 0 }, cut + V * (1.43 + lag));
            } else if (step) {
                to(frame, cut + V * 1.3, cut + V * 1.62, { x: kept * frameWidth, ease: 'back.inOut(1.4)' });
            }
        });
        $$('.blades i').forEach((blade, i) => {
            const x = [-2.5, -0.5, 0.5, 2.5][i] * frameWidth;
            const begin = cut + V * (0.8 + i * 0.03);
            tl.set(blade, { x, autoAlpha: 1, scaleY: 0, transformOrigin: '50% 0%' }, begin);
            to(blade, begin + 1, begin + V * 0.1, { scaleY: 1, ease: 'power3.in' });
            to(blade, begin + V * 0.16, begin + V * 0.24, { scaleY: 0, transformOrigin: '50% 100%', ease: 'power2.out' });
        });
        to('.strip-copy', cut + V * 0.74, cut + V * 0.9, { autoAlpha: 1 });
        to('.strip-copy', marks.vfx - V, marks.vfx - V * 0.7, { autoAlpha: 0 });

        // VFX: wireframe, clay, final, then the green is keyed and the K stands in the sea.
        const f = marks.vfx;
        move(f - V, f, at.vfx, 'power2.inOut');
        to(k, f - V, f, { ry: TURN * 2 - 0.62, rx: 0.12, ease: 'power1.inOut' });
        const reach = at.vfx.size * 0.86;
        const edges = [Math.max(0, at.vfx.x - reach), Math.min(W, at.vfx.x + reach)];
        tl.set(plate, { clay: edges[0], final: edges[0] }, 0);
        to(k, f, f + V * 1.75, { ry: TURN * 2 + 0.5 });
        to(plate, f + V * 0.12, f + V * 0.95, { clay: edges[1] });
        to(plate, f + V * 0.75, f + V * 1.6, { final: edges[1] });
        const wipe = (selector, from, until) => {
            tl.set(selector, { x: edges[0], autoAlpha: 1 }, from);
            tl.to(selector, { x: edges[1], duration: until - from }, from + 0.01);
            tl.set(selector, { autoAlpha: 0 }, until + 1);
        };
        wipe('.wipe-clay', f + V * 0.12, f + V * 0.95);
        wipe('.wipe-final', f + V * 0.75, f + V * 1.6);
        tl.set(plate, { clay: 1e5, final: 1e5 }, f + V * 1.61);
        to('.vfx-copy-a', f + V * 1.6, f + V * 1.75, { autoAlpha: 0 });

        const s = f + V * 1.75;
        to(plate, s, s + V * 0.95, { key: 1, ease: 'power1.in' });
        to(plate, s, f + V * 4.8, { push: 1 });
        move(s, s + V * 0.95, at.sea, 'power2.inOut');
        to(k, s, s + V * 0.95, { ry: TURN * 2 - 0.42, rx: 0, ease: 'power1.inOut' });
        const near = { ...at.sea, size: at.sea.size * 1.14 };
        near.y = plate.waterline - near.size * 0.485;
        move(s + V * 0.95, marks.contact - V, near, 'sine.inOut');
        to(k, s + V * 0.95, marks.contact - V, { ry: TURN * 2 - 0.2, ease: 'sine.inOut' });
        to('.vfx-copy-b', s + V * 0.9, s + V * 1.1, { autoAlpha: 1 });

        // Contact: the K breaks apart, travels, and reassembles in its place in the name.
        const c = marks.contact - V;
        const land = marks.end;
        to(k, c, lerp(c, land, 0.48), { blast: 1, ease: 'power1.in' });
        to(k, lerp(c, land, 0.5), land - 2, { blast: 0, ease: 'power2.out' });
        to(k, lerp(c, land, 0.3), lerp(c, land, 0.8), { x: at.contact.x, y: at.contact.y, size: at.contact.size, ry: TURN * 2, ease: 'power2.inOut' });
        to(k, lerp(c, land, 0.3), lerp(c, land, 0.62), { dock: 1, ease: 'power1.inOut' });
        to('.vfx-copy-b', c, lerp(c, land, 0.3), { autoAlpha: 0 });
        to(k, lerp(c, land, 0.8), land - 2, { follow: 1 });
    }

    // With motion reduced each act shows one finished pose, attached to its own section.
    function buildStill() {
        build();
        timeline.revert();
        gsap.set('.wall .poster', { autoAlpha: 1 });
        Object.assign(k, LETTER, { follow: 0, arm: 1, leg: 1 });
        gsap.set('.edit-fill', { fill: COLORS.red });
        gsap.set('.edit-flood', { attr: { r: 270 } });
        gsap.set('.edit-line', { strokeOpacity: 0 });
        gsap.set('.vfx-copy-a', { autoAlpha: 0 });
        gsap.set('.vfx-copy-b', { autoAlpha: 1 });
        editor.group.t = 1;
        editor.draw();
        dirty = true;
    }

    function currentAct(y) {
        return ACTS.findLast((id) => sections[id].getBoundingClientRect().top <= y) ?? 'top';
    }

    const styleOf = {
        top: () => [COLORS.red, 0],
        design: (leaving) => [leaving ? COLORS.red : COLORS.pink, 0],
        video: () => [COLORS.cobalt, 0],
        vfx: () => [COLORS.red, 1],
        contact: () => [COLORS.pink, 0],
    };

    function paint(time) {
        const y = window.scrollY;
        const { uniforms, ocean } = stage;

        // Where one act meets the next, the K is drawn in both styles, split on that line.
        const act = currentAct(0);
        const next = ACTS[ACTS.indexOf(act) + 1];
        const line = next ? sections[next].getBoundingClientRect().top : Infinity;
        const split = line < H;
        const [above, abovePasses] = styleOf[act](y > marks.design + V);
        const [below, belowPasses] = split ? styleOf[next](false) : [above, abovePasses];
        uniforms.uAbove.value.set(above);
        uniforms.uBelow.value.set(below);
        uniforms.uPasses.value.set(abovePasses, belowPasses);
        uniforms.uBoundary.value = split ? line : 1e5;
        uniforms.uCut.value.set(COLORS.red);

        uniforms.uDepth.value = Math.max(0.01, k.depth);
        uniforms.uFlat.value = k.flat;
        uniforms.uMorph.value.set(k.arm, k.leg);
        uniforms.uBlast.value = k.blast < 0.002 ? 0 : k.blast;
        const sliced = Math.abs(k.twist) > 0.002;
        uniforms.uTwist.value = k.twist;
        uniforms.uSlices.value = sliced ? SLICES : 1;
        stage.geometry.instanceCount = sliced ? SLICES : 1;
        uniforms.uClay.value = plate.clay;
        uniforms.uFinal.value = plate.final;

        const back = intro.t;
        const lean = k.follow * (1 - back);
        stage.letter.visible = k.show > 0.5;
        stage.place(
            stage.letter,
            lerp(k.x, W * 0.5, back),
            // Docked means attached to the contact section while it scrolls into view.
            lerp(k.y, V * 0.5, back) + k.dock * (marks.end - y),
            k.size * (1 + back * 2.6),
            k.rx + pointer.y * 0.28 * lean + back * 0.9,
            k.ry + pointer.x * 0.5 * lean - back * TURN * 0.9,
            k.rz + back * 0.5,
        );

        const pinTop = $('.pin', sections.video).getBoundingClientRect().top;
        let n = 0;
        frames.forEach((frame, i) => {
            if (i === 4) return;
            const mesh = stage.takes[n++];
            mesh.visible = frame.show > 0.5 && pinTop > -V && Math.abs(frame.x) > 1;
            if (mesh.visible) stage.place(mesh, W / 2 + frame.x, V / 2 + frame.y + pinTop, frame.el.offsetHeight * 0.56, 0, (i - 4) * 0.42, -frame.r, 1);
        });

        const sea = act === 'vfx' && plate.key > 0.001;
        ocean.uKey.value = plate.key;
        ocean.uPush.value = plate.push;
        ocean.uTime.value = reduced.matches ? 4 : time;
        ocean.uBoundary.value = split ? line / H : 1;
        ocean.uHorizon.value = 1 - plate.waterline / H;
        ocean.uOrigin.value.set(k.x / W, 1 - k.y / H);
        // While shards are flying nothing should be clipped at the waterline.
        const dry = plate.key < 0.98 || k.blast > 0.002;
        stage.render({ sea, waterline: dry ? 1e5 : plate.waterline });
        return sea;
    }

    function place(frame) {
        frame.el.style.visibility = frame.show > 0.5 ? 'visible' : 'hidden';
        gsap.set(frame.el, { x: frame.x, y: frame.y, rotation: (frame.r * 180) / Math.PI });
    }

    let barAct = null;
    function updateBar() {
        const act = currentAct(28);
        if (act === barAct) return;
        barAct = act;
        bar.dataset.act = act;
        bar.style.setProperty('--bar', BAR[act][0]);
        bar.style.setProperty('--bar-text', BAR[act][1]);
        for (const link of $$('nav a', bar)) {
            if (link.hash === `#${act}`) link.setAttribute('aria-current', 'true');
            else link.removeAttribute('aria-current');
        }
    }

    let sea = false;
    let lastY = -1;
    function tick(time, delta) {
        const y = Math.max(0, window.scrollY);
        if (reduced.matches) {
            if (y === lastY && !dirty) return;
            lastY = y;
            dirty = false;
            updateBar();
            poseStill();
            if (stage) paint(4);
            return;
        }

        const ease = 1 - Math.exp(-delta / 90);
        const before = scroll;
        scroll = Math.abs(y - scroll) < 0.3 ? y : lerp(scroll, y, ease);
        pointer.x += (pointer.tx - pointer.x) * ease * 0.6;
        pointer.y += (pointer.ty - pointer.y) * ease * 0.6;
        const settling = Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) > 0.002;
        const moved = scroll !== before || y !== lastY;
        if (!moved && !dirty && !sea && !intro.t && !(settling && k.follow)) return;

        if (moved || dirty) {
            timeline.time(Math.min(scroll, marks.end));
            frames.forEach(place);
            editor.draw();
            updateBar();
        }
        lastY = y;
        dirty = false;
        if (stage) sea = paint(time);
    }

    let stillAt = {};
    function poseStill() {
        const act = currentAct(V / 2);
        const at = stillAt[act];
        const pin = $('.pin', sections[act]);
        const top = pin ? pin.getBoundingClientRect().top : marks.end - window.scrollY;
        Object.assign(k, LETTER, at, { follow: 0, y: at.y + top });
        plate.key = act === 'vfx' ? 1 : 0;
        plate.clay = plate.final = 1e5;
        plate.waterline = (act === 'vfx' ? at.waterline : V) + top;
    }

    function measureStill() {
        buildStill();
        const tall = W / V < 0.8;
        const waterline = V * (tall ? 0.66 : 0.74);
        const size = tall ? W * 0.66 : Math.min(V * 0.56, W * 0.42);
        stillAt = {
            top: settle(visible('[data-slot]', sections.top), 'top'),
            design: { x: 0, y: 0, size: 1, show: 0 },
            video: tall
                ? { x: W * 0.52, y: V * 0.33, size: Math.min(V * 0.36, W * 0.66), rx: 0.3, ry: 0.5, twist: 3.2 }
                : { x: W * 0.69, y: V * 0.53, size: Math.min(V * 0.68, W * 0.4), rx: 0.3, ry: 0.5, twist: 3.2 },
            vfx: { x: W * (tall ? 0.5 : 0.6), y: waterline - size * 0.485, size, ry: -0.42, waterline },
            contact: settle(visible('[data-slot]', sections.contact), 'contact'),
        };
    }

    const rebuild = () => (reduced.matches ? measureStill() : build());

    function playIntro() {
        if (reduced.matches || !stage || window.scrollY > V * 0.2) return;
        const letters = $$('.letter > *', visible('.wordmark', sections.top)).filter((el) => !el.matches('[data-slot]'));
        intro.t = 1;
        gsap.set(letters, { x: -900, scale: 0.2, opacity: 0, transformOrigin: '0% 100%' });
        gsap.set('.roles a', { y: 24, opacity: 0 });
        gsap.timeline()
            .to(intro, { t: 0, duration: 1.25, ease: 'power3.inOut' }, 0)
            .to(letters, { x: 0, scale: 1, opacity: 1, duration: 0.75, ease: 'back.out(1.5)', stagger: 0.045 }, 0.95)
            .to('.roles a', { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out', stagger: 0.07 }, 1.5)
            .set(intro, { t: 0, onComplete: () => { dirty = true; } });
    }

    addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        pointer.tx = (event.clientX / W) * 2 - 1;
        pointer.ty = (event.clientY / H) * 2 - 1;
    }, { passive: true });

    let pending;
    let lastHeight = window.innerHeight;
    addEventListener('resize', () => {
        // Mobile browsers fire this when the address bar slides away; the layout does not change.
        const sameWidth = document.documentElement.clientWidth === W;
        if (sameWidth && matchMedia('(pointer: coarse)').matches && Math.abs(window.innerHeight - lastHeight) < 140) return;
        clearTimeout(pending);
        pending = setTimeout(() => {
            lastHeight = window.innerHeight;
            rebuild();
        }, 120);
    });
    reduced.addEventListener('change', () => location.reload());
    stage?.renderer.domElement.addEventListener('webglcontextrestored', () => { dirty = true; });

    rebuild();
    playIntro();
    document.documentElement.classList.remove('waiting');
    gsap.ticker.add(tick);
    // Text metrics move the contact section slightly once the webfont arrives.
    document.fonts.ready.then(rebuild);
}

function createEditor(outline, k, edit) {
    const commands = parsePath(outline);
    const NS = 'http://www.w3.org/2000/svg';
    const root = $('.edit-k');
    const fill = $('.edit-fill');
    const line = $('.edit-line');
    const cursor = $('.edit-cursor');
    const add = (parent, name, attributes) => {
        const el = document.createElementNS(NS, name);
        for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
        return parent.appendChild(el);
    };

    const anchors = [];
    const handles = [];
    let last = null;
    for (const { type, points: p } of commands) {
        if (type === 'Z') continue;
        const end = p.slice(-2);
        if (type === 'C') {
            handles.push({ from: last, tip: p.slice(0, 2) }, { from: end, tip: p.slice(2, 4) });
        }
        anchors.push({ at: end });
        last = end;
    }
    for (const handle of handles) {
        handle.stem = add($('.edit-handles'), 'line', {});
        handle.knob = add($('.edit-handles'), 'circle', { r: 6 });
    }
    for (const anchor of anchors) anchor.el = add($('.edit-points'), 'rect', { x: -7, y: -7, width: 14, height: 14 });

    const group = { t: 0 };
    let start = { x: 150, y: 200, scale: 0.2 };
    const finish = { x: 142, y: 214, scale: 0.36 };

    function draw() {
        const move = (x, y) => morphPoint(x, y, k.arm, k.leg);
        const d = commands
            .map(({ type, points: p }) => {
                let out = type;
                for (let i = 0; i < p.length; i += 2) out += `${move(p[i], p[i + 1]).map((n) => n.toFixed(1)).join(' ')} `;
                return out;
            })
            .join('');
        fill.setAttribute('d', `${d}Z`);
        line.setAttribute('d', `${d}Z`);

        anchors.forEach(({ at, el }, i) => {
            const [x, y] = move(...at);
            const scale = Math.min(1, Math.max(0, edit.points * 2 - i / anchors.length));
            el.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
        });
        for (const { from, tip, stem, knob } of handles) {
            const [ax, ay] = move(...from);
            const [bx, by] = move(...tip);
            const x = lerp(ax, bx, edit.handles);
            const y = lerp(ay, by, edit.handles);
            stem.setAttribute('x1', ax);
            stem.setAttribute('y1', ay);
            stem.setAttribute('x2', x);
            stem.setAttribute('y2', y);
            stem.style.opacity = knob.style.opacity = edit.handles > 0.01 ? 1 : 0;
            knob.setAttribute('cx', x);
            knob.setAttribute('cy', y);
        }

        const grip = [move(830, -570), move(714, -25)];
        const step = Math.max(0, edit.cursor - 1);
        cursor.style.opacity = edit.cursor > 0 ? 1 : 0;
        cursor.setAttribute('transform', `translate(${lerp(grip[0][0], grip[1][0], step)} ${lerp(grip[0][1], grip[1][1], step)})`);

        const x = lerp(start.x, finish.x, group.t);
        const y = lerp(start.y, finish.y, group.t);
        const scale = lerp(start.scale, finish.scale, group.t);
        root.setAttribute('transform', `translate(${x} ${y}) scale(${scale}) translate(${-GLYPH.cx} ${-GLYPH.cy})`);
    }

    // Matches the K inside the zoomed-in poster to the pose the 3D letter hands over.
    function fit({ poster, cover, start: pose, W, V }) {
        const unit = poster.width / 300;
        const zoomed = unit * cover;
        start = {
            x: 150 + (pose.x - W / 2) / zoomed,
            y: 200 + (pose.y - V / 2) / zoomed,
            scale: pose.size / zoomed / GLYPH.height,
        };
        group.t = 0;
        return {
            x: W / 2 + (finish.x - 150) * unit,
            y: V / 2 + (finish.y - 200) * unit,
            size: finish.scale * GLYPH.height * unit,
        };
    }

    return { draw, fit, group };
}
