import gsap from 'gsap';
import * as THREE from 'three';
import { THEMES } from './room.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// The slides in the projector. Slide 0 is the opening screen, then the projects.
export function createReel(section, { stage, go, open, changed }) {
    const root = section.querySelector('.reel');
    const screen = section.querySelector('.reel-screen');
    const items = [...section.querySelectorAll('.reel-item')];
    const count = items.length;
    const buttons = [...section.querySelectorAll('[data-step]')];
    const counter = section.querySelector('.reel-count b');
    const drag = { x: 0 };
    let index = -1;
    let width = 1;
    let moved = false;

    const opening = { room: 'opening', back: '#ffa6d6' };
    const projects = items.map((item) => ({ room: item.dataset.room in THEMES ? item.dataset.room : 'pink' }));
    const deck = [opening, ...projects];

    const loaded = stage ? items.map((item, i) => load(item.querySelector('.reel-media'), projects[i])) : [];

    function load(media, slide) {
        const isVideo = media.tagName === 'VIDEO';
        const still = new Promise((done) => new THREE.ImageLoader().load(isVideo ? media.poster : media.src, (image) => {
            const texture = new THREE.Texture(image);
            texture.anisotropy = 4;
            texture.needsUpdate = true;
            stage.renderer.initTexture(texture);
            slide.still = slide.texture = texture;
            slide.aspect = image.naturalWidth / image.naturalHeight;
            slide.pixels = image.naturalWidth;
            changed();
            done();
        }, undefined, done));
        if (!isVideo) return still;
        slide.video = media;
        media.preload = 'metadata';
        // The still stays up until there is a frame to show.
        media.addEventListener('playing', () => {
            slide.texture = slide.film ??= new THREE.VideoTexture(media);
            slide.aspect = media.videoWidth / media.videoHeight;
            slide.pixels = 0;
            changed();
        });
        return still;
    }

    function layout({ look }) {
        width = look.width;
        Object.assign(screen.style, {
            width: `${width}px`,
            height: `${(width * 9) / 16}px`,
            left: `calc(50% - ${width / 2}px)`,
            top: `${look.y - (width * 9) / 32}px`,
        });
    }

    const position = (slide) => (slide >= 0.7 ? clamp(slide - drag.x / width, 0.7, count + 0.3) : slide);

    function slides(slide, zoom = 1) {
        const at = clamp(position(slide), 0, count);
        const over = position(slide) - at;
        const a = Math.min(Math.floor(at), count - 1);
        const t = at - a + over;
        for (const s of [deck[a], deck[a + 1]]) {
            const shown = width * Math.min(1, ((s.aspect ?? 16 / 9) * 9) / 16) * stage.ratio() * zoom;
            s.lod = s.pixels ? Math.max(0, Math.log2(s.pixels / shown) - 0.4) : 0;
        }
        const mix = clamp(t, 0, 1);
        const aspect = (deck[a].aspect ?? 16 / 9) ** (1 - mix) * (deck[a + 1].aspect ?? 16 / 9) ** mix;
        return { a: deck[a], b: deck[a + 1], t, aspect };
    }

    const from = new THREE.Color();
    const to = new THREE.Color();
    function letterColor(slide) {
        const { a, b, t } = slides(slide);
        return from.set(THEMES[a.room].letter).lerp(to.set(THEMES[b.room].letter), clamp(t, 0, 1));
    }

    function update(slide) {
        const next = slide > 0.6 ? clamp(Math.round(slide) - 1, 0, count - 1) : -1;
        if (next === index) return;
        index = next;
        root.classList.toggle('is-on', index >= 0);
        items.forEach((item, i) => item.classList.toggle('is-on', i === index));
        if (index >= 0) counter.textContent = index + 1;
        buttons[0].disabled = index <= 0;
        buttons[1].disabled = index === count - 1;
        if (stage) {
            projects.forEach(({ video }, i) => {
                if (!video) return;
                if (i === index) video.play().catch(() => {});
                else video.pause();
            });
        }
    }

    function step(by) {
        const next = clamp(index + by, 0, count - 1);
        if (index >= 0 && next !== index) go(next);
    }

    buttons.forEach((button) => button.addEventListener('click', () => step(Number(button.dataset.step))));
    items.forEach((item, i) => item.addEventListener('focusin', () => { if (i !== index) go(i); }));

    items.forEach((item, i) => item.querySelector('a').addEventListener('click', (event) => {
        if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        if (open(i, event.currentTarget.href)) event.preventDefault();
    }));

    let start = null;
    screen.addEventListener('pointerdown', (event) => {
        if (event.button) return;
        start = event.clientX;
        moved = false;
        gsap.killTweensOf(drag);
        screen.setPointerCapture(event.pointerId);
    });
    screen.addEventListener('pointermove', (event) => {
        if (start === null) return;
        drag.x = clamp(event.clientX - start, -width, width);
        moved ||= Math.abs(drag.x) > 6;
        changed();
    });
    const release = (event) => {
        if (start === null) return;
        start = null;
        if (event.type === 'pointerup' && Math.abs(drag.x) > width * 0.12) step(drag.x < 0 ? 1 : -1);
        gsap.to(drag, { x: 0, duration: 0.45, ease: 'power2.out', onUpdate: changed });
    };
    screen.addEventListener('pointerup', release);
    screen.addEventListener('pointercancel', release);
    screen.addEventListener('click', () => { if (!moved) items[index]?.querySelector('a').click(); });

    return {
        count,
        layout,
        slides,
        letterColor,
        update,
        step,
        film: (texture, aspect) => Object.assign(opening, { texture, aspect }),
        find: (id) => items.findIndex((item) => item.dataset.work === id),
        id: (i) => items[i].dataset.work,
        ready: (i) => loaded[i],
        playing: () => index >= 0 && Boolean(projects[index].video && !projects[index].video.paused),
    };
}
