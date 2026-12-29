const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

const el = (cls, vars = {}) => {
    const d = document.createElement('div');
    d.className = cls;
    Object.entries(vars).forEach(([k, v]) => d.style.setProperty(k, v));
    return d;
};

// A screenshot stood up as a phone with some thickness
function buildDevice(src, h) {
    const url = new URL(src, document.baseURI).href;
    const device = el('device', { '--shot': `url("${url}")`, '--h': h });
    for (let k = 6; k > 0; k--) device.append(el('edge', { '--k': k }));
    device.append(el('base'));
    return device;
}

// Apps: stand each pair of screenshots up as two phones, and let the names
// down the side choose which app is showing. If a whole app fits on the screen,
// scrolling moves through them too.
const apps = document.querySelector('.apps');
if (apps) {
    const articles = [...apps.querySelectorAll('.app')];
    const stage = apps.querySelector('.apps-stage');
    const names = apps.querySelector('.app-names');
    const buttons = [...names.children];
    const sources = [...apps.querySelectorAll('.app-shots img')].map((i) => i.src);
    articles.forEach((article) => {
        const box = article.querySelector('.app-shots');
        const shots = [...box.querySelectorAll('img')];
        box.setAttribute('role', 'img');
        box.setAttribute('aria-label', shots.map((i) => i.alt).join(', '));
        box.replaceChildren(...shots.map((img, n) => {
            const device = buildDevice(img.getAttribute('src'), img.getAttribute('height'));
            if (n) device.classList.add('second');
            return device;
        }));
        box.classList.add('built');
    });
    let current = -1;
    const show = (n) => {
        if (n === current) return;
        current = n;
        articles.forEach((x, i) => {
            x.classList.toggle('on', i === n);
            x.classList.toggle('past', i < n);
        });
        buttons.forEach((b, i) => b.setAttribute('aria-current', String(i === n)));
        ['--field', '--on'].forEach((v) => stage.style.setProperty(v, articles[n].style.getPropertyValue(v)));
    };
    names.hidden = false;
    show(0);

    let pinned = false;
    const step = () => (apps.offsetHeight - stage.offsetHeight) / articles.length;
    const measure = () => {
        pinned = !reducedMotion && innerWidth > 860 && stage.offsetHeight <= innerHeight + 1;
        apps.classList.toggle('pinned', pinned);
    };

    // One change per app, however the page is scrolled. While the page is flying
    // past (a menu link, the End key) it waits, so the colours never flash by.
    let lastY = scrollY;
    let lastT = 0;
    let settle = 0;
    let queued = false;
    const follow = () => {
        if (pinned) show(Math.floor(clamp(-apps.getBoundingClientRect().top / step(), 0, articles.length - 0.01)));
    };
    addEventListener('scroll', () => {
        if (!pinned || queued) return;
        queued = true;
        requestAnimationFrame((t) => {
            queued = false;
            const speed = Math.abs(scrollY - lastY) / Math.max(1, t - lastT);
            lastY = scrollY;
            lastT = t;
            clearTimeout(settle);
            if (speed < 6) follow(); else settle = setTimeout(follow, 80);
        });
    }, { passive: true });
    addEventListener('resize', () => { measure(); follow(); });
    document.fonts?.ready.then(() => { measure(); follow(); });
    measure();
    follow();

    const choose = (i) => {
        show(i);
        if (!pinned) return;
        // The stage is held still, so the page can move underneath it unseen
        const top = apps.getBoundingClientRect().top;
        const held = top <= 1 && top >= stage.offsetHeight - apps.offsetHeight - 1;
        scrollTo({ top: top + scrollY + step() * (i + 0.4), behavior: held ? 'instant' : 'smooth' });
    };
    buttons.forEach((b, i) => {
        b.addEventListener('click', () => choose(i));
        b.addEventListener('keydown', (e) => {
            const by = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
            if (!by) return;
            e.preventDefault();
            const next = (i + by + buttons.length) % buttons.length;
            buttons[next].focus({ preventScroll: true });
            choose(next);
        });
    });

    // Decode the screenshots before they are needed, so no swap stutters
    new IntersectionObserver((entries, io) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        sources.forEach((src) => { const i = new Image(); i.src = src; i.decode().catch(() => {}); });
    }, { rootMargin: '100% 0px' }).observe(apps);
}

// ---------------------------------------------------------------------------
// Stack: the row nearest the middle of the screen, or under the pointer,
// slides its layer out.
// ---------------------------------------------------------------------------
const parts = [...document.querySelectorAll('.part')];
if (parts.length) {
    const slabs = [...document.querySelectorAll('.slab')];
    const pick = (n) => [parts, slabs].forEach((set) => set.forEach((x, i) => x.classList.toggle('on', i === n)));
    pick(0);
    parts.forEach((p, i) => p.addEventListener('pointerenter', () => pick(i)));
    const seen = new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) pick(parts.indexOf(e.target)); });
    }, { rootMargin: '-50% 0px -49% 0px' });
    parts.forEach((p) => seen.observe(p));
}

// Entrances
const rising = document.querySelectorAll('.rest .section > h2, .part, .how-body .statement, .checks li, .exp-intro > *, .jobs > li, .project, .contact h2, .contact-body > *');
if (!reducedMotion) {
    const io = new IntersectionObserver((entries) => {
        entries.filter((e) => e.isIntersecting).forEach((e, i) => {
            e.target.style.setProperty('--d', `${i * 70}ms`);
            e.target.classList.add('in');
            // Hand the element back its own transitions once it has arrived
            setTimeout(() => e.target.classList.remove('rise'), 1200 + i * 70);
            io.unobserve(e.target);
        });
    }, { rootMargin: '0px 0px -8% 0px' });
    rising.forEach((x) => { x.classList.add('rise'); io.observe(x); });
}

// Side project clips play only while they are on screen
const clips = document.querySelectorAll('[data-loop]');
if (reducedMotion) clips.forEach((v) => { v.controls = true; });
else {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
        if (e.isIntersecting) e.target.play().catch(() => {}); else e.target.pause();
    }), { threshold: 0.25 });
    clips.forEach((v) => io.observe(v));
}

// Copy email
const copy = document.querySelector('[data-copy]');
if (copy && navigator.clipboard) {
    copy.hidden = false;
    copy.setAttribute('aria-live', 'polite');
    copy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(copy.dataset.copy);
            copy.textContent = 'Copied';
        } catch { copy.textContent = 'Couldn’t copy'; }
        setTimeout(() => { copy.textContent = 'Copy email'; }, 1800);
    });
}

// Light and dark: the button wins and is remembered, otherwise follow the device
const theme = document.querySelector('.theme');
if (theme) {
    const root = document.documentElement;
    const device = matchMedia('(prefers-color-scheme: dark)');
    const set = (t) => {
        root.dataset.theme = t;
        theme.setAttribute('aria-pressed', t === 'dark');
        document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#143F32' : '#BDF0D3';
    };
    const saved = () => { try { return localStorage.theme; } catch { return undefined; } };
    set(root.dataset.theme);
    theme.hidden = false;
    theme.addEventListener('click', () => {
        const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        try { localStorage.theme = next; } catch { /* private browsing: lasts for this visit */ }
        if (document.startViewTransition && !reducedMotion) document.startViewTransition(() => set(next)); else set(next);
    });
    device.addEventListener('change', (e) => { if (!saved()) set(e.matches ? 'dark' : 'light'); });
}
