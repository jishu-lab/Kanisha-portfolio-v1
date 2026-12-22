import gsap from 'gsap';
import { createStage, SLICES } from './stage.js';
import { paintOpening } from './opening.js';
import { createReel } from './reel.js';
import { createRoom } from './room.js';
import { GLYPH, morphPoint, parsePath } from './outline.js';

const COLORS = { ink: '#070707', silver: '#c9c8c5', cut: '#4b4b4d' };
const ACTS = ['top', 'projects', 'design', 'video', 'vfx', 'contact'];
const ADVANCE = {K: 660, a: 539, n: 592, i: 240, s: 474, h: 592, A: 712, r: 370, o: 577};
const BAR = {
    top: ['transparent', '#141414'],
    projects: ['transparent', '#f0f0ee'],
    // Posters and photographs pass under the menu in these two, so it gets a ground of its own.
    design: ['#f0f0ee', '#141414'],
    vfx: ['#f0f0ee', '#141414'],
    video: ['transparent', '#f0f0ee'],
    contact: ['transparent', '#141414'],
};
const TURN = Math.PI * 2;
// When the first project slides in after the room has settled, and the distance between projects.
const FIRST_SLIDE = 0.35;
const PER_SLIDE = 0.9;
const SWING = 0.4;
const FRAME_KEEP = [-2, -1, null, null, 0, null, null, 1, 2];

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const lerp = (a, b, t) => a + (b - a) * t;

const LETTER = {
    x: 0, y: 0, size: 1, rx: 0, ry: 0, rz: 0,
    depth: 1, flat: 0, arm: 0, leg: 0, twist: 0, blast: 0, show: 1, follow: 1, dock: 0,
};
const PLATE = { clay: 0, final: 0, key: 0, push: 0, waterline: 0 };
// The screening room: how far the camera has pulled back, which slide is up, and how much of the floor lettering is lit.
const ROOM = { on: 0, p: 0, slide: 0, glow: 0.7, beam: 0, name: 0 };
const EDIT = { points: 0, handles: 0, cursor: 0 };

const forgetHash = () => history.replaceState(null, '', location.pathname + location.search);

// Which project to land on, if any. Only a real return from a project page counts: a refresh, or an
// old address with a project still on the end of it, starts at the opening like any other visit.
function returningFrom() {
    const [{ type } = {}] = performance.getEntriesByType('navigation');
    if (type === 'reload') {
        // The browser would otherwise put the page back where it was scrolled to.
        history.scrollRestoration = 'manual';
        forgetHash();
        window.scrollTo({ top: 0, behavior: 'instant' });
        addEventListener('load', () => setTimeout(() => { history.scrollRestoration = 'auto'; }), { once: true });
        return null;
    }
    if (!location.hash.startsWith('#work-')) return null;
    const work = location.hash.slice(1);
    const { origin, pathname } = document.referrer ? new URL(document.referrer) : {};
    const returned = type === 'back_forward' || (origin === location.origin && pathname.startsWith('/projects/'));
    forgetHash();
    return returned ? work : null;
}

