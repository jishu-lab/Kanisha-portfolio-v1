// Outline of the K, shared by the 3D mesh and the SVG bezier scene so they line up exactly.

export const GLYPH = { cx: 377, cy: -360, height: 720 };

export function parsePath(d) {
    const commands = [];
    for (const [, type, body] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
        commands.push({ type, points: (body.match(/-?\d*\.?\d+/g) ?? []).map(Number) });
    }
    return commands;
}

// Bends the arm and the leg of the K into curves that open out towards their ends. Nothing moves
// along the stem or at the height of the crotch, so the parts stay joined. The offset is a cubic
// along each stroke, which means a single bezier can draw it exactly. Mirrored in GLSL below.
const STEM = 194;
const CROTCH = -374;
const ARM = 150;
const LEG = 215;

export function morphPoint(x, y, arm, leg) {
    const u = Math.max(0, x - STEM) / 500;
    const t = (y - CROTCH) / (y < CROTCH ? -346 : 374);
    return [x + u * t * (y < CROTCH ? arm * ARM : leg * LEG * (1.6 * t - 0.6)), y];
}

export const MORPH_GLSL = /* glsl */ `
vec2 morphPoint(vec2 p, vec2 m) {
    float u = max(0., p.x - ${STEM}.) / 500.;
    bool upper = p.y < ${CROTCH}.;
    float t = (p.y - ${CROTCH}.) / (upper ? -346. : 374.);
    return p + vec2(u * t * (upper ? m.x * ${ARM}. : m.y * ${LEG}. * (1.6 * t - .6)), 0.);
}`;
