import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const make = (className, parent) => {
    const el = document.createElement('div');
    el.className = className;
    el.setAttribute('aria-hidden', 'true');
    parent.append(el);
    return el;
};

export function start() {
    const root = document.documentElement;
    const flight = $('.flight');
    const lead = $('.case-lead');

    for (const compare of $$('.compare')) {
        $('input', compare).addEventListener('input', ({ target }) => compare.style.setProperty('--split', `${target.value}%`));
    }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    gsap.registerPlugin(ScrollTrigger);
    land();
    for (const piece of $$('.piece-media')) reveal(piece, document.body.dataset.craft);
    follow($('.case-next-link'), $('.case-next-screen'));
    for (const link of $$('.case-back')) follow(link, lead);
    // The back button can restore this page as it was left, with a picture over the window.
    addEventListener('pageshow', (event) => {
        if (!event.persisted) return;
        gsap.set(flight, { autoAlpha: 0 });
        root.classList.remove('leaving');
    });

    function place(from, to, t) {
        const mix = (key) => `${from[key] + (to[key] - from[key]) * t}px`;
        Object.assign(flight.style, { left: mix('left'), top: mix('top'), width: mix('width'), height: mix('height') });
    }

    // The picture that filled the window settles into its place on the page.
    function land() {
        // A reload part way down the page has nothing to land on.
        if (window.scrollY > 40) {
            root.classList.remove('waiting');
            return;
        }
        const title = $('.case-head h1');
        const words = title.textContent.trim().split(/\s+/);
        title.setAttribute('aria-label', words.join(' '));
        title.replaceChildren(...words.flatMap((word) => {
            const mask = document.createElement('span');
            const inner = document.createElement('span');
            mask.className = 'rise';
            mask.setAttribute('aria-hidden', 'true');
            inner.textContent = word;
            mask.append(inner);
            return [mask, ' '];
        }));

        const details = '.case-head .case-back, .case-facts > div';
        gsap.set(flight, { autoAlpha: 1 });
        gsap.set(lead, { autoAlpha: 0 });
        gsap.set('.rise > span', { yPercent: 115 });
        gsap.set(details, { autoAlpha: 0, y: 24 });
        root.classList.remove('waiting');
        $('img', flight).decode().catch(() => {}).then(() => {
            const from = flight.getBoundingClientRect();
            const box = { t: 0 };
            gsap.timeline()
                // Measured every frame, so scrolling during the landing does not leave it behind.
                .to(box, { t: 1, duration: 1.15, ease: 'power3.inOut', onUpdate: () => place(from, lead.getBoundingClientRect(), box.t) }, 0.15)
                .set(lead, { autoAlpha: 1 })
                .set(flight, { autoAlpha: 0 })
                .to('.rise > span', { yPercent: 0, duration: 0.8, ease: 'power4.out', stagger: 0.07 }, 0.8)
                .to(details, { autoAlpha: 1, y: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05 }, 1.05);
        });
    }

    // Leaving is the reverse: a picture grows over the window, and the next page opens on it.
    function follow(link, frame) {
        link.addEventListener('click', (event) => {
            if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            if (root.classList.contains('leaving')) return;
            root.classList.add('leaving');
            const from = frame.getBoundingClientRect();
            const image = $('img', flight);
            image.src = $('img', frame)?.src ?? $('video', frame).poster;
            const to = { left: 0, top: 0, width: root.clientWidth, height: window.innerHeight };
            const box = { t: 0 };
            place(from, to, 0);
            gsap.set(flight, { autoAlpha: 1 });
            gsap.to(box, {
                t: 1, duration: 0.8, ease: 'power3.inOut',
                onUpdate: () => place(from, to, box.t),
                onComplete: () => location.assign(link.href),
            });
        });
    }
}

// Pictures arrive the way they were made: dragged out, cut together, or wiped in over green.
function reveal(piece, craft) {
    const media = $('img, video', piece);
    const scrub = () => gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: { trigger: piece, start: 'top 92%', end: 'top 25%', scrub: 0.4 },
    });

    if (craft === 'vfx') {
        const plate = make('green', piece);
        plate.innerHTML = '<b></b>'.repeat(4);
        const line = make('green-line', piece);
        scrub()
            .fromTo(plate, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 100%)', duration: 1 }, 0.2)
            .fromTo(line, { left: '0%' }, { left: '100%', duration: 1 }, 0.2)
            .set([plate, line], { autoAlpha: 0 });
        return;
    }

    // A before/after slider has its own handle to play with.
    if (piece.matches('.compare')) return;

    if (craft === 'video' && media.tagName === 'IMG') {
        const strips = make('strips', piece);
        const drop = [18, 74, 36, 100, 50, 86, 26];
        drop.forEach((_, i) => {
            const strip = make('', strips);
            const copy = media.cloneNode();
            copy.alt = '';
            strip.append(copy);
            strip.style.clipPath = `inset(0 ${100 - ((i + 1) * 100) / drop.length}% 0 ${(i * 100) / drop.length}%)`;
        });
        gsap.set(media, { autoAlpha: 0 });
        scrub()
            .fromTo([...strips.children], { yPercent: (i) => drop[i] }, { yPercent: 0, ease: 'power2.out', duration: 1 }, 0)
            .set(media, { autoAlpha: 1 })
            .set(strips, { autoAlpha: 0 });
        return;
    }

    const selection = make('selection', piece);
    selection.innerHTML = '<b></b>'.repeat(4) + '<svg viewBox="-2 -2 58 80"><path d="M0 0V62L17 47L29 74L42 68L30 42L52 40Z"/></svg>';
    scrub()
        .fromTo(selection, { width: '12%', height: '10%' }, { width: '100%', height: '100%', duration: 1 }, 0)
        .fromTo(media, { clipPath: 'inset(0% 88% 90% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: 1 }, 0)
        .to(selection, { autoAlpha: 0, duration: 0.12 });
}