export function start() {
    const returning = returningFrom();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const outline = $('#g-K').getAttribute('d');
    const sections = Object.fromEntries(ACTS.map((id) => [id, document.getElementById(id)]));
    const bar = $('.bar');

    const k = { ...LETTER };
    const plate = { ...PLATE };
    const edit = { ...EDIT };
    const room = { ...ROOM };
    const intro = { t: 0 };
    // Flying into the screen on the way to a project page, and back out of it.
    const dive = { t: 0, index: 0 };
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const frames = $$('.frame').map((el) => ({ el, x: 0, y: 0, r: 0, show: 0 }));
    const editor = createEditor(outline, k, edit);
    // Decoded ahead of time so the first frame they appear on does not stall.
    for (const img of $$('.shot img')) img.decode().catch(() => {});

    let stage = null;
    try {
        stage = createStage($('.stage'), outline);
        document.documentElement.classList.add('gl');
    } catch (error) {
        console.warn('WebGL is unavailable, showing the flat version.', error);
    }

    const reel = createReel(sections.projects, {
        stage,
        go: (index) => goToProject(index),
        open: (index, href) => openProject(index, href),
        changed: () => { dirty = true; },
    });
    const cinema = stage && createRoom(Object.fromEntries(
        Object.entries(ADVANCE).map(([char, advance]) => [char, { d: $(`#g-${char}`).getAttribute('d'), advance }]),
    ), stage.renderer.capabilities.getMaxAnisotropy());
    if (stage) {
        // Compile the room now, for the same reason as the ocean.
        cinema.pose({ p: 0, aspect: 1, look: { y: 32, width: 64, eyeline: 32 }, width: 64, height: 64, depth: stage.camera.position.z, top: 0, lamp: { y: 0, size: 10 } });
        cinema.show({ ...reel.slides(0), glow: 1, beam: 1, name: 1 });
        stage.renderRoom(cinema, 0, 64);
    }

    let W = 0;
    let V = 0;
    let H = 0;
    let marks = {};
    let poses = {};
    let timeline = null;
    let scroll = window.scrollY;
    let dirty = true;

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
        Object.assign(room, ROOM);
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
            top: settle($('[data-slot]', sections.top), 'top'),
            design: tall ? { x: W * 0.4, y: V * 0.36, size: Math.min(V * 0.36, W * 0.52) } : { x: W * 0.61, y: V * 0.54, size: Math.min(V * 0.58, W * 0.32) },
            video: tall ? { x: W * 0.52, y: V * 0.33, size: Math.min(V * 0.36, W * 0.66) } : { x: W * 0.69, y: V * 0.53, size: Math.min(V * 0.68, W * 0.4) },
            vfx: tall ? { x: W * 0.5, y: V * 0.36, size: Math.min(V * 0.42, W * 0.7) } : { x: W * 0.71, y: V * 0.5, size: Math.min(V * 0.7, W * 0.4) },
            contact: settle($('[data-slot]', sections.contact), 'contact'),
        };
        // Beside the portrait, which holds the right-hand side of the VFX act.
        at.aside = tall ? { x: W * 0.4, y: V * 0.26, size: Math.min(V * 0.27, W * 0.55) } : { x: W * 0.25, y: V * 0.47, size: Math.min(V * 0.56, W * 0.33) };
        plate.waterline = V * (tall ? 0.56 : 0.74);
        const seaSize = tall ? Math.min(V * 0.32, W * 0.56) : Math.min(V * 0.54, W * 0.35);
        at.sea = { x: W * (tall ? 0.37 : 0.29), y: plate.waterline - seaSize * 0.485, size: seaSize };
        const near = { ...at.sea, size: at.sea.size * 1.14 };
        near.y = plate.waterline - near.size * 0.485;
        at.near = near;
        at.projector = tall ? { x: W * 0.5, y: V * 0.145, size: V * 0.095 } : { x: W * 0.5, y: V * 0.115, size: V * 0.15 };
        // On narrower windows the menu reaches the middle, so the projector hangs below it.
        if (!tall && W < 1240) at.projector = { ...at.projector, y: 60 + V * 0.065, size: V * 0.13 };
        at.look = tall ? { y: V * 0.355, width: Math.min(W * 0.84, V * 0.6), eyeline: V * 0.17 } : { y: V * 0.44, width: Math.min(W * 0.5, V * 0.78), eyeline: V * 0.34 };
        poses = { top: at.top, sea: at.sea, projector: at.projector, look: at.look, waterline: plate.waterline };
        reel.layout({ look: at.look });
        paintArt();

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

        // Opening: it was playing in a cinema all along. The camera pulls back from it, and the K
        // comes down a second time as the projector.
        const o = marks.top;
        const p = marks.projects;
        tl.set(room, { on: 1 }, o + 1);
        if (stage) tl.set('.act-top .lockup', { autoAlpha: 0 }, o + 1);
        to(room, o + 1, p + V * 0.15, { p: 1, ease: 'power2.inOut' });
        tl.set(k, { x: at.projector.x, y: -at.projector.size, size: at.projector.size, ry: -TURN * 0.2 }, o + 1);
        to(k, p - V * 0.45, p + V * 0.1, { y: at.projector.y, ease: 'power2.out' });
        to(k, p - V * 0.45, p + V * 0.15, { ry: SWING, ease: 'power2.out' });
        to(room, p + V * 0.1, p + V * 0.22, { beam: 1, glow: 1, ease: 'power2.in' });
        to(room, p + V * 0.1, p + V * 0.7, { name: 1 });

        // Projects: the K swings to its other side with each change of slide.
        for (let i = 0; i < reel.count; i++) {
            const begin = p + V * (FIRST_SLIDE + i * PER_SLIDE);
            to(room, begin, begin + V * 0.38, { slide: i + 1, ease: 'power2.inOut' });
            to(k, begin, begin + V * 0.5, { ry: i % 2 ? SWING : -SWING, ease: 'sine.inOut' });
        }

        // Design: the K comes off its cable, goes flat, shows its points, gets redrawn, becomes a poster.
        const d = marks.design;
        const leave = d - V;
        tl.set('.wall', { scale: cover }, 0);
        tl.set('.wall-col:not([data-col="0"]) .poster, .wall-col[data-col="0"] .poster:not(.poster-edit)', { autoAlpha: 0 }, 0);
        tl.set('.edit-k', { autoAlpha: 0 }, 0);
        to(room, leave, leave + V * 0.12, { beam: 0, glow: 0.7 });
        if (stage) to('.reel', leave, leave + V * 0.25, { autoAlpha: 0 });
        move(leave, d, at.design);
        to(k, leave, d - V * 0.06, { ry: 0, ease: 'power2.inOut' });
        to(k, d - V * 0.4, d, { depth: 0.01, flat: 1, ease: 'power1.in' });
        to(k, d - V * 0.4, d, { follow: 0 });
        tl.set(room, { on: 0 }, d);
        tl.set(k, { show: 0 }, d + V * 0.04);
        tl.set('.edit-k', { autoAlpha: 1 }, d + V * 0.04);

        to('.edit-guides', d + V * 0.05, d + V * 0.3, { opacity: 1 });
        to('.edit-guides', d + V * 1.45, d + V * 1.6, { opacity: 0 });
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
                to(frame, cut + V * 1.3, cut + V * 1.62, { x: kept * frameWidth, ease: 'power3.inOut' });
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
        to(k, f, f + V * 1.62, { ry: TURN * 2 + 0.5 });
        to(plate, f + V * 0.12, f + V * 0.95, { clay: edges[1] });
        to(plate, f + V * 0.75, f + V * 1.6, { final: edges[1] });
        const wipe = (selector, from, until, [left, right] = edges) => {
            tl.set(selector, { x: left, autoAlpha: 1 }, from);
            tl.to(selector, { x: right, duration: until - from }, from + 0.01);
            tl.set(selector, { autoAlpha: 0 }, until + 1);
        };
        wipe('.wipe-clay', f + V * 0.12, f + V * 0.95);
        wipe('.wipe-final', f + V * 0.75, f + V * 1.6);
        tl.set(plate, { clay: 1e5, final: 1e5 }, f + V * 1.61);
        to('.vfx-copy-a', f + V * 1.6, f + V * 1.75, { autoAlpha: 0 });

        // The K shoves the title out to make room for the photo, which is then keyed the same way.
        move(f + V * 1.64, f + V * 2.15, at.aside, 'power2.inOut');
        to('.vfx-title', f + V * 1.64, f + V * 2.05, { x: -W * 0.7, ease: 'power2.inOut' });
        const span = [W - $('.shot').offsetWidth, W];
        const photo = [f + V * 2.0, f + V * 2.55];
        const keyed = [f + V * 2.75, f + V * 3.35];
        tl.set('.shot', { autoAlpha: 1 }, photo[0]);
        tl.fromTo('.shot', { clipPath: 'inset(0% 100% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: photo[1] - photo[0] }, photo[0]);
        tl.fromTo('.shot-photo', { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 100%)', duration: keyed[1] - keyed[0] }, keyed[0]);
        wipe('.wipe-photo', ...photo, span);
        wipe('.wipe-key', ...keyed, span);

        const s = f + V * 3.5;
        to('.shot-sea', s + V * 0.2, s + V * 0.95, { opacity: 1 });
        to(plate, s, s + V * 0.95, { key: 1, ease: 'power1.in' });
        to(plate, s, marks.contact, { push: 1 });
        move(s, s + V * 0.95, at.sea, 'power2.inOut');
        to(k, s, s + V * 0.95, { ry: TURN * 2 - 0.42, rx: 0, ease: 'power1.inOut' });
        const c = marks.contact - V;
        move(s + V * 0.95, c, at.near, 'sine.inOut');
        to(k, s + V * 0.95, c, { ry: TURN * 2 - 0.2, ease: 'sine.inOut' });
        to('.vfx-copy-b', s + V * 0.9, s + V * 1.1, { autoAlpha: 1 });

        // Contact: the K breaks apart, travels, and reassembles in its place in the name.
        const land = marks.end;
        to(k, c, lerp(c, land, 0.48), { blast: 1, ease: 'power1.in' });
        to(k, lerp(c, land, 0.5), land - 2, { blast: 0, ease: 'power2.out' });
        to(k, lerp(c, land, 0.3), lerp(c, land, 0.8), { x: at.contact.x, y: at.contact.y, size: at.contact.size, ry: TURN * 2, ease: 'power2.inOut' });
        to(k, lerp(c, land, 0.3), lerp(c, land, 0.62), { dock: 1, ease: 'power1.inOut' });
        to('.vfx-copy-b', c, lerp(c, land, 0.3), { autoAlpha: 0 });
        to(k, lerp(c, land, 0.8), land - 2, { follow: 1 });
    }

    function paintArt() {
        if (!stage) return;
        const portrait = $('.portrait img');
        stage.setArt(paintOpening({ section: sections.top, wordmark: $('.wordmark', sections.top), portrait, width: W, height: H, ratio: stage.ratio() }));
        if (!portrait.complete) portrait.addEventListener('load', () => { paintArt(); dirty = true; }, { once: true });
    }

    // With motion reduced each act shows one finished pose, attached to its own section.
    function buildStill() {
        build();
        timeline.revert();
        gsap.set('.wall .poster', { autoAlpha: 1 });
        Object.assign(k, LETTER, { follow: 0, arm: 1, leg: 1 });
        gsap.set('.edit-flood', { attr: { r: 270 } });
        gsap.set('.edit-line', { strokeOpacity: 0 });
        gsap.set('.vfx-copy-a', { autoAlpha: 0 });
        gsap.set('.vfx-copy-b', { autoAlpha: 1 });
        gsap.set('.shot', { autoAlpha: 1 });
        gsap.set('.shot-photo, .vfx-title', { autoAlpha: 0 });
        gsap.set('.shot-sea', { opacity: 1 });
        editor.group.t = 1;
        editor.draw();
        dirty = true;
    }

    function currentAct(y) {
        return ACTS.findLast((id) => sections[id].getBoundingClientRect().top <= y) ?? 'top';
    }

    const styleOf = {
        top: () => [COLORS.ink, 0],
        design: () => [COLORS.ink, 0],
        video: () => [COLORS.silver, 0],
        vfx: () => [COLORS.ink, 1],
        projects: () => [COLORS.silver, 0],
        contact: () => [COLORS.ink, 0],
    };

    function paint(time) {
        const y = window.scrollY;
        const { uniforms, ocean } = stage;

        // Where one act meets the next, the K is drawn in both styles, split on that line.
        const screening = room.on > 0.5;
        // One pixel of slack: section edges can land on fractions of a pixel.
        const act = screening ? 'projects' : currentAct(1);
        const next = ACTS[ACTS.indexOf(act) + 1];
        // The room takes over from the ocean in place, so that join has no line.
        const line = next && next !== 'projects' ? sections[next].getBoundingClientRect().top : Infinity;
        const split = line < H;
        const [above, abovePasses] = styleOf[act]();
        const [below, belowPasses] = split ? styleOf[next]() : [above, abovePasses];
        uniforms.uAbove.value.set(above);
        uniforms.uBelow.value.set(below);
        uniforms.uPasses.value.set(abovePasses, belowPasses);
        uniforms.uBoundary.value = split ? line : 1e5;
        uniforms.uCut.value.set(COLORS.cut);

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
            lerp(k.y, V * 0.5, back) + k.dock * (marks.end - y) - dive.t * V * 0.6,
            k.size * (1 + back * 0.9 + dive.t),
            k.rx + pointer.y * 0.28 * lean + back * 0.35,
            k.ry + pointer.x * 0.5 * lean - back * 1.35,
            k.rz,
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
        if (!screening) {
            stage.render({ sea, waterline: dry ? 1e5 : plate.waterline });
            return sea;
        }

        const slide = dive.t ? dive.index + 1 : room.slide;
        if (slide < 1) {
            const { position, rotation, scale } = stage.letter;
            const kept = [position.clone(), rotation.clone(), scale.clone()];
            uniforms.uAbove.value.set(COLORS.ink);
            uniforms.uBoundary.value = 1e5;
            stage.place(stage.letter, poses.top.x, poses.top.y, poses.top.size, pointer.y * 0.28, pointer.x * 0.5, 0);
            reel.film(stage.shootOpening(), W / H);
            uniforms.uAbove.value.set(above);
            uniforms.uBoundary.value = split ? line : 1e5;
            position.copy(kept[0]);
            rotation.copy(kept[1]);
            scale.copy(kept[2]);
        }
        const offset = reduced.matches ? $('.pin', sections.projects).getBoundingClientRect().top : 0;
        const { look, projector } = poses;
        const slides = reel.slides(slide, lerp(1, W / look.width, dive.t));
        // Close enough for the picture to cover the window, which is how the project page starts.
        const close = Math.log(Math.max(W, H * slides.aspect) / W) / Math.log(look.width / W);
        cinema.pose({
            p: lerp(room.p, close, dive.t), aspect: slides.aspect, look, width: W, height: H, depth: stage.camera.position.z, top: offset,
            lamp: { y: Math.min(k.y, projector.y + offset) - dive.t * V * 0.6, size: projector.size },
        });
        cinema.show({ ...slides, glow: room.glow, beam: room.beam * (1 - dive.t) ** 2, name: room.name });
        stage.renderRoom(cinema, offset, reduced.matches ? Math.min(offset + V, line) : line);
        return reel.playing();
    }

    function goToProject(index) {
        if (reduced.matches) {
            stillSlide = index + 1;
            dirty = true;
            return;
        }
        // Without WebGL the projects are a normal grid and there is nothing to scroll through.
        if (stage) window.scrollTo({ top: projectTop(index) });
    }

    const projectTop = (index) => marks.projects + V * (FIRST_SLIDE + 0.63 + index * PER_SLIDE);

    // Returns false when the link should just be followed.
    function openProject(index, href) {
        if (dive.t) return true;
        // So that coming back, by the link or the browser, lands on this project.
        history.replaceState(null, '', `#${reel.id(index)}`);
        if (!stage || reduced.matches) return false;
        dive.index = index;
        document.documentElement.classList.add('diving');
        gsap.to(dive, { t: 1, duration: 0.95, ease: 'power3.in', onUpdate: () => { dirty = true; }, onComplete: () => location.assign(href) });
        return true;
    }

    function surface(index) {
        dive.index = index;
        dive.t = 1;
        dirty = true;
        document.documentElement.classList.add('diving');
        reel.ready(index).then(() => gsap.to(dive, {
            t: 0, duration: 1.1, ease: 'power3.out', delay: 0.1,
            onUpdate: () => { dirty = true; },
            onComplete: () => document.documentElement.classList.remove('diving'),
        }));
    }

    function place(frame) {
        frame.el.style.visibility = frame.show > 0.5 ? 'visible' : 'hidden';
        gsap.set(frame.el, { x: frame.x, y: frame.y, rotation: (frame.r * 180) / Math.PI });
    }

    let barAct = null;
    let barPaint = null;
    function updateBar() {
        const act = currentAct(28);
        // The walls of the cinema reach the menu well before its section does.
        const shrink = (poses.look.width / W) ** room.p * lerp(1, Math.min(1, ((W / H) * 9) / 16), room.p);
        const screenTop = lerp(H / 2, poses.look.y, room.p) - (shrink * H) / 2;
        const paint = act === 'top' && room.on && screenTop > 26 ? 'projects' : act;
        if (act === barAct && paint === barPaint) return;
        barAct = act;
        barPaint = paint;
        bar.dataset.act = act;
        bar.style.setProperty('--bar', BAR[paint][0]);
        bar.style.setProperty('--bar-text', BAR[paint][1]);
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
        if (y > 1) finishIntro();
        if (!moved && !dirty && !sea && !intro.t && !(settling && k.follow)) return;

        if (moved || dirty) {
            timeline.time(Math.min(scroll, marks.end));
            frames.forEach(place);
            editor.draw();
            updateBar();
            reel.update(room.on > 0.5 ? room.slide : 0);
        }
        lastY = y;
        dirty = false;
        if (stage) sea = paint(time);
    }

    let stillAt = {};
    let stillSlide = 1;
    function poseStill() {
        const act = currentAct(V / 2);
        const at = stillAt[act];
        const pin = $('.pin', sections[act]);
        const top = pin ? pin.getBoundingClientRect().top : marks.end - window.scrollY;
        Object.assign(k, LETTER, at, { follow: 0, y: at.y + top });
        plate.key = act === 'vfx' ? 1 : 0;
        Object.assign(room, act === 'projects' ? { on: 1, p: 1, slide: stillSlide, glow: 1, beam: 1, name: 1 } : ROOM);
        reel.update(stillSlide);
        plate.clay = plate.final = 1e5;
        plate.waterline = (act === 'vfx' ? at.waterline : V) + top;
    }

    function measureStill() {
        buildStill();
        const tall = W / V < 0.8;
        stillAt = {
            top: settle($('[data-slot]', sections.top), 'top'),
            design: { x: 0, y: 0, size: 1, show: 0 },
            video: tall
                ? { x: W * 0.52, y: V * 0.33, size: Math.min(V * 0.36, W * 0.66), rx: 0.3, ry: 0.5, twist: 3.2 }
                : { x: W * 0.69, y: V * 0.53, size: Math.min(V * 0.68, W * 0.4), rx: 0.3, ry: 0.5, twist: 3.2 },
            projects: poses.projector,
            vfx: { ...poses.sea, ry: -0.2, waterline: poses.waterline },
            contact: settle($('[data-slot]', sections.contact), 'contact'),
        };
    }

    const rebuild = () => (reduced.matches ? measureStill() : build());

    let introduction = null;
    function finishIntro() {
        introduction?.progress(1);
        introduction = null;
    }

    function playIntro() {
        if (reduced.matches || !stage || window.scrollY > V * 0.2) return;
        const letters = $$('.letter > *', $('.wordmark', sections.top)).filter((el) => !el.matches('[data-slot]'));
        intro.t = 1;
        gsap.set(letters, { x: -220, opacity: 0 });
        gsap.set('.roles a', { y: 16, opacity: 0 });
        const portrait = $('.portrait img');
        gsap.set(portrait, { yPercent: 105 });
        const rise = () => gsap.to(portrait, { yPercent: 0, duration: 1.4, ease: 'power4.out' });
        introduction = gsap.timeline()
            .call(() => portrait.decode().then(rise, rise), null, 1.25)
            .to(intro, { t: 0, duration: 1.4, ease: 'power3.inOut' }, 0)
            .to(letters, { x: 0, opacity: 1, duration: 0.9, ease: 'power4.out', stagger: 0.04 }, 1.05)
            .to('.roles a', { y: 0, opacity: 1, duration: 0.5, ease: 'power3.out', stagger: 0.07 }, 1.5)
            .set(intro, { t: 0, onComplete: () => { dirty = true; } });
    }

    addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch') return;
        pointer.tx = (event.clientX / W) * 2 - 1;
        pointer.ty = (event.clientY / H) * 2 - 1;
    }, { passive: true });

    // Everything is measured in screens, so a resize would otherwise land on a different scene.
    function bookmark() {
        const stops = [...ACTS.map((id) => marks[id]), marks.end];
        const i = Math.max(0, stops.findLastIndex((stop, n) => n < ACTS.length && stop <= lastY));
        return { i, t: Math.min(1, (lastY - stops[i]) / Math.max(1, stops[i + 1] - stops[i])) };
    }

    function restore({ i, t }) {
        const stops = [...ACTS.map((id) => marks[id]), marks.end];
        window.scrollTo({ top: lerp(stops[i], stops[i + 1], t), behavior: 'instant' });
        scroll = window.scrollY;
    }

    let pending;
    let kept = null;
    let lastHeight = window.innerHeight;
    addEventListener('resize', () => {
        // Mobile browsers fire this when the address bar slides away; the layout does not change.
        const sameWidth = document.documentElement.clientWidth === W;
        if (sameWidth && matchMedia('(pointer: coarse)').matches && Math.abs(window.innerHeight - lastHeight) < 140) return;
        kept ??= bookmark();
        clearTimeout(pending);
        pending = setTimeout(() => {
            lastHeight = window.innerHeight;
            rebuild();
            restore(kept);
            kept = null;
        }, 120);
    });
    addEventListener('keydown', (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (step && !event.altKey && !event.ctrlKey && !event.metaKey && currentAct(V / 2) === 'projects') reel.step(step);
    });
    // Built for one setting or the other, so start again if it really changes, but not for a flicker
    // while the page is loading or being left.
    const startedReduced = reduced.matches;
    let restart;
    reduced.addEventListener('change', () => {
        clearTimeout(restart);
        restart = setTimeout(() => { if (reduced.matches !== startedReduced) location.reload(); }, 400);
    });
    stage?.renderer.domElement.addEventListener('webglcontextrestored', () => { dirty = true; });

    // Coming back from a project page: start inside its picture and pull out to the room.
    const arriving = returning ? reel.find(returning) : -1;
    const land = () => {
        if (arriving < 0) return;
        if (reduced.matches) {
            stillSlide = arriving + 1;
            window.scrollTo({ top: marks.projects, behavior: 'instant' });
        } else if (stage) {
            window.scrollTo({ top: projectTop(arriving), behavior: 'instant' });
        } else {
            $$('.reel-item')[arriving].scrollIntoView({ block: 'center', behavior: 'instant' });
        }
        scroll = window.scrollY;
        dirty = true;
    };

    rebuild();
    land();
    if (arriving < 0) playIntro();
    else if (stage && !reduced.matches) surface(arriving);
    document.documentElement.classList.remove('waiting');
    gsap.ticker.add(tick);
    // Text metrics move the contact section slightly once the webfont arrives.
    document.fonts.ready.then(() => {
        rebuild();
        if (dive.t) land();
    });
    // Returning with the back button can restore this page exactly as it was left, mid-flight.
    addEventListener('pageshow', (event) => { if (event.persisted && dive.t) surface(dive.index); });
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

    // Every straight edge is kept as four samples, so that whatever the redraw does to it can be
    // turned back into the one bezier that passes through them.
    const anchors = [];
    const handles = [];
    const edges = [];
    let last = null;
    for (const { type, points: p } of commands) {
        if (type === 'Z') continue;
        anchors.push({ at: p });
        if (type === 'L') {
            const edge = { samples: [0, 1, 2, 3].map((n) => [lerp(last[0], p[0], n / 3), lerp(last[1], p[1], n / 3)]) };
            edges.push(edge);
            // Only the slanted strokes are ever curved.
            if (last[0] !== p[0] && last[1] !== p[1]) handles.push({ edge, end: 0 }, { edge, end: 1 });
        }
        last = p;
    }
    const controls = ([a, b, c, d]) => [0, 1].map((n) => [0, 1].map((axis) => (n
        ? (2 * a[axis] - 9 * b[axis] + 18 * c[axis] - 5 * d[axis]) / 6
        : (-5 * a[axis] + 18 * b[axis] - 9 * c[axis] + 2 * d[axis]) / 6)));
    for (const handle of handles) {
        handle.stem = add($('.edit-handles'), 'line', {});
        handle.knob = add($('.edit-handles'), 'circle', { r: 5 });
    }
    for (const anchor of anchors) anchor.el = add($('.edit-points'), 'rect', { x: -6, y: -6, width: 12, height: 12 });

    const group = { t: 0 };
    let start = { x: 150, y: 200, scale: 0.2 };
    const finish = { x: 120, y: 200, scale: 0.3 };

    function draw() {
        const move = (x, y) => morphPoint(x, y, k.arm, k.leg);
        const text = (point) => point.map((n) => n.toFixed(1)).join(' ');
        for (const edge of edges) {
            edge.now = edge.samples.map((point) => move(...point));
            edge.controls = controls(edge.now);
        }
        const d = `M${text(edges[0].now[0])}${edges.map(({ now, controls: [a, b] }) => `C${text(a)} ${text(b)} ${text(now[3])}`).join('')}`;
        fill.setAttribute('d', `${d}Z`);
        line.setAttribute('d', `${d}Z`);

        anchors.forEach(({ at, el }, i) => {
            const [x, y] = move(...at);
            const scale = Math.min(1, Math.max(0, edit.points * 2 - i / anchors.length));
            el.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
        });
        for (const { edge, end, stem, knob } of handles) {
            const [ax, ay] = edge.now[end * 3];
            const [bx, by] = edge.controls[end];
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

        const grip = [move(674, -720), move(694, 0)];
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
