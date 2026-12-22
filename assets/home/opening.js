// Paints the opening screen, minus the K, exactly where the browser has laid it out.
// Positions come from elements the entrance animation never moves, so it can run mid-entrance.
export function paintOpening({ section, wordmark, portrait, width, height, ratio }) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    const top = section.getBoundingClientRect().top;
    const fill = getComputedStyle(wordmark).color;

    context.scale(ratio, ratio);
    context.fillStyle = getComputedStyle(section).backgroundColor;
    context.fillRect(0, 0, width, height);
    if (portrait.complete && portrait.naturalWidth) {
        const box = section.querySelector('.portrait').getBoundingClientRect();
        context.drawImage(portrait, box.left, box.top - top, box.width, box.height);
    }

    for (const letter of wordmark.querySelectorAll('.letter')) {
        const use = letter.querySelector('use');
        if (use.matches('[data-slot]')) continue;
        const { a, b, c, d, e, f } = letter.getScreenCTM();
        const path = new Path2D(document.querySelector(use.getAttribute('href')).getAttribute('d'));
        context.setTransform(a * ratio, b * ratio, c * ratio, d * ratio, e * ratio, (f - top) * ratio);
        const halo = letter.closest('.halo');
        if (halo) {
            context.strokeStyle = getComputedStyle(halo).stroke;
            context.lineWidth = 64;
            context.lineJoin = 'round';
            context.stroke(path);
        } else {
            context.fillStyle = fill;
            context.fill(path);
        }
    }

    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (const role of section.querySelectorAll('.roles a')) {
        const font = getComputedStyle(role);
        const parent = role.offsetParent.getBoundingClientRect();
        context.font = `${font.fontWeight} semi-condensed ${font.fontSize} ${font.fontFamily}`;
        context.letterSpacing = font.letterSpacing;
        context.fillStyle = font.color;
        const { fontBoundingBoxAscent: up, fontBoundingBoxDescent: down } = context.measureText(role.textContent);
        context.fillText(role.textContent, parent.left + role.offsetLeft, parent.top - top + role.offsetTop + (role.offsetHeight + up - down) / 2);
    }
    return canvas;
}
