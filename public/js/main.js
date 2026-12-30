/* ==========================================================================
   AstroVaani – Main UI Interactions & Animations
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
    initStarfield();
    initStickyHeader();
    initNavigation();
    initAccordion();
    initServicesToast();
    initModals();
    initScrollReveal();
    initCurrentYear();
});

// Subtle twinkling starfield canvas
function initStarfield() {
    const canvas = document.getElementById('starfield');
    if (!canvas) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionPreference.matches;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let stars = [];
    let animationId = null;
    let isPageVisible = !document.hidden;
    let shootingStar = null;
    let nextShootingStarAt = performance.now() + 6000;

    function resize() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
        const count = Math.min(55, Math.floor((canvas.width * canvas.height) / 28000));
        stars = Array.from({ length: count }, () => ({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: Math.random() * 1.4 + 0.35,
            baseAlpha: Math.random() * 0.55 + 0.2,
            phase: Math.random() * Math.PI * 2,
            speed: Math.random() * 0.015 + 0.005,
            gold: Math.random() < 0.28
        }));
    }

    function draw(staticFrame = false) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (const star of stars) {
            if (!staticFrame) {
                star.phase += star.speed;
            }
            const alpha = staticFrame
                ? star.baseAlpha
                : star.baseAlpha + Math.sin(star.phase) * 0.22;

            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fillStyle = star.gold
                ? `rgba(229, 199, 127, ${Math.max(0.08, Math.min(0.95, alpha))})`
                : `rgba(245, 243, 235, ${Math.max(0.08, Math.min(0.9, alpha))})`;
            ctx.fill();
        }
        if (!staticFrame && !prefersReducedMotion && isPageVisible) {
            const now = performance.now();
            if (!shootingStar && now >= nextShootingStarAt) {
                shootingStar = {
                    x: Math.random() * canvas.width * 0.68 + canvas.width * 0.12,
                    y: Math.random() * canvas.height * 0.36,
                    vx: 300 + Math.random() * 80,
                    vy: 150 + Math.random() * 50,
                    startedAt: now,
                    duration: 560
                };
            }
            if (shootingStar) {
                const elapsed = now - shootingStar.startedAt;
                const progress = Math.min(1, elapsed / shootingStar.duration);
                const x = shootingStar.x + shootingStar.vx * elapsed / 1000;
                const y = shootingStar.y + shootingStar.vy * elapsed / 1000;
                const alpha = Math.sin(progress * Math.PI) * 0.7;
                const trail = ctx.createLinearGradient(
                    x - shootingStar.vx * 0.13,
                    y - shootingStar.vy * 0.13,
                    x,
                    y
                );
                trail.addColorStop(0, 'rgba(229, 199, 127, 0)');
                trail.addColorStop(1, `rgba(255, 242, 207, ${alpha})`);
                ctx.save();
                ctx.strokeStyle = trail;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(x - shootingStar.vx * 0.13, y - shootingStar.vy * 0.13);
                ctx.lineTo(x, y);
                ctx.stroke();
                ctx.restore();
                if (progress >= 1) {
                    shootingStar = null;
                    nextShootingStarAt = now + 7000 + Math.random() * 7000;
                }
            }
        }
        if (!staticFrame && !prefersReducedMotion && isPageVisible) {
            animationId = window.requestAnimationFrame(() => draw(false));
        } else {
            animationId = null;
        }
    }

    function stopAnimation() {
        if (animationId !== null) {
            window.cancelAnimationFrame(animationId);
            animationId = null;
        }
    }

    function updateAnimation() {
        if (prefersReducedMotion || !isPageVisible) {
            stopAnimation();
            shootingStar = null;
            nextShootingStarAt = performance.now() + 7000;
            draw(true);
        } else if (animationId === null) {
            draw(false);
        }
    }

    resize();
    updateAnimation();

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
        if (prefersReducedMotion || !isPageVisible) draw(true);
    });

    window.addEventListener('beforeunload', () => {
        stopAnimation();
    });
}

// Add scrolled border/shadow to sticky header
function initStickyHeader() {
    const header = document.getElementById('siteHeader');
    if (!header) return;

    function updateHeader() {
        header.classList.toggle('is-scrolled', window.scrollY > 24);
    }

    updateHeader();
    window.addEventListener('scroll', updateHeader, { passive: true });
}

// Responsive navigation, hamburger menu, and accessible Services dropdown
function initNavigation() {
    const navToggle = document.getElementById('navToggle');
    const primaryNav = document.getElementById('primaryNav');
    const dropdownItem = document.getElementById('servicesDropdownItem');
    const dropdownBtn = document.getElementById('servicesDropdownBtn');
    const dropdownMenu = document.getElementById('servicesDropdownMenu');

    function setMobileMenu(open) {
        if (!navToggle || !primaryNav) return;
        navToggle.setAttribute('aria-expanded', String(open));
        primaryNav.classList.toggle('is-open', open);
    }

    function setDropdown(open) {
        if (!dropdownItem || !dropdownBtn) return;
        dropdownItem.classList.toggle('is-open', open);
        dropdownBtn.setAttribute('aria-expanded', String(open));
    }

    if (navToggle && primaryNav) {
        navToggle.addEventListener('click', () => {
            const isOpen = navToggle.getAttribute('aria-expanded') === 'true';
            setMobileMenu(!isOpen);
        });
    }

    if (dropdownBtn && dropdownMenu && dropdownItem) {
        dropdownBtn.addEventListener('click', (event) => {
            event.stopPropagation();
            const isOpen = dropdownBtn.getAttribute('aria-expanded') === 'true';
            setDropdown(!isOpen);
        });

        // Keyboard support for opening dropdown and moving focus
        dropdownBtn.addEventListener('keydown', (event) => {
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                setDropdown(true);
                const firstItem = dropdownMenu.querySelector('.dropdown-item');
                if (firstItem) firstItem.focus();
            } else if (event.key === 'Escape') {
                setDropdown(false);
                dropdownBtn.focus();
            }
        });

        dropdownMenu.addEventListener('keydown', (event) => {
            const items = Array.from(dropdownMenu.querySelectorAll('.dropdown-item'));
            const currentIndex = items.indexOf(document.activeElement);

            if (event.key === 'Escape') {
                event.preventDefault();
                setDropdown(false);
                dropdownBtn.focus();
            } else if (event.key === 'ArrowDown') {
                event.preventDefault();
                const next = items[(currentIndex + 1) % items.length];
                if (next) next.focus();
            } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                const prev = items[(currentIndex - 1 + items.length) % items.length];
                if (prev) prev.focus();
            }
        });

        // Highlight target service card when picked from dropdown
        dropdownMenu.querySelectorAll('.dropdown-item').forEach((link) => {
            link.addEventListener('click', () => {
                const targetName = link.getAttribute('data-service-target');
                setDropdown(false);
                setMobileMenu(false);

                if (targetName) {
                    const card = document.querySelector(`.service-card[data-service-name="${targetName}"]`);
                    if (card) {
                        document.querySelectorAll('.service-card.is-highlighted').forEach((el) => {
                            el.classList.remove('is-highlighted');
                        });
                        card.classList.add('is-highlighted');
                        setTimeout(() => card.classList.remove('is-highlighted'), 2200);
                    }
                }
            });
        });
    }

    // Close mobile menu when clicking regular links
    if (primaryNav) {
        primaryNav.querySelectorAll('a.nav-link, a.nav-cta').forEach((link) => {
            link.addEventListener('click', () => {
                setMobileMenu(false);
                setDropdown(false);
            });
        });
    }

    // Close dropdown when clicking outside
    document.addEventListener('click', (event) => {
        if (dropdownItem && !dropdownItem.contains(event.target)) {
            setDropdown(false);
        }
        if (
            primaryNav &&
            navToggle &&
            !primaryNav.contains(event.target) &&
            !navToggle.contains(event.target)
        ) {
            setMobileMenu(false);
        }
    });

    // Global Escape key cleanup
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            setDropdown(false);
            setMobileMenu(false);
        }
    });
}

// FAQ Accordion
function initAccordion() {
    const items = document.querySelectorAll('.accordion-item');
    items.forEach((item) => {
        const trigger = item.querySelector('.accordion-trigger');
        const panel = item.querySelector('.accordion-panel');
        if (!trigger || !panel) return;

        trigger.addEventListener('click', () => {
            const isOpen = trigger.getAttribute('aria-expanded') === 'true';

            // Close others for a calm, clean reading experience
            items.forEach((other) => {
                const otherTrigger = other.querySelector('.accordion-trigger');
                const otherPanel = other.querySelector('.accordion-panel');
                if (other !== item && otherTrigger && otherPanel) {
                    other.classList.remove('is-open');
                    otherTrigger.setAttribute('aria-expanded', 'false');
                    otherPanel.hidden = true;
                }
            });

            item.classList.toggle('is-open', !isOpen);
            trigger.setAttribute('aria-expanded', String(!isOpen));
            panel.hidden = isOpen;
        });
    });
}

// "Coming Soon" notification toast for unimplemented service modules
function initServicesToast() {
    const toast = document.getElementById('serviceToast');
    const toastTitle = document.getElementById('toastTitle');
    const toastMessage = document.getElementById('toastMessage');
    const toastClose = document.getElementById('toastClose');
    const buttons = document.querySelectorAll('.service-explore-btn');

    if (!toast || !toastTitle || !toastMessage || buttons.length === 0) return;

    let hideTimer = null;

    function showToast(serviceName) {
        toastTitle.textContent = `${serviceName} — Coming Soon`;
        toastMessage.textContent =
            'This dedicated Vedic module is in development. For now, you can explore a complimentary sample reading in the Free Report section above.';
        toast.hidden = false;

        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            toast.hidden = true;
        }, 5000);
    }

    buttons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const serviceName = btn.getAttribute('data-service') || 'This Service';
            showToast(serviceName);
        });
    });

    if (toastClose) {
        toastClose.addEventListener('click', () => {
            toast.hidden = true;
            if (hideTimer) clearTimeout(hideTimer);
        });
    }
}

// Accessible Privacy Policy & Disclaimer Modals
function initModals() {
    const openers = document.querySelectorAll('[data-modal-open]');
    const modals = document.querySelectorAll('.modal-backdrop');
    if (openers.length === 0 && modals.length === 0) return;

    let lastFocused = null;

    function closeAll() {
        modals.forEach((modal) => {
            modal.hidden = true;
        });
        document.body.style.overflow = '';
        if (lastFocused) {
            lastFocused.focus();
            lastFocused = null;
        }
    }

    openers.forEach((btn) => {
        btn.addEventListener('click', () => {
            const targetId = btn.getAttribute('data-modal-open');
            const modal = document.getElementById(targetId);
            if (!modal) return;
            lastFocused = btn;
            modal.hidden = false;
            document.body.style.overflow = 'hidden';
            const closeBtn = modal.querySelector('[data-modal-close]');
            if (closeBtn) closeBtn.focus();
        });
    });

    modals.forEach((modal) => {
        modal.querySelectorAll('[data-modal-close]').forEach((btn) => {
            btn.addEventListener('click', closeAll);
        });

        modal.addEventListener('click', (event) => {
            if (event.target === modal) {
                closeAll();
            }
        });
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') {
            const openModal = Array.from(modals).find((m) => !m.hidden);
            if (openModal) closeAll();
        }
    });
}

// Section reveal animations on scroll
function initScrollReveal() {
    const elements = document.querySelectorAll('.reveal');
    if (elements.length === 0) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (motionPreference.matches || !('IntersectionObserver' in window)) {
        elements.forEach((el) => el.classList.add('is-visible'));
        return;
    }

    const observer = new IntersectionObserver(
        (entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    observer.unobserve(entry.target);
                }
            });
        },
        { threshold: 0.12, rootMargin: '0px 0px -30px 0px' }
    );

    elements.forEach((el) => observer.observe(el));

    motionPreference.addEventListener('change', (event) => {
        if (event.matches) {
            elements.forEach((el) => {
                el.classList.add('is-visible');
                observer.unobserve(el);
            });
        }
    });
}

function initCurrentYear() {
    const el = document.getElementById('currentYear');
    if (el) el.textContent = String(new Date().getFullYear());
}
