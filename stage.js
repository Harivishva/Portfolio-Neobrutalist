// Draws a small 3D scene inside every .stage box, in the style of the page: flat colour, ink outlines, halftone shade.
// One hidden WebGL 2 canvas does the work and each visible box gets a copy of the picture.
(() => {
    const stages = [...document.querySelectorAll(".stage[data-scene]")];
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const flat = () => document.documentElement.classList.add("flat");
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: "high-performance" });
    if (!gl) return flat();

    const SOLID_V = `#version 300 es
    layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in float id;
    uniform mat4 uM, uVP, uL; uniform float uFat;
    out vec3 vN, vW, vP; out vec4 vC, vS; flat out float vId;
    void main() {
        vec4 w = uM * vec4(p + n * uFat, 1.);
        vec3 a = uM[0].xyz, b = uM[1].xyz, d = uM[2].xyz;
        vN = a * n.x / max(dot(a, a), 1e-6) + b * n.y / max(dot(b, b), 1e-6) + d * n.z / max(dot(d, d), 1e-6);
        vW = w.xyz; vP = p; vC = c; vId = id; vS = uL * w; gl_Position = uVP * w;
    }`;
    const SOLID_F = `#version 300 es
    precision highp float; precision highp sampler2DShadow;
    in vec3 vN, vW, vP; in vec4 vC, vS; flat in float vId;
    uniform sampler2DShadow uShadow; uniform sampler2D uCard;
    uniform vec3 uEye, uSun; uniform vec4 uTint; uniform float uCardOn, uDot;
    layout(location=0) out vec4 o; layout(location=1) out vec4 data;
    void main() {
        vec3 n = normalize(vN), v = normalize(uEye - vW);
        if (dot(n, v) < 0.) n = -n;
        vec3 base = pow(mix(vC.rgb, uTint.rgb, uTint.a), vec3(1. / 2.2));
        if (uCardOn > .5) base = texture(uCard, vec2(vP.x + .5, 1. - vP.y)).rgb;
        vec3 s = vS.xyz * .5 + .5; s.z -= .0022;
        float open = 0.;
        for (int x = -1; x < 2; x++) for (int y = -1; y < 2; y++) open += texture(uShadow, vec3(s.xy + vec2(x, y) * .0009, s.z));
        open = smoothstep(.35, .65, open / 9.);
        float light = dot(n, uSun);
        vec3 dark = base * vec3(.60, .54, .80);
        // Halftone: dots grow as the surface turns away from the light
        vec2 g = mat2(.7071, .7071, -.7071, .7071) * gl_FragCoord.xy / uDot; g = fract(g) - .5;
        float size = clamp((.42 - light) * 1.5, 0., .8), ink = 1. - smoothstep(size - .09, size + .09, length(g) + .001);
        if (uCardOn > .5) ink = 0.;
        ink = max(size > .02 ? ink : 0., 1. - open);
        vec3 col = mix(base, dark, ink);
        float shine = vC.a * step(.55, vC.a) * open * step(.984 - vC.a * .012, dot(n, normalize(v + uSun)));
        o = vec4(uCardOn > .5 ? col : mix(col, vec3(1.), shine), 1.);
        data = vec4(n * .5 + .5, vId);
    }`;
    const DEPTH_F = `#version 300 es
    precision highp float; void main() {}`;
    // Ink wherever the piece, the facing or the distance changes
    const INK_V = `#version 300 es
    void main() { gl_Position = vec4(vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2. - 1., 0., 1.); }`;
    const INK_F = `#version 300 es
    precision highp float; uniform sampler2D uCol, uData; uniform highp sampler2D uDepth; uniform float uPen; uniform vec2 uRange; uniform ivec2 uSize; out vec4 o;
    float far(ivec2 p) { float z = texelFetch(uDepth, p, 0).r * 2. - 1.; return 2. * uRange.x * uRange.y / (uRange.y + uRange.x - z * (uRange.y - uRange.x)); }
    void main() {
        ivec2 p = ivec2(gl_FragCoord.xy); vec4 c = texelFetch(uCol, p, 0), d = texelFetch(uData, p, 0); float z = far(p), ink = 0.;
        for (int i = 0; i < 16; i++) {
            float a = float(i) * .3927; ivec2 k = ivec2(round(vec2(cos(a), sin(a)) * uPen)), q = clamp(p + k, ivec2(0), uSize - 1), r = clamp(p - k, ivec2(0), uSize - 1);
            vec4 e = texelFetch(uData, q, 0);
            if (abs(e.a - d.a) > .002 || d.a > 0. && (dot(e.xyz * 2. - 1., d.xyz * 2. - 1.) < .8 || far(q) + far(r) - 2. * z > .16)) ink += 1.;
        }
        ink = smoothstep(1.5, 5.5, ink); // fewer hits further from the edge, which softens the outside of the line
        o = mix(c, vec4(.055, .043, .122, 1.), ink);
    }`;
    const program = (vs, fs) => {
        const p = gl.createProgram();
        for (const [k, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
            const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
        }
        gl.linkProgram(p);
        const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
        return { p, u };
    };
    let solid, depth, pen;
    try { solid = program(SOLID_V, SOLID_F); depth = program(SOLID_V, DEPTH_F); pen = program(INK_V, INK_F); }
    catch (error) { console.error(error); return flat(); }

    /* ---------- meshes: every piece gets its own number so its outline can be found ---------- */
    let piece = 0;
    const upload = (pieces) => {
        const p = [], n = [], c = [], id = [], idx = [];
        for (const [g, colour, gloss, m] of pieces) {
            const h = m ? G.at(g, m) : g, o = p.length / 3, k = linear(colour), mark = ((piece++ * 37) % 250 + 4) / 255;
            for (const v of h.p) p.push(v); for (const v of h.n) n.push(v); for (const v of h.i) idx.push(v + o);
            for (let q = 0; q < h.p.length / 3; q++) { c.push(...k, gloss); id.push(mark); }
        }
        const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
        [[p, 3], [n, 3], [c, 4], [id, 1]].forEach(([d, s], k) => { gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(d), gl.STATIC_DRAW); gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, s, gl.FLOAT, false, 0, 0); });
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
        gl.bindVertexArray(null);
        return { vao, count: idx.length };
    };
    const quad = upload([[{ p: [-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], n: [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], i: [0, 1, 2, 2, 1, 3] }, "#ffffff", 0]]);

    /* ---------- the front of the ID card ---------- */
    const card = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, card); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    const drawCard = (photo) => {
        const c = document.createElement("canvas"), W = c.width = 906, H = c.height = 1080, x = c.getContext("2d"), ink = "#0e0b1f";
        x.fillStyle = "#6b3bff"; x.fillRect(0, 0, W, H);
        x.fillStyle = "#8a63ff"; for (let k = 0; k < 24; k += 2) { x.beginPath(); x.moveTo(W / 2, 520); x.arc(W / 2, 520, 1100, k * TAU / 24, (k + 1) * TAU / 24); x.fill(); }
        const w = 850, h = w * photo.height / photo.width; x.drawImage(photo, (W - w) / 2 + 10, 790 - h, w, h);
        x.fillStyle = "#c9ff3b"; x.fillRect(0, 790, W, 290); x.fillStyle = ink; x.fillRect(0, 784, W, 12);
        x.textBaseline = "alphabetic"; const line = (text, y, size, weight) => { x.font = `${weight} ${size}px Tektur, sans-serif`; x.fillText(text, 54, y); };
        let size = 150; do { size -= 4; x.font = `900 ${size}px Tektur, sans-serif`; } while (x.measureText("Hari Vishva").width > W - 108);
        line("Hari Vishva", 915, size, 900); line("Software Engineering", 985, 48, 600); line("VIT Vellore", 1042, 48, 600);
        gl.bindTexture(gl.TEXTURE_2D, card); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        wake();
    };
    const photo = new Image();
    photo.onload = () => document.fonts.load("900 40px Tektur").catch(() => 0).then(() => drawCard(photo));
    photo.src = "Assets/cutout.webp";

    /* ---------- scenes ---------- */
    const scenes = stages.map((box) => {
        const parts = [], tone = TONES[box.dataset.tone], name = box.dataset.scene;
        const s = { box, name, parts, peek: "peek" in box.dataset, view: box.querySelector("canvas"), ctx: null, on: false, age: 0, turn: 0, spin: 0, x: 0, y: 0, tx: 0, ty: 0, lift: 0, burn: 0, smoke: 0, sentAt: -1, w: 0, h: 0, built: false };
        s.ctx = s.view.getContext("2d");
        s.build = () => {
            s.built = true;
            MODELS[name]((pieces, o = {}) => parts.push({ mesh: pieces.length ? upload(pieces) : null, order: parts.length, ...o }), tone);
            if (name !== "badge" && !s.peek) s.pad = upload([[G.disc(2.95, 0.3, 0.012, 72), "#ffffff", 0.2, M.t(0, -0.3, 0)], [G.disc(3.15, 0.34, 0.012, 72), box.dataset.pad || tone[1], 0.2, M.t(0, -0.62, 0)]]);
        };
        return s;
    });

    /* ---------- surfaces ---------- */
    const SHADOW = 1536;
    const tex = (f, w, h, filter) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, w, h); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, filter], [gl.TEXTURE_MAG_FILTER, filter], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
    const attach = (point, t) => gl.framebufferTexture2D(gl.FRAMEBUFFER, point, gl.TEXTURE_2D, t, 0);
    const shadowTex = tex(gl.DEPTH_COMPONENT24, SHADOW, SHADOW, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    const shadowF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shadowF); attach(gl.DEPTH_ATTACHMENT, shadowTex); gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
    let R = null;
    const surface = (w, h) => {
        if (R && R.w >= w && R.h >= h) return;
        if (R) { [R.c, R.n, R.d].forEach((t) => gl.deleteTexture(t)); gl.deleteFramebuffer(R.f); w = Math.max(w, R.w); h = Math.max(h, R.h); }
        R = { w, h, c: tex(gl.RGBA8, w, h, gl.NEAREST), n: tex(gl.RGBA8, w, h, gl.NEAREST), d: tex(gl.DEPTH_COMPONENT24, w, h, gl.NEAREST), f: gl.createFramebuffer() };
        gl.bindFramebuffer(gl.FRAMEBUFFER, R.f); attach(gl.COLOR_ATTACHMENT0, R.c); attach(gl.COLOR_ATTACHMENT1, R.n); attach(gl.DEPTH_ATTACHMENT, R.d); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
        canvas.width = w; canvas.height = h;
    };

    /* ---------- drawing ---------- */
    const dpr = Math.min(devicePixelRatio || 1, 2);
    let fine = dpr >= 2 ? 1.25 : 1.7; // drawn larger than shown, then scaled down for smooth lines
    const SUN = V.norm([-0.55, 0.95, 0.75]), NEAR = 8, FARTHEST = 40;
    const back = (t) => { t = clamp(t); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
    let clock = 0, last = 0, queued = false, frames = 0, slow = 0;
    const launch = (s) => {
        // Ignition, lift-off, a pause out of sight, and a soft landing
        const e = s.sentAt < 0 ? 99 : clock - s.sentAt;
        s.burn = e < 5.6 ? clamp(e * 2.5) * clamp((5.6 - e) * 1.5) : 0;
        s.lift = e < 0.8 ? 0 : e < 3 ? (e - 0.8) ** 2.4 * 2.2 : e < 5.6 ? 12 * (1 - ease((e - 3) / 2.5)) : 0;
        s.smoke = e < 2.4 ? clamp(e / 2.4) : 0;
    };
    const paint = (s, dt) => {
        if (!s.built) s.build();
        const near = (r) => (calm.matches ? 1 : 1 - Math.exp(-dt * r));
        s.age = calm.matches ? 9 : s.age + dt;
        s.x += (s.tx - s.x) * near(5); s.y += (s.ty - s.y) * near(5);
        if (!s.held) s.turn *= 1 - near(1.6);
        s.spin += (s.turn - s.spin) * near(12);
        launch(s);
        const w = Math.round(s.w * dpr * fine), h = Math.round(s.h * dpr * fine); if (w < 8 || h < 8) return;
        surface(w, h);

        const aspect = w / h, tan = Math.tan(0.21), high = s.peek ? 4.1 : Math.max({ robot: 7.7, badge: 6.3, trophy: 7.4 }[s.name] || 7, 7.2 / aspect), dist = high / 2 / tan;
        const pitch = s.name === "badge" ? 0.02 : 0.3 + s.y * 0.04, yaw = s.x * -0.1, aim = s.peek ? 3.75 : { badge: 2.5, robot: 2.3, trophy: 2.1 }[s.name] || 1.4;
        const view = M.all(M.t(0, 0, -dist), M.x(pitch), M.y(yaw), M.t(0, -aim, 0)), n = Math.max(1, dist - NEAR), f = dist + FARTHEST - 20;
        const VP = M.mul([1 / tan / aspect, 0, 0, 0, 0, 1 / tan, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, -2 * f * n / (f - n), 0], view);
        const eye = [-Math.sin(yaw) * Math.cos(pitch) * dist, aim + Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist];
        const zs = SUN, xs = V.norm(V.cross([0, 1, 0], zs)), ys = V.cross(zs, xs), c = [0, 2.2, 0], r = 5.2;
        const L = M.mul([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -1 / 9, 0, 0, 0, 0, 1], [xs[0], ys[0], zs[0], 0, xs[1], ys[1], zs[1], 0, xs[2], ys[2], zs[2], 0, -V.dot(xs, c), -V.dot(ys, c), -V.dot(zs, c), 1]);

        const items = [], home = M.y((s.name === "badge" || s.name === "robot" ? 0 : -0.3) + s.spin + Math.sin(clock * 0.35) * 0.05);
        if (s.pad) items.push({ mesh: s.pad, m: M.s(back(s.age / 0.5)) });
        for (const part of s.parts) {
            const k = back((s.age - 0.15 - part.order / s.parts.length * 0.55) / 0.5); if (k < 0.01) continue;
            const b = part.m ? part.m(clock, s) : M.s(1);
            const m = part.still ? M.mul(home, b) : M.all(home, M.t(b[12], b[13] * Math.min(1, k), b[14]), M.s(k), M.t(-b[12], -b[13], -b[14]), b);
            if (part.card) items.push({ mesh: quad, m: M.mul(m, M.s(part.card[0], part.card[1], 1)), card: 1 });
            else items.push({ mesh: part.mesh, m, tint: part.tint && part.tint(clock), fat: part.fat ? part.fat(clock) : 0 });
        }
        const draw = (P, vp) => {
            gl.useProgram(P.p); gl.uniformMatrix4fv(P.u.uVP, false, vp);
            for (const it of items) {
                gl.uniformMatrix4fv(P.u.uM, false, it.m); gl.uniform1f(P.u.uFat, it.fat || 0);
                if (P.u.uTint) { gl.uniform4fv(P.u.uTint, it.tint || [0, 0, 0, 0]); gl.uniform1f(P.u.uCardOn, it.card || 0); }
                gl.bindVertexArray(it.mesh.vao); gl.drawElements(gl.TRIANGLES, it.mesh.count, gl.UNSIGNED_INT, 0);
            }
        };
        const use = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
        for (let k = 0; k < 3; k++) use(k, null);
        gl.enable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, shadowF); gl.viewport(0, 0, SHADOW, SHADOW); gl.clear(gl.DEPTH_BUFFER_BIT); draw(depth, L);
        gl.bindFramebuffer(gl.FRAMEBUFFER, R.f); gl.viewport(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        use(0, card); use(1, shadowTex); gl.useProgram(solid.p);
        gl.uniform1i(solid.u.uCard, 0); gl.uniform1i(solid.u.uShadow, 1); gl.uniformMatrix4fv(solid.u.uL, false, L); gl.uniform3fv(solid.u.uEye, eye); gl.uniform3fv(solid.u.uSun, SUN); gl.uniform1f(solid.u.uDot, 5.5 * dpr * fine);
        draw(solid, VP);
        gl.bindVertexArray(null); gl.disable(gl.DEPTH_TEST);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT); gl.useProgram(pen.p);
        use(0, R.c); use(1, R.n); use(2, R.d);
        gl.uniform1i(pen.u.uCol, 0); gl.uniform1i(pen.u.uData, 1); gl.uniform1i(pen.u.uDepth, 2); gl.uniform1f(pen.u.uPen, Math.max(1, 1.5 * dpr * fine)); gl.uniform2f(pen.u.uRange, n, f); gl.uniform2i(pen.u.uSize, w, h);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        const vw = Math.round(s.w * dpr), vh = Math.round(s.h * dpr);
        if (s.view.width !== vw || s.view.height !== vh) { s.view.width = vw; s.view.height = vh; }
        s.ctx.clearRect(0, 0, vw, vh); s.ctx.imageSmoothingQuality = "medium"; s.ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, vw, vh);
    };
    const tick = (now) => {
        queued = false;
        const real = Math.max(0, now - last) / 1000, dt = Math.min(0.05, real || 0.016); last = now;
        if (!calm.matches) clock += dt;
        const live = scenes.filter((s) => s.on); if (!live.length) return;
        if (!document.documentElement.classList.contains("intro")) live.forEach((s) => paint(s, dt));
        // Draw less finely on slower graphics chips until it runs smoothly
        if (real < 0.2) { frames++; slow += real; }
        if (frames === 50) { if (slow / frames > 0.024 && fine > 1) fine = Math.max(1, fine * 0.85); frames = slow = 0; }
        if (!calm.matches) wake();
    };
    const wake = () => { if (!queued) { queued = true; requestAnimationFrame(tick); } };

    const seen = new IntersectionObserver((list) => {
        for (const e of list) { const s = scenes.find((q) => q.box === e.target); s.on = e.intersectionRatio > 0.01; if (!s.on && s.box.closest(".slide")) s.age = 0; }
        wake();
    }, { threshold: [0, 0.02, 0.05] });
    const sized = new ResizeObserver((list) => { for (const e of list) { const s = scenes.find((q) => q.box === e.target); s.w = s.box.clientWidth; s.h = s.box.clientHeight; } wake(); });
    scenes.forEach((s) => {
        seen.observe(s.box); sized.observe(s.box);
        s.box.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch" || e.button) return; s.held = e.clientX; s.box.setPointerCapture(e.pointerId); });
        s.box.addEventListener("pointermove", (e) => { if (s.held) { s.turn += (e.clientX - s.held) * 0.011; s.held = e.clientX || 1; } });
        for (const end of ["pointerup", "pointercancel"]) s.box.addEventListener(end, () => { s.held = 0; });
    });
    addEventListener("pointermove", (e) => {
        if (calm.matches || e.pointerType === "touch") return;
        for (const s of scenes) if (s.on) { const b = s.box.getBoundingClientRect(); s.tx = clamp((e.clientX - b.left - b.width / 2) / innerWidth * 1.8, -1, 1); s.ty = clamp((e.clientY - b.top - b.height * 0.4) / innerHeight * 1.8, -1, 1); }
    });
    document.addEventListener("message-sent", () => { const s = scenes.find((q) => q.name === "rocket"); if (s && !calm.matches) s.sentAt = clock; });
    canvas.addEventListener("webglcontextlost", flat);
    calm.addEventListener("change", wake);
})();
