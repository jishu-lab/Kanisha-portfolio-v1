// Outline of the K, shared by the 3D mesh and the SVG bezier scene so they line up exactly.

export const GLYPH = { cx: 402, cy: -335, height: 670 };

export function parsePath(d) {
    const commands = [];
    for (const [, type, body] of d.matchAll(/([MLCZ])([^MLCZ]*)/g)) {
        commands.push({ type, points: (body.match(/-?\d*\.?\d+/g) ?? []).map(Number) });
    }
    return commands;
}

const clamp01 = (v) => Math.min(1, Math.max(0, v));

// Pulls the ball terminal out (arm) and kicks the foot (leg). Mirrored in GLSL below.
export function morphPoint(x, y, arm, leg) {
    const a = arm * clamp01((x - 500) / 139) * clamp01((-424 - y) / 72);
    const l = leg * clamp01((x - 370) / 30) * clamp01((y + 261) / 124);
    return [x + a * ((x - 725) * 0.25 + 170) + l * 190, y + a * ((y + 562) * 0.25 - 70)];
}

export const MORPH_GLSL = /* glsl */ `
vec2 morphPoint(vec2 p, vec2 m) {
    float a = m.x * clamp((p.x - 500.) / 139., 0., 1.) * clamp((-424. - p.y) / 72., 0., 1.);
    float l = m.y * clamp((p.x - 370.) / 30., 0., 1.) * clamp((p.y + 261.) / 124., 0., 1.);
    return p + a * ((p - vec2(725., -562.)) * .25 + vec2(170., -70.)) + vec2(l * 190., 0.);
}`;
