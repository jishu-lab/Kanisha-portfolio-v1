// Fills the halftone poster: a dot grid whose radius swells inside the letter.
export function drawHalftone(path, outline) {
    const context = document.createElement('canvas').getContext('2d');
    const letter = new Path2D(outline);
    const step = 9;
    let d = '';
    for (let row = 0; row * step < 400; row++) {
        for (let col = 0; col * step < 310; col++) {
            const x = col * step + (row % 2 ? step / 2 : 0);
            const y = row * step + 4;
            const inside = context.isPointInPath(letter, 402 + (x - 150) / 0.4, -335 + (y - 200) / 0.4);
            const r = inside ? 2.6 + 2.1 * (y / 400) : 0.9;
            d += `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
        }
    }
    path.setAttribute('d', d);
}
