import gsap from 'gsap';
import * as THREE from 'three';
import { THEMES } from './room.js';

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

// The slides in the projector. Slide 0 is the VFX shot, slide 1 the title card, then the projects.
export function createReel(section, { stage, go, changed }) {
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

    const shot = { room: 'sea' };
    const title = { room: 'pink', back: '#e3170a', aspect: 16 / 9 };
    const projects = items.map((item) => ({ room: item.dataset.room in THEMES ? item.dataset.room : 'pink' }));
    const deck = [shot, title, ...projects];

    if (stage) items.forEach((item, i) => load(item.querySelector('.reel-media'), projects[i]));

    function load(media, slide) {
        const isVideo = media.tagName === 'VIDEO';
        new THREE.ImageLoader().load(isVideo ? media.poster : media.src, (image) => {
            const texture = new THREE.Texture(image);
            texture.anisotropy = 4;
            texture.needsUpdate = true;
            stage.renderer.initTexture(texture);
            slide.still = slide.texture = texture;
            slide.aspect = image.naturalWidth / image.naturalHeight;
            slide.pixels = image.naturalWidth;
            changed();
        });
        if (!isVideo) return;
        slide.video = media;
        media.preload = 'metadata';
        // The still stays up until there is a frame to show.
        media.addEventListener('playing', () => {
            slide.texture = slide.film ??= new THREE.VideoTexture(media);
            slide.aspect = media.videoWidth / media.videoHeight;
            slide.pixels = 0;
            changed();
        });
    }

    function drawTitle() {
        const canvas = document.createElement('canvas');
        canvas.width = 1600;
        canvas.height = 900;
        const context = canvas.getContext('2d');
        context.fillStyle = '#e3170a';
        context.fillRect(0, 0, 1600, 900);
        context.fillStyle = '#ffa6d6';
        context.textAlign = 'center';
        const font = (size) => {
            context.font = `800 ${size}px "Anek Latin Variable", "Arial Narrow", sans-serif`;
            context.fontStretch = 'condensed';
            context.letterSpacing = `${-0.03 * size}px`;
        };
        font(100);
        const size = 100 * (1400 / context.measureText('Projects').width);
        font(size);
        const box = context.measureText('Projects');
        context.fillText('Projects', 790, 450 + (box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 2);
        title.texture?.dispose();
        title.texture = new THREE.CanvasTexture(canvas);
        title.texture.anisotropy = 4;
        title.pixels = 1600;
    }

    function layout({ look, H }) {
        width = look.width;
        Object.assign(screen.style, {
            width: `${width}px`,
            height: `${(width * 9) / 16}px`,
            left: `calc(50% - ${width / 2}px)`,
            top: `${look.y - (width * 9) / 32}px`,
        });
        if (stage && H) drawTitle();
    }

    const position = (slide) => (slide >= 1.5 ? clamp(slide - drag.x / width, 1.5, count + 1.3) : slide);

    function slides(slide) {
        const at = clamp(position(slide), 0, count + 1);
        const over = position(slide) - at;
        const a = Math.min(Math.floor(at), count);
        const t = at - a + over;
        for (const s of [deck[a], deck[a + 1]]) {
            const shown = width * Math.min(1, ((s.aspect ?? 16 / 9) * 9) / 16) * stage.ratio();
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
        const next = slide > 1.6 ? clamp(Math.round(slide) - 2, 0, count - 1) : -1;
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
        const link = index >= 0 && items[index].querySelector('a');
        screen.style.cursor = link ? 'pointer' : '';
    }

    function step(by) {
        const next = clamp(index + by, 0, count - 1);
        if (index >= 0 && next !== index) go(next);
    }

    buttons.forEach((button) => button.addEventListener('click', () => step(Number(button.dataset.step))));
    items.forEach((item, i) => item.addEventListener('focusin', () => { if (i !== index) go(i); }));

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
    screen.addEventListener('click', () => { if (!moved) items[index]?.querySelector('a')?.click(); });

    return {
        count,
        layout,
        slides,
        letterColor,
        update,
        step,
        shot: (texture, aspect) => Object.assign(shot, { texture, aspect }),
        playing: () => index >= 0 && Boolean(projects[index].video && !projects[index].video.paused),
    };
}
