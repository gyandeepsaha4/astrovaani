/* ==========================================================================
   AstroVaani – Interactive 3D Celestial Sphere (Canvas)
   Renders a luminous wireframe sphere, constellations, tilted stardust ring,
   and inner atmospheric glow inspired by fine celestial globes.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('celestialCanvas');
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionPreference.matches;

    let width = 0;
    let height = 0;
    let radius = 0;
    let dpr = 1;
    let animId = null;
    let isInView = false;
    let isPageVisible = !document.hidden;

    // Rotation state (slow continuous spin + subtle pointer tilt)
    let rotY = 0.35;
    let rotX = -0.22;
    let targetTiltX = 0;
    let targetTiltY = 0;
    let tiltX = 0;
    let tiltY = 0;

    // Generate spherical constellation stars & links deterministically
    function pseudoRandom(seed) {
        const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
        return x - Math.floor(x);
    }

    const stars = [];
    const STAR_COUNT = 128;
    for (let i = 0; i < STAR_COUNT; i++) {
        // Fibonacci-like distribution with gentle jitter
        const u = pseudoRandom(i + 1) * 2 - 1;
        const theta = pseudoRandom(i * 2.3 + 17) * Math.PI * 2;
        const r = Math.sqrt(1 - u * u);
        stars.push({
            x: r * Math.cos(theta),
            y: u,
            z: r * Math.sin(theta),
            size: pseudoRandom(i * 3.7 + 9) < 0.2 ? 2.6 : 1.1 + pseudoRandom(i * 5.1) * 1.1,
            gold: pseudoRandom(i * 7.3 + 5) < 0.34,
            phase: pseudoRandom(i * 11.7) * Math.PI * 2,
            speed: 0.015 + pseudoRandom(i * 13.1) * 0.025
        });
    }

    // Build delicate constellation edges between nearby stars on the sphere
    const links = [];
    for (let i = 0; i < stars.length; i++) {
        let connections = 0;
        for (let j = i + 1; j < stars.length; j++) {
            const dx = stars[i].x - stars[j].x;
            const dy = stars[i].y - stars[j].y;
            const dz = stars[i].z - stars[j].z;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist < 0.34 && connections < 3) {
                links.push({ a: i, b: j, gold: stars[i].gold || stars[j].gold });
                connections++;
            }
        }
    }

    // Inner deep stardust particles floating inside the globe
    const innerDust = [];
    for (let i = 0; i < 85; i++) {
        const u = pseudoRandom(i + 500) * 2 - 1;
        const theta = pseudoRandom(i + 700) * Math.PI * 2;
        const dist = 0.2 + pseudoRandom(i + 900) * 0.72;
        const rad = Math.sqrt(1 - u * u) * dist;
        innerDust.push({
            x: rad * Math.cos(theta),
            y: u * dist,
            z: rad * Math.sin(theta),
            size: 0.6 + pseudoRandom(i + 1100) * 1.2,
            gold: pseudoRandom(i + 1300) < 0.4,
            alpha: 0.25 + pseudoRandom(i + 1500) * 0.55
        });
    }

    // Tilted equatorial stardust ring particles
    const ringParticles = [];
    const RING_COUNT = 260;
    for (let i = 0; i < RING_COUNT; i++) {
        const angle = (i / RING_COUNT) * Math.PI * 2 + pseudoRandom(i + 2100) * 0.08;
        const spread = (pseudoRandom(i + 2400) - 0.5) * 0.14;
        const yOff = (pseudoRandom(i + 2700) - 0.5) * 0.04;
        ringParticles.push({
            angle,
            dist: 1.07 + spread,
            y: yOff,
            size: pseudoRandom(i + 3000) < 0.14 ? 2.1 : 0.75 + pseudoRandom(i + 3300) * 0.9,
            gold: pseudoRandom(i + 3600) < 0.48,
            alpha: 0.25 + pseudoRandom(i + 3900) * 0.7
        });
    }

    // Subtle polar / orbital meridian halo sparkles
    const outerArcStars = [];
    for (let i = 0; i < 42; i++) {
        const angle = pseudoRandom(i + 4200) * Math.PI * 2;
        outerArcStars.push({
            angle,
            dist: 1.23 + (pseudoRandom(i + 4500) - 0.5) * 0.06,
            size: 0.7 + pseudoRandom(i + 4800) * 1.1,
            gold: pseudoRandom(i + 5100) < 0.55
        });
    }

    function project(x, y, z, rx, ry) {
        // Rotate around Y
        const cosY = Math.cos(ry);
        const sinY = Math.sin(ry);
        const x1 = x * cosY - z * sinY;
        const z1 = x * sinY + z * cosY;

        // Rotate around X
        const cosX = Math.cos(rx);
        const sinX = Math.sin(rx);
        const y2 = y * cosX - z1 * sinX;
        const z2 = y * sinX + z1 * cosX;

        const perspective = 3.6 / (3.6 - z2);
        return {
            x: width / 2 + x1 * radius * perspective,
            y: height / 2 + y2 * radius * perspective,
            z: z2,
            scale: perspective
        };
    }

    function resize() {
        const rect = canvas.parentElement.getBoundingClientRect();
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        width = Math.max(260, rect.width);
        height = Math.max(260, rect.height);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        radius = Math.min(width, height) * 0.345;
    }

    function drawSphereMesh(rx, ry) {
        const latCount = 7;
        const lonCount = 12;
        const segments = 64;

        // Latitude rings
        for (let i = 1; i < latCount; i++) {
            const phi = (i / latCount) * Math.PI - Math.PI / 2;
            const cy = Math.sin(phi);
            const cr = Math.cos(phi);

            ctx.beginPath();
            for (let s = 0; s <= segments; s++) {
                const theta = (s / segments) * Math.PI * 2;
                const p = project(cr * Math.cos(theta), cy, cr * Math.sin(theta), rx, ry);
                if (s === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = 'rgba(182, 198, 232, 0.14)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }

        // Longitude meridians
        for (let i = 0; i < lonCount; i++) {
            const theta = (i / lonCount) * Math.PI;
            ctx.beginPath();
            for (let s = 0; s <= segments; s++) {
                const phi = (s / segments) * Math.PI * 2;
                const x = Math.cos(phi) * Math.cos(theta);
                const y = Math.sin(phi);
                const z = Math.cos(phi) * Math.sin(theta);
                const p = project(x, y, z, rx, ry);
                if (s === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
            }
            ctx.strokeStyle = 'rgba(182, 198, 232, 0.12)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
        }
    }

    function drawRing(rx, ry, backHalf) {
        const tilt = 0.34;
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);

        // Soft glowing continuous ring line
        ctx.beginPath();
        const segs = 120;
        let started = false;
        for (let i = 0; i <= segs; i++) {
            const a = (i / segs) * Math.PI * 2;
            const rawX = Math.cos(a) * 1.09;
            const rawZ = Math.sin(a) * 1.09;
            const x = rawX;
            const y = -rawX * sinT;
            const z = rawZ * cosT;
            const p = project(x, y, z, rx, ry);
            const isBack = p.z < 0;
            if (isBack === backHalf) {
                if (!started) {
                    ctx.moveTo(p.x, p.y);
                    started = true;
                } else {
                    ctx.lineTo(p.x, p.y);
                }
            } else {
                started = false;
            }
        }
        ctx.strokeStyle = backHalf
            ? 'rgba(198, 166, 91, 0.18)'
            : 'rgba(229, 199, 127, 0.45)';
        ctx.lineWidth = backHalf ? 0.9 : 1.3;
        ctx.stroke();

        // Sparkling ring dust particles
        for (const pt of ringParticles) {
            const a = pt.angle + rotY * 0.45;
            const rawX = Math.cos(a) * pt.dist;
            const rawZ = Math.sin(a) * pt.dist;
            const x = rawX;
            const y = -rawX * sinT + pt.y;
            const z = rawZ * cosT;
            const p = project(x, y, z, rx, ry);
            if ((p.z < 0) !== backHalf) continue;

            const depthAlpha = backHalf ? 0.35 : 0.95;
            ctx.beginPath();
            ctx.arc(p.x, p.y, pt.size * (backHalf ? 0.85 : 1.05), 0, Math.PI * 2);
            ctx.fillStyle = pt.gold
                ? `rgba(229, 199, 127, ${pt.alpha * depthAlpha})`
                : `rgba(245, 243, 235, ${pt.alpha * depthAlpha})`;
            ctx.fill();
        }
    }

    function drawFourPointStar(x, y, size, color, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(x, y - size);
        ctx.quadraticCurveTo(x + size * 0.14, y - size * 0.14, x + size, y);
        ctx.quadraticCurveTo(x + size * 0.14, y + size * 0.14, x, y + size);
        ctx.quadraticCurveTo(x - size * 0.14, y + size * 0.14, x - size, y);
        ctx.quadraticCurveTo(x - size * 0.14, y - size * 0.14, x, y - size);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    function render() {
        ctx.clearRect(0, 0, width, height);

        const cx = width / 2;
        const cy = height / 2;

        // Smooth pointer tilt easing
        tiltX += (targetTiltX - tiltX) * 0.04;
        tiltY += (targetTiltY - tiltY) * 0.04;
        const rx = rotX + tiltX;
        const ry = rotY + tiltY;

        // 1. Outer ambient celestial halo
        const halo = ctx.createRadialGradient(cx, cy, radius * 0.55, cx, cy, radius * 1.6);
        halo.addColorStop(0, 'rgba(38, 54, 92, 0.42)');
        halo.addColorStop(0.55, 'rgba(28, 42, 76, 0.16)');
        halo.addColorStop(1, 'rgba(7, 10, 24, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 1.6, 0, Math.PI * 2);
        ctx.fill();

        // 2. Back half of tilted stardust ring
        drawRing(rx, ry, true);

        // 3. Outer thin orbital arc (minimalist astrolabe detail)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(-0.42);
        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.24, -Math.PI * 0.62, Math.PI * 0.36);
        ctx.strokeStyle = 'rgba(229, 199, 127, 0.24)';
        ctx.lineWidth = 0.8;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, radius * 1.24, Math.PI * 0.56, Math.PI * 1.18);
        ctx.strokeStyle = 'rgba(182, 198, 232, 0.18)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();

        // 4. Inner cosmic sphere body
        const bodyGrad = ctx.createRadialGradient(
            cx - radius * 0.24,
            cy - radius * 0.26,
            radius * 0.08,
            cx,
            cy,
            radius
        );
        bodyGrad.addColorStop(0, 'rgba(48, 70, 120, 0.58)');
        bodyGrad.addColorStop(0.45, 'rgba(20, 30, 56, 0.82)');
        bodyGrad.addColorStop(0.85, 'rgba(9, 13, 30, 0.94)');
        bodyGrad.addColorStop(1, 'rgba(7, 10, 24, 0.97)');

        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = bodyGrad;
        ctx.fill();

        // Subtle luminous inner nebula swirl
        const coreGlow = ctx.createRadialGradient(
            cx + radius * 0.05,
            cy + radius * 0.06,
            2,
            cx + radius * 0.05,
            cy + radius * 0.06,
            radius * 0.58
        );
        coreGlow.addColorStop(0, 'rgba(229, 199, 127, 0.26)');
        coreGlow.addColorStop(0.28, 'rgba(122, 152, 214, 0.18)');
        coreGlow.addColorStop(1, 'rgba(7, 10, 24, 0)');
        ctx.fillStyle = coreGlow;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fill();

        // Clip wireframe, inner dust, and constellations smoothly to sphere
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.clip();

        // Wireframe meridian mesh
        drawSphereMesh(rx, ry);

        // Inner dust
        for (const d of innerDust) {
            const p = project(d.x, d.y, d.z, rx, ry);
            ctx.beginPath();
            ctx.arc(p.x, p.y, d.size, 0, Math.PI * 2);
            ctx.fillStyle = d.gold
                ? `rgba(229, 199, 127, ${d.alpha * 0.55})`
                : `rgba(245, 243, 235, ${d.alpha * 0.45})`;
            ctx.fill();
        }

        // Project constellation stars once
        const projected = stars.map((s) => project(s.x, s.y, s.z, rx, ry));

        // Constellation connecting lines
        for (const link of links) {
            const pa = projected[link.a];
            const pb = projected[link.b];
            const avgZ = (pa.z + pb.z) * 0.5;
            const alpha = avgZ > 0 ? 0.22 + avgZ * 0.42 : 0.08 + (avgZ + 1) * 0.07;

            ctx.beginPath();
            ctx.moveTo(pa.x, pa.y);
            ctx.lineTo(pb.x, pb.y);
            ctx.strokeStyle = link.gold
                ? `rgba(229, 199, 127, ${alpha})`
                : `rgba(224, 232, 248, ${alpha * 0.9})`;
            ctx.lineWidth = avgZ > 0 ? 0.85 : 0.45;
            ctx.stroke();
        }

        // Glowing star nodes
        for (let i = 0; i < stars.length; i++) {
            const s = stars[i];
            const p = projected[i];
            if (!prefersReducedMotion) s.phase += s.speed;
            const twinkle = 0.78 + Math.sin(s.phase) * 0.22;
            const frontFactor = p.z > 0 ? 0.55 + p.z * 0.45 : 0.16 + (p.z + 1) * 0.18;
            const alpha = frontFactor * twinkle;
            const r = s.size * (0.72 + (p.z + 1) * 0.22);

            // Soft glow for foreground bright stars
            if (p.z > 0.15 && s.size > 2.0) {
                const sg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
                sg.addColorStop(0, s.gold ? `rgba(229, 199, 127, ${alpha * 0.65})` : `rgba(245, 243, 235, ${alpha * 0.65})`);
                sg.addColorStop(1, 'rgba(245, 243, 235, 0)');
                ctx.fillStyle = sg;
                ctx.beginPath();
                ctx.arc(p.x, p.y, r * 4.2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.beginPath();
            ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
            ctx.fillStyle = s.gold
                ? `rgba(229, 199, 127, ${alpha})`
                : `rgba(245, 243, 235, ${alpha})`;
            ctx.fill();
        }

        // Luminous core center sparkle
        drawFourPointStar(cx + radius * 0.05, cy + radius * 0.05, radius * 0.095, '#F5F3EB', 0.85);
        drawFourPointStar(cx + radius * 0.05, cy + radius * 0.05, radius * 0.145, '#E5C77F', 0.42);

        ctx.restore();

        // 5. Crisp sphere outer rim highlight
        const rimGrad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
        rimGrad.addColorStop(0, 'rgba(229, 199, 127, 0.52)');
        rimGrad.addColorStop(0.45, 'rgba(182, 198, 232, 0.32)');
        rimGrad.addColorStop(1, 'rgba(198, 166, 91, 0.42)');
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.strokeStyle = rimGrad;
        ctx.lineWidth = 1.1;
        ctx.stroke();

        // 6. Front half of tilted stardust ring
        drawRing(rx, ry, false);

        // 7. Polar diamond markers (top & bottom axis accents like an antique celestial globe)
        const north = project(0, -1.03, 0, rx, ry);
        const south = project(0, 1.03, 0, rx, ry);
        drawFourPointStar(north.x, north.y, 7.5, '#E5C77F', 0.88);
        drawFourPointStar(south.x, south.y, 7.5, '#E5C77F', 0.82);

        // 8. Subtle drifting exterior micro-stars around halo
        for (const os of outerArcStars) {
            const a = os.angle + rotY * 0.12;
            const ox = cx + Math.cos(a) * radius * os.dist;
            const oy = cy + Math.sin(a) * radius * os.dist;
            ctx.beginPath();
            ctx.arc(ox, oy, os.size, 0, Math.PI * 2);
            ctx.fillStyle = os.gold ? 'rgba(229, 199, 127, 0.48)' : 'rgba(245, 243, 235, 0.4)';
            ctx.fill();
        }

        if (!prefersReducedMotion && isInView && isPageVisible) {
            rotY += 0.0022;
            animId = window.requestAnimationFrame(render);
        } else {
            animId = null;
        }
    }

    function stopAnimation() {
        if (animId !== null) {
            window.cancelAnimationFrame(animId);
            animId = null;
        }
    }

    function updateAnimation() {
        if (prefersReducedMotion || !isInView || !isPageVisible) {
            stopAnimation();
            if (isInView && isPageVisible) render();
        } else if (animId === null) {
            render();
        }
    }

    // Subtle interactive pointer parallax on desktop
    const heroSection = document.getElementById('home');
    if (heroSection && !prefersReducedMotion) {
        heroSection.addEventListener('pointermove', (event) => {
            const rect = heroSection.getBoundingClientRect();
            const nx = (event.clientX - rect.left) / rect.width - 0.5;
            const ny = (event.clientY - rect.top) / rect.height - 0.5;
            targetTiltY = nx * 0.18;
            targetTiltX = ny * 0.12;
        });

        heroSection.addEventListener('pointerleave', () => {
            targetTiltX = 0;
            targetTiltY = 0;
        });
    }

    resize();

    const visibilityObserver = 'IntersectionObserver' in window
        ? new IntersectionObserver((entries) => {
            isInView = entries.some((entry) => entry.isIntersecting);
            updateAnimation();
        }, { threshold: 0.01 })
        : null;

    if (visibilityObserver) {
        visibilityObserver.observe(canvas);
    } else {
        isInView = true;
        updateAnimation();
    }

    motionPreference.addEventListener('change', (event) => {
        prefersReducedMotion = event.matches;
        updateAnimation();
    });

    document.addEventListener('visibilitychange', () => {
        isPageVisible = !document.hidden;
        updateAnimation();
    });

    window.addEventListener('resize', () => {
        resize();
        if (prefersReducedMotion && isInView && isPageVisible) render();
    });

    window.addEventListener('beforeunload', () => {
        stopAnimation();
        if (visibilityObserver) visibilityObserver.disconnect();
    });
});
