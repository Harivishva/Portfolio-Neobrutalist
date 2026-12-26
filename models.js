// Shapes and models for the 3D scenes. Everything is built in code: no model files, no libraries.
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };
const linear = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);

/* ---------- matrices (column major) ---------- */
const M = {
    mul(a, b) {
        const o = new Array(16);
        for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
        return o;
    },
    all: (...m) => m.reduce(M.mul),
    t: (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
    s: (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1],
    x(a) { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; },
    y(a) { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; },
    z(a) { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
};

/* ---------- geometry: { p: positions, n: normals, i: triangles } ---------- */
const V = {
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k],
    cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    norm(a) { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
};
const grid = (rows, cols, at) => {
    const g = { p: [], n: [], i: [] };
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const [p, n] = at(r / rows, c / cols, r, c); g.p.push(...p); g.n.push(...n); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c, b = a + cols + 1; g.i.push(a, b, a + 1, a + 1, b, b + 1); }
    return g;
};
const join = (list) => {
    const g = { p: [], n: [], i: [] };
    for (const h of list) { const o = g.p.length / 3; for (const v of h.p) g.p.push(v); for (const v of h.n) g.n.push(v); for (const v of h.i) g.i.push(v + o); }
    return g;
};
const G = {
    // Spins a [radius, height] outline around the vertical axis; gentle corners are smoothed
    lathe(profile, seg = 48, arc = TAU) {
        const N = profile.slice(1).map((b, k) => { const a = profile[k], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1; return [d[1] / l, -d[0] / l]; });
        const near = (a, b) => a && b && a[0] * b[0] + a[1] * b[1] > 0.7;
        const blend = (a, b) => { const v = [a[0] + b[0], a[1] + b[1]], l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
        return join(N.map((n, k) => {
            const ends = [near(N[k - 1], n) ? blend(N[k - 1], n) : n, near(N[k + 1], n) ? blend(N[k + 1], n) : n];
            return grid(1, seg, (r, c) => { const a = c * arc, q = profile[k + r], m = ends[r], s = Math.sin(a), o = Math.cos(a); return [[q[0] * s, q[1], q[0] * o], [m[0] * s, m[1], m[0] * o]]; });
        }));
    },
    arc: (cx, cy, r, a, b, n = 5) => Array.from({ length: n + 1 }, (_, k) => { const t = mix(a, b, k / n); return [cx + Math.cos(t) * r, cy + Math.sin(t) * r]; }),
    disc: (r, h, b = 0.08, seg = 48) => G.lathe([[0, 0], ...G.arc(r - b, b, b, -Math.PI / 2, 0), ...G.arc(r - b, h - b, b, 0, Math.PI / 2), [0, h]], seg),
    ball: (r, seg = 32) => G.lathe(G.arc(0, 0, r, -Math.PI / 2, Math.PI / 2, seg / 2), seg),
    pill: (r, l, seg = 24) => G.lathe([...G.arc(0, 0, r, -Math.PI / 2, 0, 8), ...G.arc(0, l, r, 0, Math.PI / 2, 8)], seg),
    ring: (R, r, seg = 72, arc = TAU) => grid(seg, 14, (u, v) => { const a = u * arc, b = -v * TAU, s = Math.cos(b); return [[Math.cos(a) * (R + s * r), Math.sin(b) * r, Math.sin(a) * (R + s * r)], [Math.cos(a) * s, Math.sin(b), Math.sin(a) * s]]; }),
    box(w, h, d, r = 0.08) {
        const half = [w / 2, h / 2, d / 2]; r = Math.min(r, ...half);
        const steps = (s) => { const e = [0, 0.3, 0.65, 1].map((t) => -s + r * t); return [...e, ...e.map((v) => -v).reverse()]; };
        const faces = [];
        for (let k = 0; k < 3; k++) for (const sign of [-1, 1]) {
            const u = (k + 1) % 3, v = (k + 2) % 3, U = steps(half[u]), W = steps(half[v]);
            faces.push(grid(7, 7, (_, __, i, j) => {
                const q = []; q[k] = sign * half[k]; q[u] = U[sign > 0 ? j : i]; q[v] = W[sign > 0 ? i : j];
                const core = q.map((x, a) => clamp(x, r - half[a], half[a] - r)), n = V.norm(V.sub(q, core));
                return [V.add(core, n, r), n];
            }));
        }
        return join(faces);
    },
    // A round tube along a list of points
    tube(pts, r, seg = 10) {
        const rings = pts.map((p, k) => { const t = V.norm(V.sub(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(k - 1, 0)])), s = V.norm(V.cross(Math.abs(t[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0], t)); return [p, s, V.cross(t, s)]; });
        const wall = grid(pts.length - 1, seg, (_, v, k) => { const [p, s, u] = rings[k], a = v * TAU, n = V.add(s.map((x) => x * Math.cos(a)), u, Math.sin(a)); return [V.add(p, n, r), n]; });
        return join([wall, ...[0, pts.length - 1].map((k) => G.at(G.ball(r, 10), M.t(...pts[k])))]);
    },
    // A flat outline pushed into a slab; the outline must be visible from its middle
    slab(shape, d) {
        const g = { p: [], n: [], i: [] }, n = shape.length;
        for (const s of [1, -1]) { const o = g.p.length / 3; g.p.push(0, 0, s * d / 2); g.n.push(0, 0, s); for (const [x, y] of shape) { g.p.push(x, y, s * d / 2); g.n.push(0, 0, s); } for (let k = 0; k < n; k++) { const a = o + 1 + k, b = o + 1 + (k + 1) % n; g.i.push(o, s > 0 ? a : b, s > 0 ? b : a); } }
        shape.forEach((a, k) => { const b = shape[(k + 1) % n], m = V.norm([b[1] - a[1], a[0] - b[0], 0]), o = g.p.length / 3; g.p.push(...a, d / 2, ...a, -d / 2, ...b, d / 2, ...b, -d / 2); for (let q = 0; q < 4; q++) g.n.push(...m); g.i.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); });
        return g;
    },
    // Half a pipe wall, standing like a tunnel along z
    arch(inner, outer, len, a0 = 0, a1 = Math.PI) {
        const wall = (r, s) => grid(28, 1, (u, v) => { const a = mix(a0, a1, s > 0 ? u : 1 - u); return [[Math.cos(a) * r, Math.sin(a) * r, (v - 0.5) * len], [Math.cos(a) * s, Math.sin(a) * s, 0]]; });
        const face = (s) => grid(28, 1, (u, v) => { const a = mix(a0, a1, u), r = s > 0 ? mix(outer, inner, v) : mix(inner, outer, v); return [[Math.cos(a) * r, Math.sin(a) * r, s * len / 2], [0, 0, s]]; });
        return join([wall(outer, 1), wall(inner, -1), face(1), face(-1)]);
    },
    // Faceted mountain
    peak(r, h, sides, seed) {
        const noise = (a, b) => { const v = Math.sin(a * 12.9 + b * 78.2 + seed) * 43758.5; return v - Math.floor(v); };
        const rows = 6, at = (k, s) => { const t = k / rows, a = (s % sides) / sides * TAU, w = (1 - t) * r * mix(0.78, 1.14, noise(k, s % sides)) ; return [Math.cos(a) * w, t * h * (k && k < rows ? mix(0.93, 1.05, noise(s % sides, k)) : 1), Math.sin(a) * w]; };
        const g = { p: [], n: [], i: [] };
        const tri = (a, b, c) => { const n = V.norm(V.cross(V.sub(b, a), V.sub(c, a))), o = g.p.length / 3; g.p.push(...a, ...b, ...c); g.n.push(...n, ...n, ...n); g.i.push(o, o + 1, o + 2); };
        for (let k = 0; k < rows; k++) for (let s = 0; s < sides; s++) { const a = at(k, s), b = at(k, s + 1), c = at(k + 1, s), d = at(k + 1, s + 1); tri(a, c, b); if (k < rows - 1) tri(b, c, d); }
        return g;
    },
    at(g, m) {
        const o = { p: [], n: [], i: g.i }, l = [0, 1, 2].map((c) => m[c * 4] ** 2 + m[c * 4 + 1] ** 2 + m[c * 4 + 2] ** 2);
        for (let k = 0; k < g.p.length; k += 3) {
            const [x, y, z] = [g.p[k], g.p[k + 1], g.p[k + 2]], [a, b, c] = [g.n[k] / l[0], g.n[k + 1] / l[1], g.n[k + 2] / l[2]];
            for (let r = 0; r < 3; r++) o.p.push(m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
            o.n.push(...V.norm([0, 1, 2].map((r) => m[r] * a + m[4 + r] * b + m[8 + r] * c)));
        }
        return o;
    }
};
const star = (R, r, n = 5) => Array.from({ length: n * 2 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / n, q = k % 2 ? r : R; return [Math.cos(a) * q, Math.sin(a) * q]; });

/* ---------- colours: pale, middle, deep, accent ---------- */
const TONES = {
    robot: ["#ffffff", "#c9ff3b", "#6b3bff", "#ff5a36", "#ffc928"],
    peek: ["#ffffff", "#c9ff3b", "#6b3bff", "#ff5a36", "#57d9ff"],
    vision: ["#ffffff", "#57d9ff", "#24158a", "#ff5a36"],
    sos: ["#ffffff", "#ff5a36", "#24158a", "#6b3bff"],
    graph: ["#ffffff", "#a486ff", "#5a28f0", "#ff5a36"],
    mesh: ["#ffffff", "#8fe03a", "#1f8a4c", "#2f8bff"],
    glove: ["#ffffff", "#ff8ad8", "#e0218a", "#6b3bff"],
    echo: ["#ffffff", "#6f9bff", "#2436c9", "#ffc928"],
    grade: ["#ffffff", "#ffab1f", "#d95b00", "#6b3bff"],
    bili: ["#ffffff", "#ffd91f", "#e08a00", "#2f8bff"],
    trophy: ["#ffffff", "#6b3bff", "#24158a", "#ff5a36"],
    chip: ["#ffffff", "#57d9ff", "#6b3bff", "#ff5a36"],
    badge: ["#ffffff", "#6b3bff", "#24158a", "#c9ff3b"],
    rocket: ["#ffffff", "#57d9ff", "#6b3bff", "#ff5a36"]
};
const GOLD = "#ffb524", SKIN = "#f0b48c", WHITE = "#ffffff", NIGHT = "#1a1d2b";

/* ---------- models ----------
   add(pieces, options): pieces are [geometry, colour, gloss, matrix].
   options.m(t) gives the moving matrix, options.tint(t) an [r, g, b, amount] wash, options.fat(t) swells or thins it. */
const bob = (t, k = 1, s = 1.6) => Math.sin(t * s) * 0.09 * k;
const wave = (t) => 0.5 - 0.5 * Math.cos(t * TAU);
const MODELS = {
    monitor(add, [pale, mid, deep, pop]) {
        add([[G.disc(0.85, 0.16), pale, 0.4, M.t(0, 0, -0.1)], [G.disc(0.17, 0.9, 0.05), mid, 0.4, M.t(0, 0.1, -0.1)]]);
        add([[G.box(4.3, 3.0, 0.32, 0.24), pale, 0.5], [G.box(3.95, 2.65, 0.06, 0.03), deep, 0.8, M.t(0, 0, 0.16)]], { m: () => M.t(0, 2.35, 0) });
        const face = (m) => (t) => M.all(M.t(-0.62, 2.35, 0.24), M.y(Math.sin(t * 0.7) * 0.22), m);
        add([[G.ball(0.72), SKIN, 0.35, M.s(0.86, 1.06, 0.36)], [G.ball(0.76), NIGHT, 0.4, M.all(M.t(0, 0.34, -0.03), M.s(0.86, 0.68, 0.35))], [G.pill(0.05, 0.14, 12), "#d98f66", 0.2, M.t(0, -0.1, 0.25)], [G.at(G.ring(0.18, 0.032, 24, Math.PI), M.x(Math.PI / 2)), "#8c3b2b", 0.2, M.all(M.t(0, -0.28, 0.23))]], { m: face(M.s(1)) });
        for (const s of [-1, 1]) add([[G.ball(0.075, 16), NIGHT, 0.8]], { m: (t) => M.mul(face(M.t(s * 0.23, 0.06, 0.24))(t), M.s(1, t % 3.4 < 0.13 ? 0.12 : 1, 0.5)) });
        const L = [[G.box(0.36, 0.07, 0.07, 0.03), pop, 0.5, M.t(0.15, 0, 0)], [G.box(0.07, 0.36, 0.07, 0.03), pop, 0.5, M.t(0, -0.15, 0)]];
        [[-1, 1, 0], [1, 1, -Math.PI / 2], [1, -1, Math.PI], [-1, -1, Math.PI / 2]].forEach(([x, y, a]) => add(L, { m: (t) => { const k = 1 + wave(t * 0.4) * 0.07; return M.all(M.t(-0.62 + x * 0.95 * k, 2.35 + y * 1.05 * k, 0.3), M.z(a)); } }));
        add([[G.box(2.0, 0.05, 0.05, 0.025), "#ffffff", 0.2]], { m: (t) => M.t(-0.62, 2.35 + Math.sin(t * 1.4) * 0.95, 0.6) });
        [0, 1, 2, 3].forEach((k) => add([[G.box(1, 0.17, 0.08, 0.04), k === 1 ? pop : mid, 0.4, M.t(0.5, 0, 0)]], { m: (t) => M.all(M.t(0.72, 3.15 - k * 0.36, 0.24), M.s(0.45 + 0.5 * wave(t * 0.22 + k * 0.27), 1, 1)) }));
        const beat = [[0, 0], [0.25, 0], [0.33, 0.09], [0.42, 0], [0.5, -0.09], [0.6, 0.42], [0.7, -0.2], [0.78, 0], [1.05, 0]].map(([x, y]) => [x, y, 0]);
        add([[G.tube(beat, 0.032, 8), "#ffffff", 0.2]], { m: (t) => M.all(M.t(0.7, 1.45, 0.26), M.s(1, 0.6 + 0.5 * wave(t * 0.9), 1)) });
        add([[G.ball(0.23), deep, 0.8], [G.ball(0.12, 20), "#ffffff", 0.9, M.t(0, 0, 0.16)], [G.disc(0.1, 0.18, 0.03), pale, 0.4, M.t(0, -0.32, 0)]], { m: (t) => M.all(M.t(0, 4.13, 0.05), M.y(Math.sin(t * 0.7) * 0.5)) });
        add([[G.box(0.95, 0.32, 0.32, 0.09), pop, 0.5], [G.box(0.32, 0.95, 0.32, 0.09), pop, 0.5]], { m: (t) => M.all(M.t(1.95, 0.75 + bob(t), 1.45), M.y(t * 0.6)) });
    },
    pin(add, [pale, mid, deep, pop]) {
        const R = 0.92, cy = 3.05, tip = 0.75, a = Math.asin(R / (cy - tip));
        add([[G.lathe([[0.02, tip], ...G.arc(0, cy, R, -a, Math.PI / 2, 22)], 56), mid, 0.85], [G.ball(0.47), "#ffffff", 0.5, M.t(0, cy, 0.58)]], { m: (t) => M.all(M.t(0, 0.05 + bob(t, 1.6, 2), 0), M.y(Math.sin(t * 0.8) * 0.45)) });
        [0.75, 1.45, 2.15].forEach((r, k) => add([[G.ring(r, 0.09), "#ffffff", 0.4]], { m: (t) => M.t(0, 0.06 + 0.5 * Math.max(0, Math.sin(t * 2.4 - k * 0.95)) ** 3, 0), tint: (t) => [...linear(mid), Math.max(0, Math.sin(t * 2.4 - k * 0.95))] }));
        add([[G.box(1.7, 0.36, 1.0, 0.12), pop, 0.5], [G.box(0.62, 0.05, 0.4, 0.02), NIGHT, 0.9, M.t(-0.42, 0.19, 0)]], { m: () => M.all(M.t(-1.45, 0.2, 1.75), M.y(0.35)) });
        [0, 1, 2].forEach((k) => add([[G.disc(0.13, 0.16, 0.04, 24), "#ffffff", 0.4]], { m: (t) => { const q = (t * 0.8) % 3.2, d = Math.max(0, 1 - Math.abs(q - 0.4 - k * 0.35) * 7); return M.all(M.t(-1.45, 0.34 - d * 0.1, 1.75), M.y(0.35), M.t(0.1 + k * 0.29, 0, 0)); }, tint: (t) => { const q = (t * 0.8) % 3.2; return [...linear("#ffd23f"), q > 0.4 + k * 0.35 && q < 2.4 ? 1 : 0]; } }));
        add([[G.box(1.0, 1.85, 0.16, 0.12), NIGHT, 0.7], [G.box(0.86, 1.68, 0.04, 0.02), pale, 0.6, M.t(0, 0, 0.08)], [G.ball(0.17), mid, 0.6, M.all(M.t(0, 0.22, 0.12), M.s(1, 1, 0.5))], [G.box(0.55, 0.09, 0.04, 0.02), pop, 0.3, M.t(0, -0.25, 0.1)], [G.box(0.36, 0.09, 0.04, 0.02), mid, 0.3, M.t(-0.09, -0.43, 0.1)]], { m: (t) => { const q = (t * 0.8) % 3.2, s = q > 1.5 && q < 2.3 ? Math.sin(t * 46) * 0.04 : 0; return M.all(M.t(1.9, 1.02, 1.2), M.y(-0.3), M.z(s), M.x(-0.12)); } });
    },
    graph(add, [pale, mid, deep, pop]) {
        const levels = [[[-2.0, 1.15, 0.7, 0.5]], [[-0.85, 2.55, -0.3, 0.36], [-0.7, 0.95, 1.4, 0.34], [-0.75, 1.5, -1.3, 0.3]], [[0.55, 3.6, -0.5, 0.3], [0.65, 2.3, 0.5, 0.42], [0.75, 0.9, 1.5, 0.27], [0.6, 1.2, -1.4, 0.3]], [[1.95, 3.95, 0.1, 0.26], [2.1, 2.85, -0.7, 0.33], [2.05, 1.75, 0.95, 0.36], [2.1, 0.65, 0.1, 0.27]]];
        const links = [[0, 0, 0], [0, 0, 1], [0, 0, 2], [1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 2], [1, 2, 3], [2, 0, 0], [2, 1, 1], [2, 1, 2], [2, 2, 2], [2, 3, 3], [2, 0, 1]];
        const heat = (t, l) => { const q = t % 6.5; return clamp((q - 0.8 - l * 0.75) * 4) * clamp((6 - q) * 3); };
        links.forEach(([l, a, b]) => { const p = levels[l][a], q = levels[l + 1][b]; add([[G.tube([p.slice(0, 3), q.slice(0, 3)], 0.055, 10), "#ffffff", 0.3]], { tint: (t) => [...linear(pop), heat(t, l + 0.5)] }); });
        levels.forEach((list, l) => list.forEach(([x, y, z, r], k) => add([[G.ball(r), [deep, mid, pale, mid][(l + k) % 4], 0.75]], { m: (t) => { const h = heat(t, l), pulse = h * Math.max(0, Math.sin((t % 6.5 - 0.8 - l * 0.75) * 9)) * Math.exp(-(t % 6.5 - 0.8 - l * 0.75) * 1.8); return M.mul(M.t(x, y, z), M.s(1 + pulse * 0.55)); }, tint: (t) => [...linear(pop), heat(t, l)] })));
        add([[G.disc(0.09, 0.8, 0.03, 20), "#ffffff", 0.3, M.t(-2.0, 0, 0.7)]]);
    },
    mountain(add, [pale, mid, deep, pop]) {
        const top = (g, y, keep) => { const o = { p: [], n: [], i: [] }; for (let k = 0; k < g.i.length; k += 3) { const v = g.i.slice(k, k + 3); if ((v.every((q) => g.p[q * 3 + 1] > y)) === keep) { const b = o.p.length / 3; for (const q of v) { o.p.push(...g.p.slice(q * 3, q * 3 + 3)); o.n.push(...g.n.slice(q * 3, q * 3 + 3)); } o.i.push(b, b + 1, b + 2); } } return o; };
        const A = G.at(G.peak(1.7, 3.3, 11, 3), M.t(0.35, 0, -0.75)), B = G.at(G.peak(1.05, 1.9, 9, 8), M.t(1.75, 0, -1.05));
        add([[top(A, 2.1, false), mid, 0.1], [top(A, 2.1, true), "#ffffff", 0.2]]);
        add([[top(B, 1.2, false), deep, 0.1], [top(B, 1.2, true), pale, 0.2]]);
        const bank = (z) => -1.75 + Math.sin(z * 1.3) * 0.28;
        add([[grid(30, 4, (u, v) => { const z = mix(2.1, -2.1, u), x = bank(z) + (v - 0.5) * 0.95; return [[x, 0.05 + 0.02 * Math.sin(z * 9), z], V.norm([0, 1, -0.18 * Math.cos(z * 9)])]; }), pop, 0.95]], { m: (t) => M.t(0, 0.02 + 0.14 * wave(t * 0.12), 0) });
        const spots = [[-0.75, 0.0, 1.35], [0.35, 3.15, -0.75], [1.75, 0.95, 1.2]], tall = [1.25, 0.75, 0.5];
        spots.forEach(([x, y, z], k) => {
            add([[G.disc(0.06, tall[k], 0.02, 14), NIGHT, 0.4, M.t(x, y, z)], [G.ball(0.15, 20), "#ff4b33", 0.8, M.t(x, y + tall[k] + 0.08, z)]]);
            [0, 1].forEach((r) => add([[G.ring(0.42, 0.035, 40), "#ffffff", 0.3]], { m: (t) => M.mul(M.t(x, y + tall[k] + 0.08, z), M.s(0.35 + ((t * 0.7 + r * 0.5 + k * 0.33) % 1) * 1.15)), fat: (t) => -0.036 * ((t * 0.7 + r * 0.5 + k * 0.33) % 1) }));
        });
        const ends = spots.map(([x, y, z], k) => [x, y + tall[k] + 0.08, z]);
        add([[G.ball(0.12, 18), "#ffd23f", 0.7]], { m: (t) => { const q = (t * 0.55) % 2.4, k = Math.min(1, Math.floor(q)), f = clamp(q - k), a = ends[k], b = ends[k + 1]; return M.mul(M.t(mix(a[0], b[0], f), mix(a[1], b[1], f) + Math.sin(f * Math.PI) * 0.8, mix(a[2], b[2], f)), M.s(q > 2 ? 0.001 : 1)); } });
        add([[G.box(1.05, 0.7, 0.85, 0.05), "#ffffff", 0.2, M.t(1.75, 0.35, 1.2)], [G.slab([[-0.68, 0], [0.68, 0], [0, 0.52]].map(([x, y]) => [x, y - 0.17]), 1.02), "#ff4b33", 0.3, M.t(1.75, 0.87, 1.2)], [G.box(0.24, 0.42, 0.05, 0.02), deep, 0.2, M.t(1.75, 0.21, 1.64)]]);
        [[-0.15, 1.9, 0.75], [0.55, 1.95, 0.6], [-2.35, -0.2, 0.55], [2.45, 0.25, 0.5], [-0.95, -1.35, 0.8]].forEach(([x, z, s]) => add([[G.disc(0.07, 0.25, 0.02, 12), "#8a5a33", 0.1, M.t(x, 0, z)], [G.lathe([[0, 0.2], [0.36 * s * 1.2, 0.2], [0.02, 0.2 + s * 1.15]], 9), deep, 0.1, M.t(x, 0, z)]]));
    },
    hand(add, [pale, mid, deep, pop]) {
        const base = (t) => M.all(M.t(-0.25, 0, 0), M.y(0.12 + Math.sin(t * 0.6) * 0.22));
        add([[G.disc(0.62, 0.95, 0.12), pop, 0.4, M.t(0, 0, 0)], [G.at(G.disc(0.68, 0.24, 0.1), M.t(0, 0.82, 0)), deep, 0.5], [G.box(1.56, 1.6, 0.62, 0.28), "#ffffff", 0.35, M.t(0, 1.75, 0)], [G.box(0.72, 0.5, 0.14, 0.06), NIGHT, 0.6, M.t(0.04, 1.42, 0.34)], [G.box(0.24, 0.24, 0.06, 0.02), GOLD, 0.8, M.t(0.04, 1.42, 0.43)]], { m: base });
        // Signs as thumb, first, middle, ring, little: I love you, five, V, L
        const signs = [[1, 1, 0, 0, 1], [1, 1, 1, 1, 1], [0, 1, 1, 0, 0], [1, 1, 0, 0, 0]];
        const up = (t, f) => { const q = t / 2.6, k = Math.floor(q) % 4; return mix(signs[k][f], signs[(k + 1) % 4][f], ease((q % 1 - 0.72) / 0.28)); };
        const strip = (l) => [G.box(0.12, l, 0.05, 0.02), pop, 0.6, M.t(0, l / 2 + 0.02, 0.2)];
        [[-0.57, 2.42, 0.62, 0.55, 0.1], [-0.19, 2.5, 0.7, 0.62, 0.03], [0.19, 2.47, 0.66, 0.58, -0.04], [0.57, 2.36, 0.52, 0.45, -0.14]].forEach(([x, y, a, b, lean], k) => {
            const root = (t) => M.all(base(t), M.t(x, y, 0.02), M.z(lean), M.x((1 - up(t, k + 1)) * 1.62));
            add([[G.pill(0.2, a), "#ffffff", 0.35], strip(a)], { m: root });
            add([[G.pill(0.185, b), "#ffffff", 0.35], strip(b)], { m: (t) => M.all(root(t), M.t(0, a, 0), M.x((1 - up(t, k + 1)) * 1.6)) });
        });
        const thumb = (t) => M.all(base(t), M.t(-0.66, 1.4, 0.12), M.z(mix(-0.55, 0.95, up(t, 0))), M.x((1 - up(t, 0)) * 0.55));
        add([[G.pill(0.22, 0.55), "#ffffff", 0.35], strip(0.5)], { m: thumb });
        add([[G.pill(0.2, 0.42), "#ffffff", 0.35]], { m: (t) => M.all(thumb(t), M.t(0, 0.55, 0), M.z(mix(-0.5, -0.25, up(t, 0)))) });
        add([[G.box(1.7, 1.05, 0.36, 0.3), pop, 0.5], [G.slab([[-0.25, 0.2], [-0.42, -0.42], [0.2, 0.1]], 0.3), pop, 0.5, M.t(-0.4, -0.55, 0)]], { m: (t) => M.all(M.t(1.95, 3.55 + bob(t), 0.4), M.y(-0.15)) });
        [0, 1, 2].forEach((k) => add([[G.ball(0.13, 18), "#ffffff", 0.4]], { m: (t) => M.all(M.t(1.95, 3.55 + bob(t), 0.4), M.y(-0.15), M.t(-0.42 + k * 0.42, 0.13 * Math.max(0, Math.sin(t * 4 - k * 0.8)), 0.22)) }));
    },
    room(add, [pale, mid, deep, pop]) {
        add([[G.box(5.0, 3.0, 0.2, 0.06), mid, 0.2, M.t(0, 1.5, -1.85)], [G.box(1.1, 2.1, 0.08, 0.02), deep, 0.2, M.t(0.55, 1.05, -1.74)], [G.ball(0.07, 12), pop, 0.8, M.t(0.92, 1.05, -1.66)], [G.box(0.9, 0.9, 0.06, 0.03), pale, 0.6, M.t(-1.35, 1.95, -1.72)], [G.box(0.72, 0.72, 0.06, 0.02), "#9fd4ff", 0.9, M.t(-1.35, 1.95, -1.69)]]);
        const hit = (t, r) => { const q = (t * 1.5) % 4.4; return Math.max(0, 1 - Math.abs(q - r) * 2.2); };
        const flash = (r) => ({ tint: (t) => [...linear(pop), hit(t, r)] });
        add([[G.box(0.85, 0.85, 0.85, 0.08), pale, 0.3, M.all(M.t(0.25, 0.43, 0.75), M.y(0.3))]], flash(1.9));
        add([[G.box(0.6, 0.6, 0.6, 0.07), "#ff7a5c", 0.3, M.all(M.t(0.15, 1.15, 0.72), M.y(-0.2))]], flash(1.9));
        [0, 1, 2, 3].forEach((k) => add([[G.box(0.46, 0.3 * (k + 1), 1.7, 0.05), pale, 0.3, M.t(1.15 + k * 0.44, 0.15 * (k + 1), -0.35)]], flash(2.9 + k * 0.4)));
        const at = (t) => M.all(M.t(-1.7, 0.02 + Math.abs(Math.sin(t * 3)) * 0.05, 0.5), M.y(Math.PI / 2));
        add([[G.pill(0.34, 0.62), pop, 0.4, M.t(0, 1.05, 0)], [G.ball(0.33), SKIN, 0.3, M.t(0, 2.3, 0)], [G.ball(0.35), NIGHT, 0.4, M.all(M.t(0, 2.38, -0.05), M.s(1, 0.86, 1))], [G.box(0.5, 0.15, 0.14, 0.05), NIGHT, 0.9, M.t(0, 2.27, 0.27)], [G.ring(0.36, 0.075, 40), "#ffffff", 0.6, M.t(0, 1.2, 0)], [G.box(0.22, 0.17, 0.12, 0.04), NIGHT, 0.7, M.t(0, 1.2, 0.4)]], { m: at });
        for (const s of [-1, 1]) {
            add([[G.pill(0.14, 0.58), deep, 0.3, M.t(0, -0.58, 0)], [G.box(0.22, 0.13, 0.4, 0.05), "#ffffff", 0.3, M.t(0, -0.72, 0.07)]], { m: (t) => M.all(at(t), M.t(s * 0.17, 0.82, 0), M.x(Math.sin(t * 3) * s * 0.42)) });
            add([[G.pill(0.105, 0.55), pop, 0.4, M.t(0, -0.55, 0)], [G.ball(0.12, 16), SKIN, 0.3, M.t(0, -0.63, 0)]], { m: (t) => M.all(at(t), M.t(s * 0.42, 1.72, 0), M.z(s * 0.12), M.x(-Math.sin(t * 3) * s * 0.4)) });
        }
        [0, 1, 2].forEach((k) => add([[G.at(G.ring(1, 0.055, 40, 1.7), M.y(0.85)), "#ffffff", 0.3]], { m: (t) => { const q = ((t * 1.5 + k * 0.45) % 4.4); return M.mul(M.t(-1.35, 1.2, 0.5), M.s(0.2 + q * 0.85, 1, 0.2 + q * 0.62)); }, fat: (t) => { const q = ((t * 1.5 + k * 0.45) % 4.4) / 4.4; return -0.056 * q ** 1.5 - (q > 0.8 ? 0.02 : 0); } }));
    },
    grades(add, [pale, mid, deep, pop]) {
        const h = [0.7, 1.2, 1.05, 1.8, 2.4];
        const rise = (t, k) => h[k] * (1 + 0.07 * Math.sin(t * 1.4 - k * 0.7));
        h.forEach((_, k) => add([[G.box(0.78, 1, 0.78, 0.09), [pale, mid, pale, mid, pop][k], 0.4, M.t(0, 0.5, 0)]], { m: (t) => M.mul(M.t(-2.0 + k * 0.96, 0, 0.35 - k * 0.12), M.s(1, rise(t, k), 1)) }));
        const cap = (t) => M.all(M.t(1.84, rise(t, 4) + 0.12 + 0.16 * Math.abs(Math.sin(t * 1.4)), -0.13), M.y(0.35 + Math.sin(t * 0.7) * 0.25), M.z(-0.08));
        add([[G.lathe([[0, 0], [0.56, 0], [0.6, 0.05], [0.52, 0.5], [0, 0.5]], 40), NIGHT, 0.3], [G.box(1.75, 0.11, 1.75, 0.05), NIGHT, 0.4, M.all(M.t(0, 0.54, 0), M.y(Math.PI / 4))], [G.disc(0.09, 0.09, 0.03, 20), GOLD, 0.7, M.t(0, 0.59, 0)], [G.tube([[0, 0.64, 0], [0.4, 0.635, 0.28], [0.86, 0.6, 0.6]], 0.032, 8), GOLD, 0.6]], { m: cap });
        add([[G.tube([[0, 0, 0], [0, -0.42, 0]], 0.03, 8), GOLD, 0.6], [G.lathe([[0, -0.4], [0.07, -0.42], [0.12, -0.85], [0, -0.85]], 16), GOLD, 0.4]], { m: (t) => M.all(cap(t), M.t(0.88, 0.59, 0.61), M.z(Math.sin(t * 2.1) * 0.22), M.x(Math.cos(t * 1.7) * 0.16)) });
        const G4 = G.at(G.ring(0.62, 0.17, 60, TAU * 0.78), M.x(Math.PI / 2));
        add([[G4, mid, 0.6], [G.at(G.ring(0.62, 0.1, 60), M.x(Math.PI / 2)), pale, 0.3]], { m: (t) => M.all(M.t(-1.45, 3.15 + bob(t), -0.4), M.y(0.2), M.z(1.2 + Math.sin(t * 0.6) * 0.5)) });
        add([[G.box(1.0, 0.18, 0.74, 0.07), pop, 0.4], [G.box(0.94, 0.12, 0.72, 0.03), "#ffffff", 0.1, M.t(0.04, 0, 0.02)], [G.box(1.15, 0.16, 0.8, 0.06), mid, 0.4, M.all(M.t(-0.03, 0.2, 0), M.y(0.2))]], { m: () => M.all(M.t(-1.2, 0.1, 1.85), M.y(0.3)) });
    },
    cot(add, [pale, mid, deep, pop]) {
        add([[G.box(4.2, 0.4, 2.3, 0.14), "#ffffff", 0.4, M.t(-0.3, 0.2, 0)], [G.box(3.3, 0.28, 1.7, 0.13), mid, 0.2, M.t(-0.3, 0.5, 0)]]);
        add([[G.arch(1.83, 1.99, 1.9), pop, 0.7, M.t(-0.3, 0.42, -0.12)], [G.arch(1.8, 2.02, 0.12), "#ffffff", 0.6, M.t(-0.3, 0.42, 0.85)], [G.box(1.0, 0.13, 0.6, 0.05), "#ffffff", 0.2, M.t(-0.3, 2.2, 0.35)]]);
        const breathe = (t) => 1 + 0.025 * Math.sin(t * 1.8);
        add([[G.at(G.lathe([[0, -0.85], [0.2, -0.82], [0.36, -0.55], [0.47, 0], [0.45, 0.4], [0.32, 0.62], [0, 0.66]], 36), M.z(Math.PI / 2)), pale, 0.2, M.s(1, 0.85, 1)], ...[-0.3, 0.1, 0.42].map((x) => [G.at(G.ring([0.455, 0.47, 0.375][[-0.3, 0.1, 0.42].indexOf(x)], 0.028, 40), M.z(Math.PI / 2)), pop, 0.2, M.all(M.t(x, 0, 0), M.s(1, 0.85, 1))])], { m: (t) => M.all(M.t(0.18, 1.0, 0.3), M.s(1, breathe(t), breathe(t))) });
        const nod = (t) => M.all(M.t(-0.98, 1.1, 0.34), M.y(0.25), M.x(Math.sin(t * 0.9) * 0.04));
        add([[G.ball(0.46), SKIN, 0.3], [G.ball(0.49), pop, 0.2, M.all(M.t(-0.1, 0.06, -0.06), M.s(0.92, 0.95, 0.95))], [G.ball(0.12, 16), "#ffffff", 0.3, M.t(-0.52, 0.32, 0)], ...[[0.13, 0.16], [0.13, -0.16]].map(([x, y]) => [G.at(G.ring(0.075, 0.017, 16, Math.PI), M.x(Math.PI / 2)), NIGHT, 0.2, M.all(M.t(0.12 + x * 0.1, y * 0.95, 0.43), M.z(-Math.PI / 2 + Math.PI))]), [G.ball(0.07, 12), "#ee8d78", 0.2, M.all(M.t(0.26, 0, 0.37), M.s(1, 1, 0.5))]], { m: nod });
        add([[G.box(0.09, 0.06, 1.5, 0.03), "#ff5a3c", 0.4], [G.box(0.3, 0.13, 0.22, 0.05), "#ff5a3c", 0.4]], { m: (t) => M.t(-0.3 + Math.sin(t * 0.9) * 1.05, 2.05, 0.35) });
        add([[G.box(1.15, 2.0, 0.17, 0.13), NIGHT, 0.7], [G.box(1.0, 1.82, 0.04, 0.02), "#ffffff", 0.6, M.t(0, 0, 0.08)], [G.at(G.ring(0.33, 0.06, 40, Math.PI), M.x(-Math.PI / 2)), mid, 0.4, M.t(0, 0.22, 0.13)], [G.box(0.62, 0.1, 0.04, 0.02), pop, 0.3, M.t(0, -0.3, 0.11)], [G.box(0.4, 0.1, 0.04, 0.02), mid, 0.3, M.t(-0.11, -0.52, 0.11)]], { m: () => M.all(M.t(2.0, 1.06, 1.3), M.y(-0.35), M.x(-0.1)) });
        add([[G.box(0.05, 0.3, 0.05, 0.02), "#ff5a3c", 0.4, M.t(0, 0.14, 0)]], { m: (t) => M.all(M.t(2.0, 1.06, 1.3), M.y(-0.35), M.x(-0.1), M.t(0, 0.22, 0.17), M.z(Math.sin(t * 0.9) * 0.9)) });
    },
    trophy(add, [pale, mid, deep, pop]) {
        add([[G.disc(1.25, 0.95, 0.1), pale, 0.4], [G.disc(0.85, 0.62, 0.1), mid, 0.4, M.t(-1.72, 0, 0.75)], [G.disc(0.85, 0.42, 0.1), mid, 0.4, M.t(1.72, 0, 0.75)]]);
        const cup = [[0, 0], [0.62, 0], [0.62, 0.22], [0.4, 0.34], [0.16, 0.55], [0.13, 0.85], [0.24, 0.98], [0.62, 1.25], [0.86, 1.7], [0.96, 2.35], [1.02, 2.42], [0.94, 2.46], [0.84, 2.36], [0.74, 1.8], [0.5, 1.42], [0, 1.3]];
        const handle = (s) => [G.at(G.ring(0.45, 0.085, 40, Math.PI * 1.12), M.all(M.t(s * 0.86, 1.86, 0), M.z(s > 0 ? 0 : Math.PI), M.x(Math.PI / 2), M.y(Math.PI * 0.56))), GOLD, 0.95];
        add([[G.lathe(cup, 56), GOLD, 0.95], handle(1), handle(-1), [G.slab(star(0.36, 0.16), 0.16), "#ffffff", 0.5, M.all(M.t(0, 1.88, 0.86), M.x(-0.12))]], { m: (t) => M.all(M.t(0, 0.95, 0), M.y(Math.sin(t * 0.7) * 0.5)) });
        add([[G.slab(star(0.42, 0.18), 0.17), "#ffffff", 0.6]], { m: (t) => M.all(M.t(-1.72, 1.25 + bob(t), 0.75), M.y(t * 1.1)) });
        add([[G.ring(0.3, 0.12, 40), "#ff6a4a", 0.7]], { m: (t) => M.all(M.t(1.72, 0.95 + bob(t + 1), 0.75), M.x(1.3), M.z(t)) });
        const c = [pop, "#ff6a4a", "#ffffff", "#7fb4ff", "#ff9ecb"];
        for (let k = 0; k < 18; k++) { const a = k * 2.4, r = 1.1 + (k * 0.37 % 1.5), v = 0.35 + (k * 0.17 % 0.35), o = k * 0.71; add([[k % 3 ? G.box(0.36, 0.07, 0.25, 0.02) : G.disc(0.16, 0.07, 0.02, 16), c[k % 5], 0.4]], { m: (t) => { const y = 5 - ((t * v + o) % 1) * 4.8; return M.all(M.t(Math.cos(a) * r + Math.sin(t + k) * 0.15, y, Math.sin(a) * r * 0.8), M.x(t * 2 + k), M.z(t * 1.3 + k), M.s(clamp((5 - y) * 2) * clamp((y - 0.1) * 3) + 0.001)); }, still: true }); }
    },
    chip(add, [pale, mid, deep, pop]) {
        const legs = [];
        for (let s = 0; s < 4; s++) for (let k = 0; k < 7; k++) legs.push([G.at(G.box(0.17, 0.09, 0.5, 0.03), M.all(M.y(s * Math.PI / 2), M.t((k - 3) * 0.36, 0, 1.62))), "#e9edf7", 0.95], [G.at(G.box(0.17, 0.5, 0.09, 0.03), M.all(M.y(s * Math.PI / 2), M.t((k - 3) * 0.36, -0.21, 1.84))), "#e9edf7", 0.95]);
        const body = (t) => M.all(M.t(0, 0.72 + bob(t, 0.5), 0), M.y(Math.sin(t * 0.4) * 0.12));
        add([[G.box(3.1, 0.5, 3.1, 0.12), NIGHT, 0.45], ...legs, [G.box(1.6, 0.1, 1.6, 0.05), mid, 0.8, M.t(0, 0.27, 0)], [G.disc(0.12, 0.05, 0.02, 20), pale, 0.5, M.t(-1.2, 0.24, 1.2)]], { m: body });
        for (let i = 0; i < 9; i++) { const x = (i % 3 - 1) * 0.46, z = (Math.floor(i / 3) - 1) * 0.46; add([[G.box(0.36, 0.3, 0.36, 0.06), i % 4 === 0 ? pop : i % 2 ? "#ffffff" : deep, 0.5]], { m: (t) => M.mul(body(t), M.t(x, 0.4 + 0.55 * wave(t * 0.35 + i * 0.13 + (i % 2) * 0.3), z)) }); }
        for (let s = 0; s < 4; s++) for (const o of [-0.72, 0, 0.72]) {
            const pts = [[o, 0.05, 1.9], [o, 0.05, 2.1], [o * 1.25, 0.05, 2.5]].map(([x, y, z]) => [x, y, z]);
            add([[G.at(G.tube(pts, 0.045, 8), M.y(s * Math.PI / 2)), pop, 0.6], [G.at(G.disc(0.12, 0.1, 0.03, 16), M.mul(M.y(s * Math.PI / 2), M.t(o * 1.25, 0, 2.5))), pop, 0.6]], { tint: (t) => [1, 1, 1, wave(t * 0.6 + s * 0.25 + o * 0.3) ** 6 * 0.8] });
        }
        [[-2.0, 2.6, -0.8, "#ffc93c", 0.62], [2.05, 2.9, -0.6, pop, 0.55], [1.7, 2.05, 1.5, "#6fa0ff", 0.5]].forEach(([x, y, z, c, r], k) => add([[k === 1 ? G.ball(r * 0.75) : k ? G.ring(r * 0.7, r * 0.28, 48) : G.box(r, r, r, 0.1), c, 0.7]], { m: (t) => M.all(M.t(x, y + bob(t + k * 2, 1.4), z), M.y(t * 0.6 + k), M.x(0.6 + t * 0.3)) }));
    },
    // Follows the pointer with its head: s.x and s.y run from -1 to 1
    robot(add, [pale, mid, deep, pop, extra]) {
        const hover = (t) => M.t(0, 0.3 + bob(t, 1.2, 1.9), 0);
        add([[G.box(1.75, 1.4, 1.2, 0.3), pale, 0.7, M.t(0, 1.6, 0)], [G.box(1.2, 0.72, 0.14, 0.07), NIGHT, 0.7, M.t(0, 1.66, 0.58)], [G.disc(0.36, 0.3, 0.06), NIGHT, 0.4, M.t(0, 2.22, 0)], [G.lathe([[0, 0.55], [0.46, 0.55], [0.62, 0.7], [0.5, 0.95], [0, 0.95]], 36), deep, 0.6]], { m: hover });
        [0, 1, 2, 3, 4].forEach((k) => add([[G.box(0.13, 1, 0.08, 0.03), k === 2 ? pop : mid, 0.3, M.t(0, 0.5, 0)]], { m: (t) => M.all(hover(t), M.t(-0.4 + k * 0.2, 1.38, 0.68), M.s(1, 0.12 + 0.42 * Math.abs(Math.sin(t * 2.6 + k * 1.1)), 1)) }));
        const head = (t, s) => M.all(hover(t), M.t(0, 3.28, 0.05), M.y(s.x * 0.62 + Math.sin(t * 0.8) * 0.06), M.x(s.y * 0.3), M.z(Math.sin(t * 1.1) * 0.03));
        const sideways = (x) => M.mul(M.t(x, 0, 0), M.z(-Math.PI / 2));
        add([[G.box(2.65, 1.75, 1.75, 0.42), pale, 0.8], [G.box(2.16, 1.22, 0.24, 0.12), NIGHT, 0.9, M.t(0, -0.02, 0.8)], [G.disc(0.46, 0.26, 0.07), pop, 0.6, sideways(1.28)], [G.disc(0.46, 0.26, 0.07), pop, 0.6, sideways(-1.54)], [G.disc(0.22, 0.14, 0.05), pale, 0.6, sideways(1.52)], [G.disc(0.22, 0.14, 0.05), pale, 0.6, sideways(-1.66)], [G.disc(0.26, 0.14, 0.05), deep, 0.5, M.t(0, 0.84, 0)], [G.disc(0.07, 0.55, 0.02, 16), NIGHT, 0.4, M.t(0, 0.9, 0)]], { m: head });
        add([[G.ball(0.23), mid, 0.9]], { m: (t, s) => M.all(head(t, s), M.t(0, 1.58, 0), M.s(1 + 0.12 * Math.sin(t * 5))), tint: (t) => [...linear(pop), Math.sin(t * 2.5) > 0.6 ? 1 : 0] });
        for (const e of [-1, 1]) add([[G.box(0.34, 0.54, 0.1, 0.05), mid, 0.2]], { m: (t, s) => M.all(head(t, s), M.t(e * 0.5 + s.x * 0.14, 0.12 - s.y * 0.08, 0.93), M.s(1, t % 3.7 < 0.14 ? 0.12 : 1, 1)) });
        add([[G.at(G.ring(0.23, 0.05, 24, Math.PI), M.x(Math.PI / 2)), mid, 0.2]], { m: (t, s) => M.all(head(t, s), M.t(s.x * 0.14, -0.25 - s.y * 0.06, 0.93)) });
        const limb = (l) => [[G.ball(0.29), deep, 0.6], [G.pill(0.17, l), pale, 0.6]];
        const claw = [[G.ball(0.27), pop, 0.6], [G.pill(0.1, 0.24, 14), pop, 0.6, M.all(M.t(-0.13, 0.16, 0), M.z(0.3))], [G.pill(0.1, 0.24, 14), pop, 0.6, M.all(M.t(0.15, 0.14, 0), M.z(-0.35))]];
        const upper = (t) => M.all(hover(t), M.t(1.08, 1.98, 0), M.z(-1.15 + Math.sin(t * 1.9) * 0.08)), fore = (t) => M.all(upper(t), M.t(0, 0.72, 0), M.z(1.0 + Math.sin(t * 5.2) * 0.3));
        add(limb(0.72), { m: upper }); add(limb(0.62), { m: fore }); add(claw, { m: (t) => M.mul(fore(t), M.t(0, 0.78, 0)) });
        const rest = (t) => M.all(hover(t), M.t(-1.08, 1.98, 0), M.z(2.45 + Math.sin(t * 1.9) * 0.08)), low = (t) => M.all(rest(t), M.t(0, 0.68, 0), M.z(-1.5), M.x(-0.35));
        add(limb(0.68), { m: rest }); add(limb(0.5), { m: low }); add(claw, { m: (t) => M.mul(low(t), M.t(0, 0.66, 0)) });
        [0, 1, 2].forEach((k) => { const q = (t) => (t * 0.7 + k / 3) % 1; add([[G.ring(0.6, 0.075, 48), mid, 0.3]], { m: (t) => M.mul(M.t(0, 0.78 - q(t) * 0.7, 0), M.s(0.6 + q(t) * 1.3, 1, 0.6 + q(t) * 1.3)), fat: (t) => -0.075 * q(t) ** 3 }); });
        add([[G.tube([[0.42, 0.62, 0], [-0.3, 0, 0], [0.42, -0.62, 0]], 0.15, 12), extra, 0.6]], { m: (t) => M.all(M.t(-2.55, 3.75 + bob(t), -0.2), M.y(0.3 + Math.sin(t * 0.9) * 0.4)) });
        add([[G.tube([[-0.42, 0.62, 0], [0.3, 0, 0], [-0.42, -0.62, 0]], 0.15, 12), extra, 0.6]], { m: (t) => M.all(M.t(2.7, 3.95 + bob(t + 1.5), -0.2), M.y(-0.3 + Math.sin(t * 0.9) * 0.4)) });
        add([[G.slab([[0.12, 0.62], [-0.36, -0.1], [-0.06, -0.1], [-0.16, -0.66], [0.36, 0.12], [0.06, 0.12]], 0.2), mid, 0.6]], { m: (t) => M.all(M.t(-2.35, 1.35 + bob(t + 2.5), 0.9), M.y(t * 0.9)) });
        add([[G.box(0.62, 0.62, 0.62, 0.09), "#57d9ff", 0.6]], { m: (t) => M.all(M.t(2.35, 0.95 + bob(t + 3.2), 1.0), M.y(t * 0.6), M.x(0.6)) });
    },
    // An ID card on a strap; the front is a picture drawn in stage.js
    badge(add, [pale, mid, deep, pop]) {
        const hang = (t, s) => M.all(M.t(0, 5.5, 0), M.z(Math.sin(t * 1.25) * 0.055 + s.x * 0.07), M.y(Math.sin(t * 0.8) * 0.26 + s.x * 0.55), M.x(s.y * 0.1));
        add([[G.box(0.52, 3.4, 0.06, 0.02), mid, 0.2, M.t(0, 0.9, 0)], [G.box(0.72, 0.3, 0.2, 0.06), NIGHT, 0.8, M.t(0, -0.75, 0)], [G.at(G.ring(0.17, 0.055, 30), M.x(Math.PI / 2)), "#d9d6ea", 0.95, M.t(0, -1.02, 0)]], { m: hang });
        add([[G.box(3.3, 4.4, 0.2, 0.1), pale, 0.5, M.t(0, -3.3, 0)], [G.box(0.8, 0.2, 0.24, 0.05), NIGHT, 0.3, M.t(0, -1.3, 0)]], { m: hang });
        add([], { card: [3.02, 3.6], m: (t, s) => M.mul(hang(t, s), M.t(0, -5.3, 0.115)) });
        add([[G.slab(star(0.5, 0.21), 0.18), pop, 0.6]], { m: (t) => M.all(M.t(-2.45, 3.9 + bob(t), 0.2), M.y(t * 0.9)) });
        add([[G.ring(0.4, 0.16, 48), "#ffc928", 0.7]], { m: (t) => M.all(M.t(2.5, 1.0 + bob(t + 1), 0.4), M.x(1.1 + t * 0.4), M.z(t * 0.3)) });
        add([[G.pill(0.2, 0.6), "#57d9ff", 0.6]], { m: (t) => M.all(M.t(-2.45, 0.7 + bob(t + 2), 0.5), M.z(0.7), M.y(t)) });
        add([[G.box(0.62, 0.62, 0.62, 0.09), pop, 0.6]], { m: (t) => M.all(M.t(2.45, 4.3 + bob(t + 3), -0.2), M.y(t * 0.6), M.x(0.6)) });
    },
    // s.lift is how far it has flown, s.burn how hard the engine works
    rocket(add, [pale, mid, deep, pop]) {
        const fly = (t, s) => M.all(M.t(Math.sin(t * 61) * 0.035 * s.burn, 0.3 + s.lift + bob(t, 0.7) * (1 - s.burn), 0), M.z(-0.1 * (1 - s.burn)), M.y(t * 0.35));
        add([[G.lathe([[0, 0.72], [0.5, 0.72], [0.72, 0.95], [0.9, 1.45], [0.95, 2.0], [0.88, 2.6], [0.72, 3.15], [0, 3.15]], 52), pale, 0.8], [G.lathe([[0, 3.13], [0.745, 3.13], [0.55, 3.62], [0.28, 4.08], [0, 4.35]], 52), pop, 0.8], [G.ring(0.93, 0.07, 60), deep, 0.5, M.t(0, 1.62, 0)], [G.lathe([[0, 0.4], [0.56, 0.4], [0.42, 0.74], [0, 0.74]], 36), NIGHT, 0.6]], { m: fly });
        for (const a of [0, Math.PI]) add([[G.at(G.ring(0.36, 0.1, 44), M.x(Math.PI / 2)), deep, 0.7, M.t(0, 2.42, 0.88)], [G.ball(0.34), mid, 0.95, M.all(M.t(0, 2.42, 0.84), M.s(1, 1, 0.3))]], { m: (t, s) => M.mul(fly(t, s), M.y(a)) });
        [0, 1, 2, 3].forEach((k) => add([[G.slab([[0.36, -0.8], [0.36, -0.1], [-0.36, 0.7], [-0.36, -0.35]], 0.16), pop, 0.6, M.t(1.06, 1.12, 0)]], { m: (t, s) => M.mul(fly(t, s), M.y(k * Math.PI / 2 + 0.78)) }));
        const flame = (r, l) => G.lathe([[0, -l], [r * 0.5, -l * 0.55], [r, -0.12], [r * 0.8, 0], [0, 0]], 28);
        add([[flame(0.4, 1), "#ffc928", 0.1]], { m: (t, s) => M.all(fly(t, s), M.t(0, 0.42, 0), M.s(1, (0.32 + 0.05 * Math.sin(t * 23)) * (1 + s.burn * 4), 1)) });
        [0, 1, 2, 3, 4, 5, 6].forEach((k) => add([[G.ball(0.55), pale, 0.1]], { m: (t, s) => M.mul(M.t(Math.cos(k * 0.9) * (0.7 + s.smoke * 1.5), 0.25, Math.sin(k * 0.9) * (0.7 + s.smoke * 1.4)), M.s(0.001 + Math.sin(s.smoke * Math.PI) * (0.8 + (k % 3) * 0.25))) }));
        const letter = [[G.box(1.25, 0.84, 0.1, 0.04), pale, 0.3], [G.tube([[-0.56, 0.34, 0.06], [0, -0.06, 0.06], [0.56, 0.34, 0.06]], 0.035, 8), NIGHT, 0.2], [G.at(G.disc(0.14, 0.06, 0.02, 20), M.x(Math.PI / 2)), pop, 0.6, M.t(0, -0.06, 0.05)]];
        add(letter, { m: (t) => M.all(M.t(-2.15, 2.9 + bob(t), 0.3), M.y(0.35 + Math.sin(t * 0.7) * 0.2), M.z(-0.15)) });
        add(letter, { m: (t) => M.all(M.t(2.2, 1.55 + bob(t + 2), 0.7), M.y(-0.4 + Math.sin(t * 0.7) * 0.2), M.z(0.18), M.s(0.8)) });
        add([[G.slab(star(0.42, 0.18), 0.16), "#c9ff3b", 0.6]], { m: (t) => M.all(M.t(2.05, 3.85 + bob(t + 1), -0.3), M.y(t)) });
        add([[G.slab(star(0.3, 0.13), 0.14), "#ffc928", 0.6]], { m: (t) => M.all(M.t(-1.75, 1.0 + bob(t + 3), 1.4), M.y(t * 1.2)) });
    }
};
