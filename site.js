// -----------------------------------------
// OSMO PAGE TRANSITION BOILERPLATE
// -----------------------------------------

gsap.registerPlugin(ScrollTrigger, CustomEase, SplitText, Observer);

history.scrollRestoration = "manual";

let lenis = null;
let nextPage = document;
let onceFunctionsInitialized = false;

const hasLenis = typeof window.Lenis !== "undefined";
const hasScrollTrigger = typeof window.ScrollTrigger !== "undefined";

const rmMQ = window.matchMedia("(prefers-reduced-motion: reduce)");
let reducedMotion = rmMQ.matches;
rmMQ.addEventListener?.("change", (e) => (reducedMotion = e.matches));
rmMQ.addListener?.((e) => (reducedMotion = e.matches));

const has = (s) => !!nextPage.querySelector(s);

let staggerDefault = 0.05;
let durationDefault = 0.6;

CustomEase.create("osmo", "0.625, 0.05, 0, 1");
gsap.defaults({ ease: "osmo", duration: durationDefault });

// -----------------------------------------------------------------------------
// initCustomTabs(container)
// -----------------------------------------------------------------------------
// Re-attaches custom click handlers to every Webflow tab group (.w-tabs) inside
// the given container. Webflow ships its own tab logic, but those listeners
// can miss our custom behaviour, so we bind it here. On click the handler toggles the active classes + ARIA attributes
// on the matching link/pane and updates the URL hash to the tab anchor.
// A "data-customTabInit" flag is set on each link so the handler is never
// bound twice when the same page is re-entered.
// To target different markup, change the ".w-tabs" / ".w-tab-link" /
// ".w-tab-pane" selectors below (these are Webflow's defaults).
function initCustomTabs(container = document) {
  const tabGroups = container.querySelectorAll(".w-tabs");

  tabGroups.forEach((tabsWrap) => {
    const links = tabsWrap.querySelectorAll(".w-tab-link");
    const panes = tabsWrap.querySelectorAll(".w-tab-pane");

    links.forEach((link, index) => {
      const pane = panes[index];
      if (!pane) return;

      // Prevent duplicate listeners
      if (link.dataset.customTabInit === "true") return;
      link.dataset.customTabInit = "true";

      link.addEventListener("click", function (e) {
        e.preventDefault();
        e.stopPropagation();

        links.forEach((item) => {
          item.classList.remove("w--current");
          item.setAttribute("aria-selected", "false");
          item.setAttribute("tabindex", "-1");
        });

        panes.forEach((item) => {
          item.classList.remove("w--tab-active");
          item.style.opacity = "";
          item.style.display = "";
        });

        link.classList.add("w--current");
        link.setAttribute("aria-selected", "true");
        link.setAttribute("tabindex", "0");

        pane.classList.add("w--tab-active");

        const href = link.getAttribute("href");
        if (href) {
          history.replaceState(null, "", href);
        }
      });
    });
  });
}

// -----------------------------------------------------------------------------
// whenNear(el, fn) / lazyInit(container, selector, fn)
// -----------------------------------------------------------------------------
// Sets up animations and sliders only when their section comes within one
// screen height, instead of all at once on load (ported from the agency's
// PageSpeed rewrite, 09.12.2026).
// v1.6.0: callbacks that come into range together are queued and run one per
// task (yielding in between) instead of in one long task, and the range is
// half a screen instead of a full screen, so less runs at page load.
const nearQueue = [];
let nearRunning = false;
async function flushNearQueue() {
  if (nearRunning) return;
  nearRunning = true;
  while (nearQueue.length) {
    const [fn, target] = nearQueue.shift();
    try {
      fn(target);
    } catch (e) {
      console.error("[framen] whenNear", e);
    }
    if (nearQueue.length) await yieldToMain();
  }
  nearRunning = false;
}

const nearObserver =
  "IntersectionObserver" in window
    ? new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (!entry.isIntersecting) return;
            nearObserver.unobserve(entry.target);
            const fns = entry.target.__nearFns || [];
            entry.target.__nearFns = null;
            fns.forEach((fn) => nearQueue.push([fn, entry.target]));
          });
          if (nearQueue.length) flushNearQueue();
        },
        { rootMargin: "50% 0px 50% 0px" }
      )
    : null;

function whenNear(el, fn) {
  if (!el) return;
  if (!nearObserver) return fn(el);
  (el.__nearFns = el.__nearFns || []).push(fn);
  nearObserver.observe(el);
}

function lazyInit(container, selector, fn) {
  const el = container.querySelector(selector);
  if (el) whenNear(el, () => fn(container));
}

// -----------------------------------------------------------------------------
// v1.5.0: page-only libraries load on demand
// -----------------------------------------------------------------------------
// Swiper and List.js used to load on every page (Swiper 97% unused on pages
// without a slider). Now they load only when a slider / live-search list is
// about to be set up. Versions are pinned here (Swiper CSS stays in the head).
const LIBS = {
  swiper: ["Swiper", "https://cdn.jsdelivr.net/npm/swiper@12.2.0/swiper-bundle.min.js", "https://cdn.jsdelivr.net/npm/swiper@12.2.0/swiper-bundle.min.css"],
  list: ["List", "https://cdnjs.cloudflare.com/ajax/libs/list.js/2.3.1/list.min.js"],
};
const libLoads = {};
// v1.6.0: a library's stylesheet (Swiper) also loads on demand, and the slider
// waits for it, so nothing jumps; a failed stylesheet never blocks the slider
function loadCss(name, href) {
  const existing = document.querySelector('link[data-lib="' + name + '-css"], link[href="' + href + '"]');
  if (existing) return existing.__ready || Promise.resolve();
  const l = document.createElement("link");
  l.rel = "stylesheet";
  l.href = href;
  l.dataset.lib = name + "-css";
  l.__ready = new Promise((resolve) => { l.onload = resolve; l.onerror = resolve; });
  document.head.appendChild(l);
  return l.__ready;
}
function loadLib(name) {
  const [globalName, src, css] = LIBS[name];
  const cssReady = css ? loadCss(name, css) : Promise.resolve();
  if (window[globalName]) return cssReady;
  if (!libLoads[name]) {
    libLoads[name] = Promise.all([
      new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = src;
        s.async = true;
        s.onload = resolve;
        s.onerror = () => { libLoads[name] = null; reject(new Error("could not load " + src)); };
        document.head.appendChild(s);
      }),
      cssReady,
    ]);
  }
  return libLoads[name];
}
// for page embeds that build their own sliders (e.g. the Slider component)
window.framenLoadSwiper = () => loadLib("swiper");

function lazySwiper(container, selector, fn) {
  lazyInit(container, selector, (c) =>
    loadLib("swiper").then(() => fn(c)).catch((e) => console.error("[framen] swiper", e))
  );
}

// -----------------------------------------------------------------------------
// initWebflowTabs(container)
// -----------------------------------------------------------------------------
// Pages now load normally (no Barba swaps), so webflow.js already runs IX2,
// and tabs by itself. We only repair the tab ARIA wiring and add our
// custom tab handlers once, on the next frame.
function initWebflowTabs(container) {
  requestAnimationFrame(() => {
    repairWebflowTabs(container);
    if (window.Webflow && window.Webflow.require) {
      const tabs = window.Webflow.require("tabs");
      if (tabs) tabs.redraw();
    }
    initCustomTabs(container);
  });
}

// -----------------------------------------------------------------------------
// repairWebflowTabs(container)
// -----------------------------------------------------------------------------
// Makes sure Webflow's tab IDs and ARIA wiring are complete and unique. This
// rewrites every tab inside every ".w-tabs" group with a fresh ID, matching
// aria-controls / aria-labelledby on the corresponding pane, and resets role
// + aria-selected + tabindex so the tabs are accessible again.
// Called automatically from reinitWebflowComponents() — you normally don't
// need to call this directly.
function repairWebflowTabs(container) {
  const tabsWraps = container.querySelectorAll(".w-tabs");

  tabsWraps.forEach((tabsWrap, tabsIndex) => {
    const links = tabsWrap.querySelectorAll(".w-tab-link");
    const panes = tabsWrap.querySelectorAll(".w-tab-pane");

    const menu = tabsWrap.querySelector(".w-tab-menu");
    if (menu) {
      menu.setAttribute("role", "tablist");
    }

    links.forEach((link, index) => {
      const pane = panes[index];
      if (!pane) return;

      const tabId = `w-tabs-${tabsIndex}-data-w-tab-${index}`;
      const paneId = `w-tabs-${tabsIndex}-data-w-pane-${index}`;

      link.id = tabId;
      link.href = `#${paneId}`;
      link.setAttribute("role", "tab");
      link.setAttribute("aria-controls", paneId);

      pane.id = paneId;
      pane.setAttribute("role", "tabpanel");
      pane.setAttribute("aria-labelledby", tabId);

      const isCurrent = link.classList.contains("w--current");

      link.setAttribute("aria-selected", isCurrent ? "true" : "false");
      link.setAttribute("tabindex", isCurrent ? "0" : "-1");
    });
  });
}

// -----------------------------------------
// FUNCTION REGISTRY
// -----------------------------------------
//
// Three init phases, run in order by framenBoot() on page load. Decide where new inits
// belong based on WHEN they need to run:
//   - initOnceFunctions()        runs ONCE per browser session (first load).
//                                Put truly global setup here (e.g. Lenis).
//                                Re-entering the same page will NOT re-run it.
//   - initBeforeEnterFunctions() runs before the new page becomes visible.
//                                Use for setup that must happen while the
//                                page is still hidden (e.g. pre-scaling the
//                                hero so the entrance animation lands right).
//   - initAfterEnterFunctions()  runs after the new page is visible. This is
//                                where per-page code is dispatched from
//                                initfunction() at the bottom of this file.
// Rule of thumb: new per-page inits go inside initfunction(), NOT here.
function initOnceFunctions() {
  initLenis();
  if (onceFunctionsInitialized) return;
  onceFunctionsInitialized = true;
}

function initBeforeEnterFunctions(next) {
  nextPage = next || document;

  prepareHeroScale(nextPage);
}

function initAfterEnterFunctions(next) {
  nextPage = next || document;

  if (lenis) {
    lenis.resize();
  }

  // v1.6.0: no ScrollTrigger.refresh() here: no triggers exist yet; boot
  // refreshes once after initfunction() has set them up
  initWebflowTabs(nextPage);

  return initfunction(nextPage);
}

// (Barba transitions, hooks and barba.init removed in v1.1.0.
//  The page transition now lives at the end of this file.)

// -----------------------------------------
// GENERIC + HELPERS
// -----------------------------------------

// -----------------------------------------------------------------------------
// themeConfig + applyThemeFrom(container)
// -----------------------------------------------------------------------------
// The site supports light and dark page themes. Each page declares its theme
// via `data-page-theme="light|dark"` on its top-level container.
// applyThemeFrom() reads that attribute and propagates the matching theme
// tokens to three places: the <body> (data-page-theme), the nav element
// (data-theme-nav), and the transition overlay (data-theme-transition).
// CSS then targets those data attributes to swap colors.
// To add a new theme: add an entry to themeConfig and define matching CSS
// rules for the new data-page-theme value.
const themeConfig = {
  light: {
    nav: "dark",
    transition: "light",
  },
  dark: {
    nav: "light",
    transition: "dark",
  },
};

function applyThemeFrom(container) {
  const pageTheme = container?.dataset?.pageTheme || "light";
  const config = themeConfig[pageTheme] || themeConfig.light;

  document.body.dataset.pageTheme = pageTheme;
  const transitionEl = document.querySelector("[data-theme-transition]");
  if (transitionEl) {
    transitionEl.dataset.themeTransition = config.transition;
  }

  const nav = document.querySelector("[data-theme-nav]");
  if (nav) {
    nav.dataset.themeNav = config.nav;
  }
}

// -----------------------------------------------------------------------------
// initLenis()
// -----------------------------------------------------------------------------
// Sets up Lenis smooth-scrolling. ONE instance, shared across the whole site.
// Called once from initOnceFunctions(). Tuning knobs:
//   - lerp:            how soft the scroll feels (lower = smoother + slower,
//                      higher = snappier). 0.165 is the current default.
//   - wheelMultiplier: scales mousewheel speed. Bump up for faster scroll.
// If ScrollTrigger is loaded, Lenis's scroll event is piped into it so all
// GSAP scroll triggers stay in sync with the smooth scroll.
// Do NOT call this more than once — the early return guards against that.
function initLenis() {
  if (lenis) return; // already created
  if (!hasLenis) return;
  // v1.5.0: phones and tablets scroll smoothly by themselves; Lenis only adds work there
  if (window.matchMedia && matchMedia("(hover: none) and (pointer: coarse)").matches) return;

  lenis = new Lenis({
    lerp: 0.1,
    wheelMultiplier: 1,
  });

  if (hasScrollTrigger) {
    lenis.on("scroll", ScrollTrigger.update);
  }

  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });

  gsap.ticker.lagSmoothing(0);
}

// -----------------------------------------------------------------------------
// resetPage(container)
// -----------------------------------------------------------------------------
// Called at the end of every page transition. Scrolls back to the top, clears
// the fixed-positioning inline styles that beforeEnter set, and restarts
// Lenis. If a page lands scrolled to the wrong position or stays stuck under
// the nav, the bug is usually here or in Lenis timing.
function resetPage(container) {
  window.scrollTo(0, 0);
  gsap.set(container, { clearProps: "position,top,left,right" });

  if (lenis) {
    lenis.resize();
    lenis.start();
  }
}

// -----------------------------------------------------------------------------
// debounceOnWidthChange(fn, ms)
// -----------------------------------------------------------------------------
// Utility: returns a debounced version of `fn` that only fires if the viewport
// WIDTH actually changed during the debounce window. Used to skip pointless
// layout re-inits on iOS Safari's vertical-only resize events (when the URL
// bar shows/hides). Wrap any function that recomputes layout (swiper re-init,
// scroll position recalc, etc.) with this to avoid jank on mobile.
function debounceOnWidthChange(fn, ms) {
  let last = innerWidth,
    timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (innerWidth !== last) {
        last = innerWidth;
        fn.apply(this, args);
      }
    }, ms);
  };
}

// ==========================================
// FUNCTIONS
// ==========================================

/* ─────────────────────────────────────────
                Number Odometer
   ───────────────────────────────────────── */
// -----------------------------------------------------------------------------
// initNumberOdometer(container)
// -----------------------------------------------------------------------------
// Builds a slot-machine-style "rolling number" animation for any element
// inside a [data-odometer-group]. When the group scrolls into view, each
// number animates from its start value (or 0) up to the final number shown
// in the text content, rolling each digit independently like an old odometer.
//
// MARKUP CONTRACT (set these in Webflow):
//   [data-odometer-group]                       wraps a set of numbers that
//                                               should animate together.
//   [data-odometer-element]                     the actual number text node.
//   [data-odometer-start="42"]    (optional)    start value (default 0).
//   [data-odometer-duration="3"]  (optional)    roll duration per element.
//   [data-odometer-grow="true|false"] (opt.)    reveal new digits as it grows.
//   [data-odometer-stagger="0.1"]   (optional)  delay between elements.
//   [data-odometer-stagger-order]   (optional)  "left" | "right" | "random".
//   [data-odometer-trigger-start]   (optional)  ScrollTrigger start (default "top 80%").
//
// TUNING — change inside the `defaults` object below:
//   duration         seconds per number to roll
//   elementStagger   delay between adjacent numbers in a group
//   digitStagger     delay between adjacent digits within a number
//   digitCycles      how many times each digit cycles 0-9 before landing
//   triggerStart     where in viewport the animation starts
//
// RETURNS: a programmatic `updateOdometer(el, newText)` function — call it
// later to re-animate the same element to a new number without re-scrolling.
//
// Respects prefers-reduced-motion (skips animation entirely).
function initNumberOdometer(container) {
  const groups = container.querySelectorAll("[data-odometer-group]");
  if (!groups.length) return; // Early return if no odometers found

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const initFlag = "data-odometer-initialized";
  const activeTweens = new WeakMap();

  // Configuration
  const defaults = {
    duration: 2,
    ease: "osmo",
    elementStagger: 0.1,
    digitStagger: 0.04,
    revealDuration: 0.5,
    revealEase: "power2.out",
    triggerStart: "top 80%",
    staggerOrder: "left",
    digitCycles: 2,
  };

  // Scroll-triggered groups (each set up on approach, whenNear)
  groups.forEach((g) => whenNear(g, setupGroup));

  function setupGroup(group) {
    if (group.hasAttribute(initFlag)) return;
    group.setAttribute(initFlag, "");

    const elements = Array.from(
      group.querySelectorAll("[data-odometer-element]")
    );
    if (!elements.length || prefersReducedMotion) return;

    const staggerOrder =
      group.getAttribute("data-odometer-stagger-order") ||
      defaults.staggerOrder;
    const triggerStart =
      group.getAttribute("data-odometer-trigger-start") ||
      defaults.triggerStart;
    const elementStagger =
      parseFloat(group.getAttribute("data-odometer-stagger")) ||
      defaults.elementStagger;

    const elementData = elements.map((el) => {
      const originalText = el.textContent.trim();
      const hasExplicitStart = el.hasAttribute("data-odometer-start");
      const startValue =
        parseFloat(el.getAttribute("data-odometer-start")) || 0;
      const duration =
        parseFloat(el.getAttribute("data-odometer-duration")) ||
        defaults.duration;
      const step = getLineHeightRatio(el);

      let segments = parseSegments(originalText);
      segments = mapStartDigits(segments, startValue);
      segments = markHiddenSegments(segments, startValue);

      const grow = shouldGrow(el, hasExplicitStart, startValue, segments);
      const { rollers, revealEls } = buildRollerDOM(el, segments, step, grow);

      const fontSize = parseFloat(getComputedStyle(el).fontSize);
      const revealData = revealEls.map((revealEl) => {
        const widthEm = revealEl.offsetWidth / fontSize;
        gsap.set(revealEl, { width: 0, overflow: "hidden" });
        return { el: revealEl, widthEm };
      });

      return { el, rollers, duration, step, revealData, originalText };
    });

    const ordered = applyStaggerOrder(elementData, staggerOrder);

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: group,
        start: triggerStart,
        once: true,
      },
      onComplete() {
        elementData.forEach(({ el, originalText, step }) => {
          cleanupElement(el, originalText);
        });
      },
    });

    ordered.forEach((data, orderIdx) => {
      const { rollers, duration, step, revealData } = data;
      const offset = orderIdx * elementStagger;

      revealData.forEach(({ el, widthEm }) => {
        tl.to(
          el,
          {
            width: widthEm + "em",
            opacity: 1,
            duration: defaults.revealDuration,
            ease: defaults.revealEase,
          },
          offset
        );
      });

      rollers.forEach(({ roller, targetPos }, digitIdx) => {
        const reversedIdx = rollers.length - 1 - digitIdx;
        tl.to(
          roller,
          {
            y: -targetPos * step + "em",
            duration,
            ease: defaults.ease,
            force3D: true,
          },
          offset + reversedIdx * defaults.digitStagger
        );
      });
    });
  }

  // Programmatic update (optional add-on)
  return function updateOdometer(el, newText, options = {}) {
    const currentText = el.textContent.trim();
    if (currentText === newText) return;

    const duration = options.duration || defaults.duration;
    const ease = options.ease || defaults.ease;
    const step = getLineHeightRatio(el);

    // Kill any running animation and clear its inline style locks
    const existing = activeTweens.get(el);
    if (existing) {
      existing.kill();
      gsap.set(el, { clearProps: "width,overflow" });
    }

    // Measure current width before rebuilding (in em for responsive scaling)
    const fontSize = parseFloat(getComputedStyle(el).fontSize);
    const oldWidthEm = el.getBoundingClientRect().width / fontSize;

    // Parse current text as start, new text as end
    const startSegments = parseSegments(currentText);
    const startDigitsStr = startSegments
      .filter((s) => s.type === "digit")
      .map((s) => s.char)
      .join("");
    const startValue = parseInt(startDigitsStr, 10) || 0;

    let segments = parseSegments(newText);
    segments = mapStartDigits(segments, startValue);
    segments = markHiddenSegments(segments, startValue);
    const { rollers, revealEls } = buildRollerDOM(el, segments, step, true);

    // Measure new natural width (in em)
    const newWidthEm = el.getBoundingClientRect().width / fontSize;
    const widthChanged = Math.abs(oldWidthEm - newWidthEm) > 0.01;

    // Lock to old width for smooth transition
    if (widthChanged) {
      gsap.set(el, { width: oldWidthEm + "em", overflow: "hidden" });
    }

    const tl = gsap.timeline({
      onComplete() {
        cleanupElement(el, newText);
        activeTweens.delete(el);
      },
    });
    activeTweens.set(el, tl);

    // Animate element width
    if (widthChanged) {
      tl.to(
        el,
        {
          width: newWidthEm + "em",
          duration: defaults.revealDuration,
          ease: defaults.revealEase,
        },
        0
      );
    }

    // Fade in hidden statics
    revealEls.forEach((revealEl) => {
      if (revealEl.getAttribute("data-odometer-part") === "static") {
        tl.to(revealEl, { opacity: 1, duration: 0.2 }, 0);
      }
    });

    // Roll digits
    rollers.forEach(({ roller, targetPos }, digitIdx) => {
      const reversedIdx = rollers.length - 1 - digitIdx;
      tl.to(
        roller,
        {
          y: -targetPos * step + "em",
          duration,
          ease,
          force3D: true,
        },
        reversedIdx * defaults.digitStagger
      );
    });
  };

  // Helpers
  function getLineHeightRatio(el) {
    const cs = getComputedStyle(el);
    const lh = cs.lineHeight;
    if (lh === "normal") return 1.2;
    return parseFloat(lh) / parseFloat(cs.fontSize);
  }

  function parseSegments(text) {
    return [...text].map((char) => ({
      type: /\d/.test(char) ? "digit" : "static",
      char,
    }));
  }

  function mapStartDigits(segments, startValue) {
    const digitSlots = segments.filter((s) => s.type === "digit");
    const padded = String(Math.floor(Math.abs(startValue)))
      .padStart(digitSlots.length, "0")
      .slice(-digitSlots.length);
    let di = 0;
    return segments.map((s) =>
      s.type === "digit" ? { ...s, startDigit: parseInt(padded[di++], 10) } : s
    );
  }

  function markHiddenSegments(segments, startValue) {
    const totalDigits = segments.filter((s) => s.type === "digit").length;
    const absStart = Math.floor(Math.abs(startValue));
    const startDigitCount = absStart === 0 ? 1 : String(absStart).length;
    const leadingZeros = Math.max(0, totalDigits - startDigitCount);
    if (leadingZeros === 0) return segments;
    let digitsSeen = 0;
    let firstDigitSeen = false;
    let prevDigitHidden = false;
    return segments.map((seg) => {
      if (seg.type === "digit") {
        firstDigitSeen = true;
        const hidden = digitsSeen < leadingZeros;
        prevDigitHidden = hidden;
        digitsSeen++;
        return { ...seg, hidden };
      }
      const hidden = firstDigitSeen && prevDigitHidden;
      return { ...seg, hidden };
    });
  }

  function shouldGrow(el, hasExplicitStart, startValue, segments) {
    if (el.hasAttribute("data-odometer-grow")) {
      return el.getAttribute("data-odometer-grow") !== "false";
    }
    if (!hasExplicitStart) return false;
    const absStart = Math.floor(Math.abs(startValue));
    const startDigitCount = absStart === 0 ? 1 : String(absStart).length;
    const endDigitCount = segments.filter((s) => s.type === "digit").length;
    return startDigitCount < endDigitCount;
  }

  function buildRollerDOM(el, segments, step, grow) {
    el.innerHTML = "";
    el.style.height = "";
    const rollers = [];
    const revealEls = [];
    const totalCells = 10 * defaults.digitCycles;
    segments.forEach((seg) => {
      if (seg.type === "static") {
        const span = document.createElement("span");
        span.setAttribute("data-odometer-part", "static");
        span.style.height = step + "em";
        span.style.lineHeight = step;
        span.textContent = seg.char;
        el.appendChild(span);
        if (grow && seg.hidden) {
          gsap.set(span, { opacity: 0 });
          revealEls.push(span);
        }
        return;
      }
      const mask = document.createElement("span");
      mask.setAttribute("data-odometer-part", "mask");
      mask.style.height = step + "em";
      mask.style.lineHeight = step;
      const roller = document.createElement("span");
      roller.setAttribute("data-odometer-part", "roller");
      roller.style.lineHeight = step;

      const digits = [];
      for (let d = 0; d < totalCells; d++) {
        digits.push(d % 10);
      }
      roller.textContent = digits.join("\n");
      mask.appendChild(roller);
      el.appendChild(mask);
      const startDigit = seg.startDigit || 0;
      const isReveal = grow && seg.hidden;
      gsap.set(roller, {
        y: isReveal ? step + "em" : -startDigit * step + "em",
      });
      const endDigit = parseInt(seg.char, 10);
      const targetPos = endDigit > startDigit ? endDigit : 10 + endDigit;
      rollers.push({ roller, targetPos });
      if (isReveal) revealEls.push(mask);
    });
    return { rollers, revealEls };
  }

  function cleanupElement(el, originalText) {
    el.style.overflow = "";
    el.style.height = "";

    // Remove rollers, set final digit, clear inline bloat (but preserve width)
    const digits = [...originalText].filter((c) => /\d/.test(c));
    let di = 0;

    el.querySelectorAll('[data-odometer-part="mask"]').forEach((mask) => {
      const roller = mask.querySelector('[data-odometer-part="roller"]');
      if (roller) roller.remove();
      mask.textContent = digits[di++] || "";
      mask.style.opacity = "";
      mask.style.overflow = "";
    });

    el.querySelectorAll('[data-odometer-part="static"]').forEach((stat) => {
      stat.style.opacity = "";
    });
  }

  function recalcOnResize() {
    container.querySelectorAll("[data-odometer-element]").forEach((el) => {
      // Force-complete any running programmatic animation
      const running = activeTweens.get(el);
      if (running) {
        running.progress(1);
        activeTweens.delete(el);
      }

      const hasRollers = el.querySelector('[data-odometer-part="roller"]');

      if (hasRollers) {
        // Pre-triggered: recalculate step-based inline styles
        const step = getLineHeightRatio(el);
        el.querySelectorAll('[data-odometer-part="mask"]').forEach((mask) => {
          mask.style.height = step + "em";
          mask.style.lineHeight = step;
        });
        el.querySelectorAll('[data-odometer-part="roller"]').forEach(
          (roller) => {
            roller.style.lineHeight = step;
          }
        );
        el.querySelectorAll('[data-odometer-part="static"]').forEach((stat) => {
          stat.style.lineHeight = step;
        });
      }
      // Completed elements: width is em-based, scales automatically, don't touch
    });
    ScrollTrigger.refresh();
  }

  let resizeTimer;
  let lastWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (window.innerWidth === lastWidth) return;
      lastWidth = window.innerWidth;
      recalcOnResize();
    }, 250);
  });

  function applyStaggerOrder(items, order) {
    const arr = [...items];
    if (order === "right") return arr.reverse();
    if (order === "random") return shuffleArray(arr);
    return arr;
  }

  function shuffleArray(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }
}

/* ─────────────────────────────────────────
   Main Hero Video Control
   Runs on every page load
───────────────────────────────────────── */

// -----------------------------------------------------------------------------
// initMainHeroVideoControl(container)
// -----------------------------------------------------------------------------
// Wires up the custom play/pause toggle for the homepage's main hero video.
// Behaviour:
//   1. Mirrors the play/pause icon to the video's real state, even if play
//      state changes from somewhere else (autoplay, end of clip, etc.) —
//      hooks into the native "play" and "pause" events for reliability.
//   2. The button click manually toggles the video.
//   3. Tries to autoplay 100ms after init. If the browser blocks autoplay
//      (Safari iOS, etc.), it falls back to playing on the FIRST user
//      interaction anywhere in the container (touch or click).
//
// MARKUP CONTRACT:
//   .main_hero_visual_video > video       the video element itself.
//   [data-main-hero="control-btn"]        the toggle wrapper (catches clicks).
//   .button_toggle_play / .button_toggle_pause   the two icon states.
//
// To target a different hero or icon set, change the four selectors above.
function initMainHeroVideoControl(container) {
  const video = container.querySelector(".main_hero_visual_video video");
  // Listening on the wrapper is safer to catch all clicks inside the button area
  const toggleWrap = container.querySelector("[data-main-hero='control-btn']");
  if (!video || !toggleWrap) return;

  const playIcon = toggleWrap.querySelector(".button_toggle_play");
  const pauseIcon = toggleWrap.querySelector(".button_toggle_pause");

  // 1. Helper to sync UI perfectly with the video's TRUE state
  const updateUI = () => {
    if (!playIcon || !pauseIcon) return;

    if (video.paused) {
      // Video is paused: Show Play, hide Pause
      playIcon.style.opacity = "1";
      pauseIcon.style.opacity = "0";
    } else {
      // Video is playing: Hide Play, show Pause
      playIcon.style.opacity = "0";
      pauseIcon.style.opacity = "1";
    }
  };

  // 2. Sync immediately on load to prevent initial desync
  updateUI();

  // 3. Listen to native events (this guarantees UI is always correct)
  video.addEventListener("play", updateUI);
  video.addEventListener("pause", updateUI);

  // 4. Handle custom Play/Pause button click
  let userInteracted = false; // Flag to track if user took manual control

  toggleWrap.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    userInteracted = true; // Mark that user explicitly clicked the control

    if (video.paused) {
      video.play().catch(() => {}); // an interrupted play is not an error
    } else {
      video.pause();
    }
  });

  // 5. Attempt Autoplay
  setTimeout(() => {
    // If the user already clicked the button before this timeout finished,
    // OR if the video is already successfully playing, do not force another play command.
    if (userInteracted || !video.paused) return;

    const playPromise = video.play();

    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          // Success! Native 'play' event listener will update the UI.
        })
        .catch((error) => {
          console.warn("Autoplay prevented, waiting for interaction.");

          const handleFallbackPlay = (e) => {
            // Prevent conflict: If the user is clicking the actual toggle button,
            // ignore this fallback so it doesn't double-fire.
            if (toggleWrap.contains(e.target)) return;

            video.play().catch(() => {}); // an interrupted play is not an error

            // Clean up listeners so this only runs once
            container.removeEventListener("touchstart", handleFallbackPlay);
            container.removeEventListener("click", handleFallbackPlay);
          };

          container.addEventListener("touchstart", handleFallbackPlay, {
            once: true,
          });
          container.addEventListener("click", handleFallbackPlay, {
            once: true,
          });
        });
    }
  }, 100);
}

// -----------------------------------------------------------------------------
// initStartVideoControl(container)
// -----------------------------------------------------------------------------
// Same play/pause + autoplay-with-fallback logic as initMainHeroVideoControl,
// but targeted at the "start" section video (the second hero further down
// the page). The two functions are intentionally kept separate so each can
// be tuned independently if needed — they use different markup attributes:
//   [data-start-el="video"] > video       the video element.
//   [data-start-el="control-btn"]         the toggle wrapper.
// If both videos should ever behave identically, this can be refactored into
// a single function that takes a selector prefix.
function initStartVideoControl(container) {
  // v1.3.2: the attribute may sit on a wrapper or on the <video> itself
  const video = container.querySelector("[data-start-el='video'] video, video[data-start-el='video']");
  // Listening on the wrapper is safer to catch all clicks inside the button area
  const toggleWrap = container.querySelector("[data-start-el='control-btn']");
  if (!video || !toggleWrap) return;

  const playIcon = toggleWrap.querySelector(".button_toggle_play");
  const pauseIcon = toggleWrap.querySelector(".button_toggle_pause");

  // 1. Helper to sync UI perfectly with the video's TRUE state
  const updateUI = () => {
    if (!playIcon || !pauseIcon) return;

    if (video.paused) {
      // Video is paused: Show Play, hide Pause
      playIcon.style.opacity = "1";
      pauseIcon.style.opacity = "0";
    } else {
      // Video is playing: Hide Play, show Pause
      playIcon.style.opacity = "0";
      pauseIcon.style.opacity = "1";
    }
  };

  // 2. Sync immediately on load to prevent initial desync
  updateUI();

  // 3. Listen to native events (this guarantees UI is always correct)
  video.addEventListener("play", updateUI);
  video.addEventListener("pause", updateUI);

  // 4. Handle custom Play/Pause button click
  let userInteracted = false; // Flag to track if user took manual control

  toggleWrap.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation();
    userInteracted = true; // Mark that user explicitly clicked the control

    if (video.paused) {
      video.play().catch(() => {}); // an interrupted play is not an error
    } else {
      video.pause();
    }
  });

  // 5. Attempt Autoplay once the section is near the viewport (v1.3.0: the
  // video tag has preload="none", so nothing downloads before this point)
  whenNear(video, () => setTimeout(() => {
    // If the user already clicked the button before this timeout finished,
    // OR if the video is already successfully playing, do not force another play command.
    if (userInteracted || !video.paused) return;

    const playPromise = video.play();

    if (playPromise !== undefined) {
      playPromise
        .then(() => {
          // Success! Native 'play' event listener will update the UI.
        })
        .catch((error) => {
          console.warn("Autoplay prevented, waiting for interaction.");

          const handleFallbackPlay = (e) => {
            // Prevent conflict: If the user is clicking the actual toggle button,
            // ignore this fallback so it doesn't double-fire.
            if (toggleWrap.contains(e.target)) return;

            video.play().catch(() => {}); // an interrupted play is not an error

            // Clean up listeners so this only runs once
            container.removeEventListener("touchstart", handleFallbackPlay);
            container.removeEventListener("click", handleFallbackPlay);
          };

          container.addEventListener("touchstart", handleFallbackPlay, {
            once: true,
          });
          container.addEventListener("click", handleFallbackPlay, {
            once: true,
          });
        });
    }
  }, 100));
}

// -----------------------------------------
// HERO PREPARATION HELPERS
// -----------------------------------------
//
// The hero video starts the page scaled UP and centered, then scrolls down
// into its natural 1:1 size as the user scrolls (see initHeroAnimation
// further below). To avoid a visible "pop" on page load, the scaling has to
// be applied BEFORE the page becomes visible — that's what prepareHeroScale
// does (called from initBeforeEnterFunctions).
//
// The four helpers below compute the right scale + Y offset to make the hero
// behave like `background-size: cover`, then build the CSS matrix() value:
//   getCoverScale(el)   how much to scale so the element covers the viewport.
//                       The multipliers (1.6 on mobile, 1.3 on desktop) are
//                       tuned by eye — change these if the scaled hero looks
//                       too small or too large at any breakpoint.
//   getHeroMatrixY(el)  the vertical offset to keep the scaled hero centered.
//                       Tweak the formula here if the hero starts too high or
//                       too low on first paint.
//   getHeroMatrix(...)  formats the scale + Y into a CSS matrix() transform.
//   prepareHeroScale()  applies the initial transform + opacity to the hero
//                       container BEFORE it becomes visible.
function getCoverScale(el) {
  if (!el) return 1;

  const w = el.offsetWidth || window.innerWidth;
  const h = el.offsetHeight || window.innerHeight;

  const scaleX = window.innerWidth / w;
  const scaleY = window.innerHeight / h;

  if (w <= 767) {
    return Math.max(scaleX, scaleY) * 1.6;
  } else if (w >= 768 && w <= 2000) {
    return Math.max(scaleX, scaleY) * 1.3;
  } else {
    return Math.max(scaleX, scaleY) * 1.6;
  }
}

/* Optional: change this formula if you want a different starting Y offset */
function getHeroMatrixY(el) {
  if (!el) return 0;

  const scale = getCoverScale(el);
  const h = el.offsetHeight || window.innerHeight;

  // This compensates for visual center shift when scaled.
  // Positive value moves the hero down.
  return (h * scale - h) / 2;
}

function getHeroMatrix(el, scale, y) {
  return `matrix(${scale}, 0, 0, ${scale}, 0, ${y})`;
}

/* Pre-scales the hero BEFORE the page becomes visible */
function prepareHeroScale(container) {
  const scaleContainer = container.querySelector(".main_hero_scale_container");
  const heroSection = container.querySelector(".main_hero_section");
  const introSection = container.querySelector(".main_hero_intro");

  if (!scaleContainer || !heroSection || !introSection) return;

  const startScale = getCoverScale(scaleContainer);
  const startY = getHeroMatrixY(scaleContainer);

  gsap.set(scaleContainer, {
    transform: getHeroMatrix(scaleContainer, startScale, startY),
    transformOrigin: "50% 100%",
  });

  gsap.set(heroSection, { opacity: 1, filter: "blur(0px)" });
  gsap.set(introSection, { opacity: 0 });
}

/* ─────────────────────────────────────────
                Hero Animation
   ───────────────────────────────────────── */
// -----------------------------------------------------------------------------
// initHeroAnimation(container)
// -----------------------------------------------------------------------------
// The main hero scroll animation on the homepage. As the user scrolls down
// the page, this scrubs through a GSAP timeline that:
//   1. Fades + blurs out the hero foreground content.
//   2. Collapses the blur layer's height to 0.
//   3. Scales the hero video from "cover" size back down to its natural 1:1
//      (using the matrix computed by the hero preparation helpers above).
//   4. Fades the CTA button group out at 20% into the scale.
//   5. Fades the intro section in at the 50% mark of the scrub.
// When the timeline completes it triggers initStartAnimation() to wire up
// the second hero section below.
//
// MARKUP CONTRACT (Webflow class names):
//   .main_hero_wrap                  ScrollTrigger anchor.
//   .main_hero_scale_container       element that gets scaled / matrix-transformed.
//   .main_hero_section               foreground that fades+blurs out.
//   .main_hero_intro                 intro that fades in.
//   .main_hero_blur_wrap             blur layer that collapses.
//   .main_hero_btn_wrap              CTA button group that fades out.
//
// TUNING:
//   scrub: 1.2          how much "smoothing" the scrub has (lower = snappier).
//   duration: 0.7       proportional speed of the scale phase (relative to scrub).
//   "power2.in/inOut"   easing per phase — swap for any GSAP ease.
function initHeroAnimation(container) {
  const section = container.querySelector(".main_hero_wrap");
  const scaleContainer = container.querySelector(".main_hero_scale_container");
  const heroSection = container.querySelector(".main_hero_section");
  const introSection = container.querySelector(".main_hero_intro");
  const blur = container.querySelector(".main_hero_blur_wrap");
  const buttonWrap = container.querySelector(".main_hero_btn_wrap");

  if (!section || !scaleContainer || !heroSection || !introSection) return;

  gsap.registerPlugin(ScrollTrigger);

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: section,
      start: "top 0%",
      end: "bottom bottom",
      scrub: 1.2,
      invalidateOnRefresh: true,
    },
    onComplete: () => {
      ScrollTrigger.refresh();
      initStartAnimation(container);
    },
  });

  tl.to(
    heroSection,
    {
      opacity: 0,
      filter: "blur(12px)",
      ease: "power2.in",
      duration: 0.075,
    },
    0
  );

  if (blur) {
    // same timing and easing as the text fade above, so the blur and the text
    // leave and come back together (v1.1.1)
    tl.to(blur, { height: 0, ease: "power2.in", duration: 0.075 }, 0);
  }

  tl.fromTo(
    scaleContainer,
    {
      transform: () => {
        const startScale = getCoverScale(scaleContainer);
        const startY = getHeroMatrixY(scaleContainer);

        return getHeroMatrix(scaleContainer, startScale, startY);
      },
    },
    {
      transform: "matrix(1, 0, 0, 1, 0, 0)",
      ease: "power2.inOut",
      duration: 0.7,
    },
    0
  ).to(
    buttonWrap,
    {
      opacity: 0,
      duration: 0.2,
    },
    "<+=20%"
  );

  tl.to(
    introSection,
    {
      opacity: 1,
      ease: "power2.inOut",
      duration: 0.3,
    },
    0.5
  );

  return () => {
    gsap.set([scaleContainer, heroSection, introSection, blur], {
      clearProps: "all",
    });
  };
}

/* ─────────────────────────────────────────
                Start Animation
   ───────────────────────────────────────── */
//  This function is called after the hero animation completed to fix the issue on load when the hero animation scaling
// -----------------------------------------------------------------------------
// initStartAnimation(container)
// -----------------------------------------------------------------------------
// Sister to initHeroAnimation, but for the SECOND hero section ("start"
// section, lower on the page). Triggered automatically by initHeroAnimation's
// onComplete so the ScrollTrigger only registers once the main hero is done
// (avoiding measurement bugs from the first hero's transform).
//
// Same scrub-scale-fade pattern as the main hero, but uses gsap.matchMedia
// so the trigger start point can differ between mobile (top top+=15%) and
// desktop (top top-=10%). Reduced-motion users get no animation.
//
// MARKUP CONTRACT:
//   .start_wrap                ScrollTrigger anchor.
//   .start_scale_container     element that gets scaled.
//   .start_section             foreground that fades+blurs out.
//   .start_intro               intro that fades in.
//   .start_blur_wrap           blur layer that collapses.
//   .start_btn_wrap            CTA button group that fades out.
//
// TUNING:
//   breakPoint: 768            mobile/desktop split.
//   start "top top+=15%"       trigger start on mobile.
//   start "top top-=10%"       trigger start on desktop.
function initStartAnimation(container) {
  const section = container.querySelector(".start_wrap");
  const scaleContainer = container.querySelector(".start_scale_container");
  const heroSection = container.querySelector(".start_section");
  const introSection = container.querySelector(".start_intro");
  const blur = container.querySelector(".start_blur_wrap");
  const buttonWrap = container.querySelector(".start_btn_wrap");
  const breakPoint = 768;

  // Early return if missing elements
  if (!section || !scaleContainer || !heroSection || !introSection) return;
  // set up once: the main hero calls this every time its timeline completes
  if (section.dataset.startInit) return;
  section.dataset.startInit = "1";

  gsap.registerPlugin(ScrollTrigger);

  let mm = gsap.matchMedia();

  // Run only between 768px and 2000px
  mm.add(
    {
      // set up any number of arbitrarily-named conditions. The function below will be called when ANY of them match.
      isDesktop: `(min-width: ${breakPoint}px)`,
      isMobile: `(max-width: ${breakPoint - 1}px)`,
      reduceMotion: "(prefers-reduced-motion: reduce)",
    },
    (context) => {
      // context.conditions has a boolean property for each condition defined above indicating if it's matched or not.
      let { isDesktop, isMobile, reduceMotion } = context.conditions;
      const startScale = getCoverScale(scaleContainer);
      /* — Initial states — */
      gsap.set(scaleContainer, {
        scale: startScale,
        transformOrigin: "50% 50%",
      });

      gsap.set(heroSection, { opacity: 1, filter: "blur(0px)" });
      gsap.set(introSection, { opacity: 0 });

      ScrollTrigger.refresh();
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: isDesktop ? "top top-=10%" : "top top+=15%",
          end: "bottom bottom",
          scrub: 1.2,
          // markers: true,
          invalidateOnRefresh: true,
        },
      });

      /* ── Phase 1 (0–70%): Blur + fade out hero, scale down ── */
      tl.to(
        heroSection,
        {
          opacity: 0,
          filter: "blur(12px)",
          ease: "power2.in",
          duration: 0.075, // fades away fast on scroll start
        },
        0
      );

      if (blur) {
        // same timing and easing as the text fade above (v1.1.1)
        tl.to(blur, { height: 0, ease: "power2.in", duration: 0.075 }, 0);
      }

      tl.fromTo(
        scaleContainer,
        {
          scale: () => getCoverScale(scaleContainer),
        },
        {
          scale: 1,
          ease: "power2.inOut",
          duration: 0.9,
        },
        0
      ).to(
        buttonWrap,
        {
          opacity: 0,
          duration: 0.2,
        },
        "<"
      );

      /* ── Phase 2 (0.5–0.75%): Fade in intro — overlaps scale ── */
      tl.to(
        introSection,
        {
          opacity: 1,
          ease: "power2.inOut",
          duration: 0.3,
        },
        0.5
      );

      return () => {
        gsap.set([scaleContainer, heroSection, introSection, blur], {
          clearProps: "all",
        });
      };
    }
  );
}

/* ─────────────────────────────────────────
                Video Animation
   ───────────────────────────────────────── */
// -----------------------------------------------------------------------------
// initVideoAnimation(container)
// -----------------------------------------------------------------------------
// Generic "play video when it appears" handler. Used for inline videos
// scattered through the site (case studies, feature highlights, etc.) that
// should NOT autoplay on page load but should start when scrolled into view
// or hovered.
//
// MARKUP CONTRACT:
//   [data-video-anim-trigger]                       wraps each video tile.
//   [data-video-animation="loop|scroll|scroll-hover"]   set on the <video>
//                                                   element itself; picks
//                                                   the behaviour:
//     "loop"          starts immediately and loops forever (background videos).
//     "scroll"        plays ONCE when the tile enters the viewport (top 80%).
//     "scroll-hover"  same as "scroll" + also restarts on mouseenter.
//
// All variants reset currentTime to 0 before playing so the video always
// starts from frame 0, no matter how the page was navigated to.
function initVideoAnimation(container) {
  const processItems = container.querySelectorAll("[data-video-anim-trigger]");
  if (!processItems.length) return; // Early return if no video items found

  gsap.registerPlugin(ScrollTrigger);

  processItems.forEach((item) => {
    const video = item.querySelector("[data-video-animation]");
    if (!video) return;

    const animType = video.getAttribute("data-video-animation");
    let isPlaying = false;

    const playVideoOnce = () => {
      if (!isPlaying) {
        isPlaying = true;
        video.currentTime = 0;
        video.play().catch(() => {}); // an interrupted play is not an error
      }
    };

    video.addEventListener("ended", () => {
      isPlaying = false;
    });

    if (animType === "loop") {
      // v1.3.0: play only while on screen (the tag has preload="none", so the
      // file is fetched the first time it scrolls into view)
      video.loop = true;
      ScrollTrigger.create({
        trigger: item,
        start: "top bottom",
        end: "bottom top",
        onToggle: (self) => {
          if (self.isActive) video.play().catch(() => {}); // an interrupted play is not an error
          else video.pause();
        },
      });
    }

    if (animType === "scroll-hover") {
      item.addEventListener("mouseenter", playVideoOnce);

      ScrollTrigger.create({
        trigger: item,
        start: "top 80%",
        delay: 0.3,
        once: true,
        onEnter: playVideoOnce,
      });
    }

    if (animType === "scroll") {
      ScrollTrigger.create({
        trigger: item,
        start: "top 80%",
        once: true,
        delay: 0.3,
        onEnter: playVideoOnce,
      });
    }
  });
}

/* ─────────────────────────────────────────
                Telephone Validation
   ───────────────────────────────────────── */
function initTelephoneValidation(container) {
  // v1.4.3: skip HubSpot forms (they validate their own fields and have no
  // data-input-form error element), and skip quietly when a field has none
  const telInputs = [...container.querySelectorAll('input[type="tel"]')].filter(
    (i) => !i.closest(".hsfc-Form, ._wf-hs_form") && i.nextElementSibling && i.nextElementSibling.getAttribute("data-input-form") === "error-msg"
  );
  if (!telInputs.length) return; // Early return if no telephone fields

  telInputs.forEach((telInput) => {
    const errorMsgElement = telInput.nextElementSibling;

    if (
      !errorMsgElement ||
      errorMsgElement.getAttribute("data-input-form") !== "error-msg"
    ) {
      console.error(
        "Could not find the error message element for a telephone input.",
        telInput
      );
      return;
    }

    telInput.addEventListener("input", function (event) {
      const originalValue = this.value;
      // Remove any character that is not a digit, except for a leading '+'
      let sanitizedValue = originalValue.replace(/[^\d+]/g, "");

      // Ensure '+' only appears at the beginning
      if (sanitizedValue.lastIndexOf("+") > 0) {
        sanitizedValue = "+" + sanitizedValue.replace(/\+/g, "");
      }

      // If the first character is not a digit or a plus, remove it
      if (sanitizedValue.length > 0 && !/^[+\d]/.test(sanitizedValue)) {
        sanitizedValue = sanitizedValue.substring(1);
      }

      // Update the input's value only if it changed
      if (originalValue !== sanitizedValue) {
        this.value = sanitizedValue;
      }

      // Simple validation check for the error message
      if (originalValue.length > 0 && !/^\+?\d+$/.test(originalValue)) {
        showError("Only numbers and a leading + are allowed.", errorMsgElement);
      } else {
        hideError(errorMsgElement);
      }
    });

    // Helper functions to show/hide errors
    function showError(message, element) {
      element.textContent = message;
      element.style.display = "block";
    }

    function hideError(element) {
      element.style.display = "none";
    }
  });
}

/* ─────────────────────────────────────────
                Email Validation
   ───────────────────────────────────────── */
function initEmailValidation(container) {
  // v1.4.3: same as the phone check: no HubSpot forms, no fields without an error element
  const emailInputs = [...container.querySelectorAll('input[type="email"]')].filter(
    (i) => !i.closest(".hsfc-Form, ._wf-hs_form") && i.nextElementSibling && i.nextElementSibling.getAttribute("data-input-form") === "error-msg"
  );
  if (!emailInputs.length) return; // Early return if no email fields

  // Loop through each email input field found
  emailInputs.forEach((emailInput) => {
    // Find the sibling element for the error message
    const errorMsgElement = emailInput.nextElementSibling;

    if (
      !errorMsgElement ||
      errorMsgElement.getAttribute("data-input-form") !== "error-msg"
    ) {
      console.error(
        "Could not find the error message element for an email input.",
        emailInput
      );
      return; // Skip this field if no error message element is found
    }

    emailInput.addEventListener("blur", function () {
      const email = this.value.trim();
      const emailParts = email.split("@");

      if (emailParts.length === 2 && emailParts[1].length > 0) {
        const domain = emailParts[1];
        validateDomain(domain, errorMsgElement);
      } else if (email.length > 0) {
        showError("Please enter a valid email address.", errorMsgElement);
      } else {
        hideError(errorMsgElement); // Hide error if the field is empty
      }
    });
  });

  async function validateDomain(domain, errorElement) {
    try {
      // Show a loading/checking message for better UX
      showError("Verifying domain...", errorElement);

      const response = await fetch(
        `https://dns.google/resolve?name=${domain}&type=MX`
      );
      const data = await response.json();

      // Check for a valid response and if an "Answer" section with records exists
      if (response.ok && data.Answer && data.Answer.length > 0) {
        hideError(errorElement); // Domain is valid
      } else {
        showError(
          "The email domain appears to be invalid or non-existent.",
          errorElement
        );
      }
    } catch (error) {
      console.error("Error during domain validation:", error);
      // Optional: Show an error if the API is unreachable
      showError(
        "Validation failed. Please check your connection.",
        errorElement
      );
    }
  }

  function showError(message, element) {
    element.textContent = message;
    element.style.display = "block";
  }

  function hideError(element) {
    element.style.display = "none";
  }
}

/* ─────────────────────────────────────────
                Line Animation
   ───────────────────────────────────────── */
function initLineAnimation(container) {
  const lines = container.querySelectorAll("[data-element='horizontal-line']");
  if (!lines.length) return; // Early return if no lines found

  lines.forEach((line) => {
    gsap.timeline({
      scrollTrigger: {
        trigger: line,
        start: "top 90%",
      },
    });

    gsap.from(line, {
      transform: "scaleX(0%)",
      ease: "osmo",
      duration: 2,
    });
  });
}

/* ─────────────────────────────────────────
                Split Text Animation
   ───────────────────────────────────────── */
function initSplitTextAnimation(container) {
  const targets = container.querySelectorAll(
    '[data-text-animation="split-text"]'
  );
  if (!targets.length) return; // Early return if no split text elements

  gsap.registerPlugin(SplitText, ScrollTrigger);

  // Resolve brand color
  const brandColor = getComputedStyle(document.documentElement)
    .getPropertyValue("--swatch--brand-500")
    .trim();

  targets.forEach(function (target) {
    whenNear(target, setupSplit);
  });

  function setupSplit(el) {
    // v1.6.0: read colours once (base + each <strong>) before splitting, and set
    // the starting colours directly instead of one gsap.set() per character
    const baseColor = getComputedStyle(el).color;
    const strongColors = new Map();
    el.querySelectorAll("strong").forEach(function (s) {
      strongColors.set(s, getComputedStyle(s).color);
    });
    const fromOf = {};
    function from(color) {
      return fromOf[color] || (fromOf[color] = gsap.utils.interpolate("rgba(0,0,0,0)", color, 0.2));
    }

    // Split text
    const split = new SplitText(el, {
      type: "chars, words",
      aria: "auto",
    });

    // Final colours, and 20% opacity starting colours set inline
    const toColors = split.chars.map(function (char) {
      const strongEl = char.closest("strong") || char.querySelector("strong");
      const color = (strongEl && strongColors.get(strongEl)) || (strongEl ? getComputedStyle(strongEl).color : baseColor);
      char.style.color = from(color);
      return color;
    });

    // Animate keyframes (GSAP automatically distributes array objects equally)
    gsap.to(split.chars, {
      ease: "none",
      stagger: 0.05,
      keyframes: [
        { color: brandColor }, // Automatically 50%
        {
          color: function (i) {
            return toColors[i];
          },
        }, // Automatically 100%
      ],
      scrollTrigger: {
        trigger: el,
        start: "top 80%",
        end: "bottom 60%",
        scrub: 0.6,
      },
    });
  }
}

/* ─────────────────────────────────────────
                Scroll Direction Detect
   ───────────────────────────────────────── */
function initDetectScrollingDirection(container) {
  const scrollStoppedEls = container.querySelectorAll(
    "[data-scrolling-stopped]"
  );
  const scrollDirEls = container.querySelectorAll("[data-scrolling-direction]");
  const scrollStartedEls = container.querySelectorAll(
    "[data-scrolling-started]"
  );

  // Early return if NO elements exist that rely on these scroll direction attributes
  if (
    !scrollStoppedEls.length &&
    !scrollDirEls.length &&
    !scrollStartedEls.length
  )
    return;

  // Optional: Initialize the stopped state to 'true' on page load
  scrollStoppedEls.forEach((el) =>
    el.setAttribute("data-scrolling-stopped", "true")
  );

  let lastScrollTop = 0;
  let scrollTimeout; // Variable to hold the timer
  let isScrolling = false; // Flag to prevent excessive DOM updates

  const threshold = 10; // Minimal scroll distance to switch to up/down
  const thresholdTop = 50; // Minimal scroll distance from top of window to start
  const scrollStopDelay = 150; // Time in ms to wait before assuming scroll has stopped

  window.addEventListener("scroll", () => {
    const nowScrollTop = window.scrollY;

    // ==========================================
    // 1. SCROLL STOP/START LOGIC
    // ==========================================

    // If we weren't scrolling, set the attribute to false (scrolling is active)
    if (!isScrolling) {
      isScrolling = true;
      // Use container to re-query dynamically just in case new elements are added
      container
        .querySelectorAll("[data-scrolling-stopped]")
        .forEach((el) => el.setAttribute("data-scrolling-stopped", "false"));
    }

    // Clear the timeout on every scroll event
    clearTimeout(scrollTimeout);

    // Set a timer. If it isn't cleared by another scroll event within 150ms,
    // it will run and set the stopped attribute to true.
    scrollTimeout = setTimeout(() => {
      isScrolling = false;
      container
        .querySelectorAll("[data-scrolling-stopped]")
        .forEach((el) => el.setAttribute("data-scrolling-stopped", "true"));
    }, scrollStopDelay);

    // ==========================================
    // 2. SCROLL DIRECTION & TOP THRESHOLD LOGIC
    // ==========================================

    if (Math.abs(lastScrollTop - nowScrollTop) >= threshold) {
      // Update Scroll Direction
      const direction = nowScrollTop > lastScrollTop ? "down" : "up";
      container
        .querySelectorAll("[data-scrolling-direction]")
        .forEach((el) =>
          el.setAttribute("data-scrolling-direction", direction)
        );

      // Update Scroll Started
      const started = nowScrollTop > thresholdTop;
      container
        .querySelectorAll("[data-scrolling-started]")
        .forEach((el) =>
          el.setAttribute("data-scrolling-started", started ? "true" : "false")
        );

      lastScrollTop = nowScrollTop;
    }
  });
}

/* ─────────────────────────────────────────
                Areas Swiper Animation
   ───────────────────────────────────────── */
const initAreasSwiper = (container) => {
  const selector = container.querySelector(".areas_wrap .areas_slider");
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "areas_item_wrap",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    grabCursor: true,
    loop: false,

    navigation: {
      nextEl:
        '.areas_footer .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.areas_footer .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
};

function initStickySteps(container) {
  const groups = container.querySelectorAll("[data-sticky-steps-init]");
  if (!groups.length) return;

  // Make sure ScrollTrigger is registered
  gsap.registerPlugin(ScrollTrigger);

  groups.forEach((group) => {
    const items = [...group.querySelectorAll("[data-sticky-steps-item]")];
    if (!items.length) return;

    function updateSteps() {
      const viewportCenter = window.innerHeight / 2;

      let closestIndex = 0;
      let closestDistance = Infinity;

      items.forEach((item, index) => {
        const anchor = item.querySelector("[data-sticky-steps-anchor]");
        if (!anchor) return;

        const rect = anchor.getBoundingClientRect();
        const anchorCenter = rect.top + rect.height / 2;
        const distance = Math.abs(viewportCenter - anchorCenter);

        if (distance < closestDistance) {
          closestDistance = distance;
          closestIndex = index;
        }
      });

      items.forEach((item, index) => {
        let status = "active";

        if (index < closestIndex) status = "before";
        if (index > closestIndex) status = "after";

        // Only update the DOM if the attribute actually changed (improves performance)
        if (item.getAttribute("data-sticky-steps-item-status") !== status) {
          item.setAttribute("data-sticky-steps-item-status", status);
        }
      });
    }

    // Run once on initial load to set the correct starting states
    requestAnimationFrame(updateSteps);

    // Tie the logic to ScrollTrigger instead of the window
    ScrollTrigger.create({
      trigger: group,
      start: "top 100%", // Start calculating when the group enters the bottom of the screen
      end: "bottom 0%", // Stop calculating when the group leaves the top of the screen
      onUpdate: updateSteps, // Runs on scroll (but ONLY when visible)
      onRefresh: updateSteps, // Runs automatically on browser resize
    });
  });
}

function initDraggableMarquee(container) {
  const wrappers = container.querySelectorAll("[data-draggable-marquee-init]");

  const getNumberAttr = (el, name, fallback) => {
    const value = parseFloat(el.getAttribute(name));
    return Number.isFinite(value) ? value : fallback;
  };

  wrappers.forEach((wrapper) => {
    if (wrapper.getAttribute("data-draggable-marquee-init") === "initialized")
      return;

    const collection = wrapper.querySelector(
      "[data-draggable-marquee-collection]"
    );
    const list = wrapper.querySelector("[data-draggable-marquee-list]");
    if (!collection || !list) return;

    const duration = getNumberAttr(wrapper, "data-duration", 20);
    const multiplier = getNumberAttr(wrapper, "data-multiplier", 40);
    const sensitivity = getNumberAttr(wrapper, "data-sensitivity", 0.01);

    // Prevent Webflow's flexbox from squishing the lists, which breaks calculations
    gsap.set(list, { flexShrink: 0 });

    const wrapperWidth = wrapper.getBoundingClientRect().width;
    // Use getBoundingClientRect for more accurate sub-pixel reading than scrollWidth
    const listWidth = list.getBoundingClientRect().width;
    if (!wrapperWidth || !listWidth) return;

    // FIX #1: Calculate clones mathematically instead of relying on DOM reflow
    // We add + 1 to ensure there is always enough trailing coverage during the wrap
    const clonesNeeded = Math.ceil(wrapperWidth / listWidth) + 1;

    for (let i = 0; i < clonesNeeded; i++) {
      const listClone = list.cloneNode(true);
      listClone.setAttribute("data-draggable-marquee-clone", "");
      listClone.setAttribute("aria-hidden", "true");
      gsap.set(listClone, { flexShrink: 0 }); // Prevent clone squishing
      collection.appendChild(listClone);
    }

    const wrapX = gsap.utils.wrap(-listWidth, 0);

    gsap.set(collection, { x: 0 });

    const marqueeLoop = gsap.to(collection, {
      x: -listWidth,
      duration,
      ease: "none",
      repeat: -1,
      onReverseComplete: () => marqueeLoop.progress(1),
      modifiers: {
        x: (x) => wrapX(parseFloat(x)) + "px",
      },
    });

    // Direction can be used for css + set initial direction on load
    const initialDirectionAttr = (
      wrapper.getAttribute("data-direction") || "left"
    ).toLowerCase();
    const baseDirection = initialDirectionAttr === "right" ? -1 : 1;

    const timeScale = { value: 1 };

    timeScale.value = baseDirection;
    wrapper.setAttribute(
      "data-direction",
      baseDirection < 0 ? "right" : "left"
    );

    if (baseDirection < 0) marqueeLoop.progress(1);

    function applyTimeScale() {
      marqueeLoop.timeScale(timeScale.value);
      wrapper.setAttribute(
        "data-direction",
        timeScale.value < 0 ? "right" : "left"
      );
    }

    applyTimeScale();

    // FIX #2: Apply default grab cursor
    wrapper.style.cursor = "grab";

    // Drag observer
    const marqueeObserver = Observer.create({
      target: wrapper,
      type: "pointer,touch",
      preventDefault: true,
      debounce: false,
      // Update Cursor on drag start/end
      onPress: () => {
        wrapper.style.cursor = "grabbing";
      },
      onRelease: () => {
        wrapper.style.cursor = "grab";
      },
      onChangeX: (observerEvent) => {
        let velocityTimeScale = observerEvent.velocityX * -sensitivity;
        velocityTimeScale = gsap.utils.clamp(
          -multiplier,
          multiplier,
          velocityTimeScale
        );

        gsap.killTweensOf(timeScale);

        const restingDirection = velocityTimeScale < 0 ? -1 : 1;

        gsap
          .timeline({ onUpdate: applyTimeScale })
          .to(timeScale, {
            value: velocityTimeScale,
            duration: 0.1,
            overwrite: true,
          })
          .to(timeScale, { value: restingDirection, duration: 1.0 });
      },
    });

    // Pause marquee when scrolled out of view
    ScrollTrigger.create({
      trigger: wrapper,
      start: "top bottom",
      end: "bottom top",
      onEnter: () => {
        marqueeLoop.resume();
        applyTimeScale();
        marqueeObserver.enable();
      },
      onEnterBack: () => {
        marqueeLoop.resume();
        applyTimeScale();
        marqueeObserver.enable();
      },
      onLeave: () => {
        marqueeLoop.pause();
        marqueeObserver.disable();
      },
      onLeaveBack: () => {
        marqueeLoop.pause();
        marqueeObserver.disable();
      },
    });

    wrapper.setAttribute("data-draggable-marquee-init", "initialized");
  });
}

const initFaqOpenFirstItem = (container) => {
  // Target the first details element within the FAQ component
  const item = container.querySelector(".faq_item");
  if (!item) return;
  item.setAttribute("open", " ");
};

const iniDynamicYear = (container) => {
  const elements = container.querySelectorAll("[data-dynamic-year]");
  if (!elements.length) return;

  elements.forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
};

const initCaseSwiper = (container) => {
  const selector = container.querySelector(".case_wrap .case_list_wrap");
  if (!selector) return;

  // selectors.forEach((selector) => {
  new Swiper(selector, {
    slideClass: "case_item",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    spaceBetween: 0,

    grabCursor: true,
    loop: false,

    navigation: {
      nextEl:
        '.case_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.case_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
  // });
};

const initTestimonialSwiper = (container) => {
  const selector = container.querySelector(
    ".testimonial_wrap .testimonial_swiper"
  );
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "testimonial_slider",
    wrapperClass: "swiper-wrapper",

    slidesPerView: 1,
    spaceBetween: 0,
    loop: false,
    grabCursor: true,

    effect: "creative",
    creativeEffect: {
      prev: {
        shadow: true,
        translate: ["-140%", 0, -500],
      },
      next: {
        shadow: true,
        translate: ["140%", 0, -500],
      },
    },

    navigation: {
      nextEl:
        '.testimonial_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.testimonial_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
};

function initFilterBasic(container) {
  const groups = container.querySelectorAll("[data-filter-group]");
  if (!groups.length) return;

  groups.forEach((group) => {
    const buttons = group.querySelectorAll("[data-filter-target]");
    const items = group.querySelectorAll("[data-filter-name]");
    const emptyEl = group.querySelector("[data-filter-empty]");
    const transitionDelay = 300;

    const updateStatus = (element, shouldBeActive) => {
      element.setAttribute(
        "data-filter-status",
        shouldBeActive ? "active" : "not-active"
      );
      element.setAttribute("aria-hidden", shouldBeActive ? "false" : "true");
    };

    // Show/hide the empty state based on whether any item is active
    const updateEmptyState = () => {
      if (!emptyEl) return;
      const hasMatch = [...items].some(
        (el) => el.getAttribute("data-filter-status") === "active"
      );
      emptyEl.setAttribute(
        "data-filter-empty",
        hasMatch ? "hidden" : "visible"
      );
    };

    const handleFilter = (target) => {
      items.forEach((item) => {
        const shouldBeActive =
          target === "all" || item.getAttribute("data-filter-name") === target;
        const currentStatus = item.getAttribute("data-filter-status");

        if (currentStatus === "active") {
          item.setAttribute("data-filter-status", "transition-out");
          setTimeout(() => updateStatus(item, shouldBeActive), transitionDelay);
        } else {
          setTimeout(() => updateStatus(item, shouldBeActive), transitionDelay);
        }
      });

      buttons.forEach((button) => {
        const isActive = button.getAttribute("data-filter-target") === target;
        button.setAttribute(
          "data-filter-status",
          isActive ? "active" : "not-active"
        );
        button.setAttribute("aria-pressed", isActive ? "true" : "false");
      });

      // Check after items have finished transitioning
      setTimeout(updateEmptyState, transitionDelay);
    };

    buttons.forEach((button) => {
      button.addEventListener("click", () => {
        const target = button.getAttribute("data-filter-target");
        if (button.getAttribute("data-filter-status") === "active") return;
        handleFilter(target);
      });
    });
  });
}

// const initStoriesDialog = (container) => {
//   const section = container.querySelector(".stories_wrap");
//   // if (!section) return; // Un-comment if you use this check in your actual code
//   const items = container.querySelectorAll("[data-stories-item]");
//   if (!items.length) return;

//   items.forEach((item) => {
//     const dialogEl = item.querySelector("[data-modal-stories='dialog']");
//     if (!dialogEl) return;

//     const openDialog = item.querySelector("[data-modal-stories='open-dialog']");
//     const closeDialog = item.querySelector(
//       "[data-modal-stories='close-dialog']"
//     );

//     // 1. Get the hash/slug from your existing anchor tag
//     const slugLink = item.querySelector("[data-modal-stories='slug-link']");
//     const hash = slugLink ? slugLink.getAttribute("href") : null; // Output: "#hp"

//     // Helper function to remove hash from URL cleanly
//     const clearUrlHash = () => {
//       if (window.location.hash === hash) {
//         // Removes hash without reloading or jumping the page
//         history.pushState(
//           null,
//           "",
//           window.location.pathname + window.location.search
//         );
//       }
//     };

//     if (openDialog) {
//       openDialog.addEventListener("click", () => {
//         dialogEl.showModal();
//         // 2. Update the URL when opened
//         if (hash) history.pushState(null, "", hash);
//       });
//     }

//     if (closeDialog) {
//       closeDialog.addEventListener("click", () => {
//         dialogEl.close();
//       });
//     }

//     // 3. Listen to the native 'close' event (handles both click-close and Escape key)
//     dialogEl.addEventListener("close", () => {
//       clearUrlHash();
//     });

//     // You can keep this, but <dialog> natively closes on Escape anyway.
//     // The native 'close' listener above will catch it!
//     container.addEventListener("keydown", (event) => {
//       if (event.key === "Escape" && dialogEl.open) {
//         dialogEl.close();
//       }
//     });

//     // 4. On page load: If the URL hash matches this item's hash, open it
//     if (hash && window.location.hash === hash) {
//       // Small timeout ensures the browser finishes rendering before popping the modal
//       setTimeout(() => {
//         dialogEl.showModal();
//       }, 0);
//     }
//   });

//   // 5. Handle browser Back/Forward buttons
//   window.addEventListener("hashchange", () => {
//     const currentHash = window.location.hash;
//     items.forEach((item) => {
//       const dialogEl = item.querySelector("[data-modal-stories='dialog']");
//       const slugLink = item.querySelector("[data-modal-stories='slug-link']");
//       const hash = slugLink ? slugLink.getAttribute("href") : null;

//       if (hash === currentHash) {
//         if (!dialogEl.open) dialogEl.showModal();
//       } else {
//         if (dialogEl.open) dialogEl.close();
//       }
//     });
//   });
// };
const initStoriesDialog = (container) => {
  const items = container.querySelectorAll("[data-stories-item]");
  if (!items.length) return;

  items.forEach((item) => {
    const dialogEl = item.querySelector("[data-modal-stories='dialog']");
    if (!dialogEl) return;

    const openDialog = item.querySelector("[data-modal-stories='open-dialog']");
    const closeDialog = item.querySelector(
      "[data-modal-stories='close-dialog']"
    );
    const slugLink = item.querySelector("a[data-stories-slug]"); // Targets the <a> tag

    // 1. Extract the hash from data-stories-slug="hp"
    let hash = null;
    if (slugLink) {
      const slug = slugLink.getAttribute("data-stories-slug");
      if (slug) hash = `#${slug}`; // Result: "#hp"
    }

    const clearUrlHash = () => {
      if (window.location.hash === hash) {
        history.pushState(
          null,
          "",
          window.location.pathname + window.location.search
        );
      }
    };

    // ==========================================
    // 2. THE <a> TAG NAV INTERCEPTOR
    // ==========================================
    if (slugLink) {
      slugLink.addEventListener(
        "click",
        (e) => {
          // Let power users open the link in a new tab
          if (
            e.button !== 0 ||
            e.ctrlKey ||
            e.metaKey ||
            e.shiftKey ||
            e.altKey
          ) {
            return;
          }

          // ONLY stop navigation because this is an actual <a> tag
          e.preventDefault();
          e.stopPropagation();
          e.stopImmediatePropagation();

          // Open popup
          if (!dialogEl.open) dialogEl.showModal();

          // Update URL to hash
          if (hash && window.location.hash !== hash) {
            history.pushState(null, "", hash);
          }
        },
        { capture: true }
      );
    }

    // ==========================================
    // 3. THE <div> FALLBACK TRIGGER
    // ==========================================
    if (openDialog) {
      openDialog.addEventListener("click", () => {
        // No need for preventDefault() here because a <div> doesn't navigate!
        if (!dialogEl.open) dialogEl.showModal();

        if (hash && window.location.hash !== hash) {
          history.pushState(null, "", hash);
        }
      });
    }

    // Close Button Click
    if (closeDialog) {
      closeDialog.addEventListener("click", () => {
        dialogEl.close();
      });
    }

    // Native Close Catch (Esc key or backdrop close)
    dialogEl.addEventListener("close", () => {
      clearUrlHash();
    });

    // 4. On Page Load
    if (hash && window.location.hash === hash) {
      setTimeout(() => {
        dialogEl.showModal();
      }, 0);
    }
  });

  // 5. Handle browser Back/Forward buttons smoothly
  window.addEventListener("hashchange", () => {
    const currentHash = window.location.hash;

    items.forEach((item) => {
      const dialogEl = item.querySelector("[data-modal-stories='dialog']");
      const slugLink = item.querySelector("a[data-stories-slug]");

      let itemHash = null;
      if (slugLink) {
        const slug = slugLink.getAttribute("data-stories-slug");
        if (slug) itemHash = `#${slug}`;
      }

      if (itemHash === currentHash) {
        if (!dialogEl.open) dialogEl.showModal();
      } else {
        if (dialogEl.open) dialogEl.close();
      }
    });
  });
};

const initMilestonesSwiper = (container) => {
  const selector = container.querySelector(".milestones_slider");
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "milestones_item",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    spaceBetween: 0,

    grabCursor: true,
    loop: false,

    navigation: {
      nextEl:
        '.milestones_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.milestones_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
};

const initPressOtherSwiper = (container) => {
  const selector = container.querySelector(".press_other_slider");
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "press_other_item",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    spaceBetween: 0,

    grabCursor: true,
    loop: false,

    navigation: {
      nextEl:
        '.press_other_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.press_other_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
};

const initEventsSwiper = (container) => {
  const selector = container.querySelector(".events_wrap .events_slider");
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "events_item",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    spaceBetween: 0,

    grabCursor: true,
    loop: false,

    navigation: {
      nextEl:
        '.events_collection_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="right"])',
      prevEl:
        '.events_collection_wrap .button_arrow_wrap:has([data-wf--icon-arrow--direction="left"])',
      disabledClass: "is-disabled",
    },
  });
};

const initGalleryEventSwiper = (container) => {
  const selector = container.querySelector(
    ".hero_events_wrap .hero_events_gallery_slider"
  );
  if (!selector) return;

  new Swiper(selector, {
    slideClass: "hero_events_gallery",
    wrapperClass: "swiper-wrapper",

    slidesPerView: "auto",
    spaceBetween: 0,

    grabCursor: true,
    // loop: true,
    autoplay: {
      delay: 3000,
    },
  });
};

const initPartnerFunc = (container) => {
  const itemsInitial = 8;
  const itemsNext = 4;
  const transitionDuration = 450;

  const wrapper = container.querySelector('[data-load-more="wrapper"]');
  if (!wrapper) return;
  const items = Array.from(wrapper.querySelectorAll('[data-load-more="item"]'));
  const loadMoreBtn = container.querySelector('[data-load-more="button"]');
  const filterBtns = Array.from(
    container.querySelectorAll("[data-filter-target]")
  );

  if (!items.length || !loadMoreBtn || !filterBtns.length) return;

  let currentVisible = itemsInitial;
  let isSearching = false;

  const hideBtn = () => {
    loadMoreBtn.style.opacity = "0";
    loadMoreBtn.style.pointerEvents = "none";
  };

  const showBtn = () => {
    loadMoreBtn.style.opacity = "1";
    loadMoreBtn.style.pointerEvents = "auto";
  };

  const setStatus = (targets, status) => {
    targets.forEach((item) => item.setAttribute("data-filter-status", status));
  };

  const getActive = () =>
    items.filter(
      (item) => item.getAttribute("data-filter-status") === "active"
    );

  setStatus(items, "not-active");

  const applyNormal = () => {
    const toShow = items.slice(0, currentVisible);
    const toHide = items.slice(currentVisible);

    setStatus(toShow, "active");
    setStatus(toHide, "transition-out");
    setTimeout(() => setStatus(toHide, "not-active"), transitionDuration);

    currentVisible >= items.length ? hideBtn() : showBtn();
  };

  const applyFilter = (category) => {
    // 1. Convert the searched category to lowercase
    const targetCategory = category.toLowerCase();

    // 2. Safely parse and check the item's categories
    const matched = items.filter((item) => {
      // Get data-filter-name, lowercase it, split by '|', and trim spaces
      const itemCategories = item.dataset.filterName
        ? item.dataset.filterName
            .toLowerCase()
            .split("|")
            .map((str) => str.trim())
        : [];

      return itemCategories.includes(targetCategory);
    });

    const unmatched = items.filter((item) => !matched.includes(item));

    setStatus(getActive(), "transition-out");

    setTimeout(() => {
      setStatus(unmatched, "not-active");
      setStatus(matched, "active");
    }, transitionDuration);

    hideBtn();
  };

  const applySearch = (matchedItems) => {
    const unmatched = items.filter((item) => !matchedItems.includes(item));

    setStatus(getActive(), "transition-out");

    setTimeout(() => {
      setStatus(unmatched, "not-active");
      setStatus(matchedItems, "active");
    }, transitionDuration);

    hideBtn();
  };

  const resetSearch = () => {
    isSearching = false;
    currentVisible = itemsInitial;

    wrapper.style.opacity = "0";
    setTimeout(() => {
      setStatus(items, "not-active");
      applyNormal();
      wrapper.style.opacity = "1";
    }, 300);
  };

  applyNormal();

  loadMoreBtn.addEventListener("click", function (e) {
    e.preventDefault();
    if (isSearching) return;

    currentVisible += itemsNext;
    applyNormal();
  });

  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (isSearching) return;

      const target = btn.dataset.filterTarget;

      filterBtns.forEach((b) => {
        b.dataset.filterStatus = "not-active";
        b.setAttribute("aria-pressed", "false");
      });
      btn.dataset.filterStatus = "active";
      btn.setAttribute("aria-pressed", "true");

      if (target === "all") {
        setStatus(getActive(), "transition-out");
        wrapper.style.opacity = "0";
        setTimeout(() => {
          currentVisible = itemsInitial;
          setStatus(items, "not-active");
          applyNormal();
          wrapper.style.opacity = "1";
        }, 300);
      } else {
        applyFilter(target);
      }
    });
  });

  if (container.querySelector("[data-live-search]")) loadLib("list").then(() => initLiveSearch({
    onSearch: (matchedItems) => {
      if (matchedItems.length === 0) return;
      isSearching = true;
      applySearch(matchedItems);
    },
    onReset: () => {
      if (!isSearching) return;
      resetSearch();
    },
  })).catch((e) => console.error("[framen] list.js", e));

  function initLiveSearch({ onSearch, onReset } = {}) {
    container.querySelectorAll("[data-live-search]").forEach(function (root) {
      const input = root.querySelector("[data-live-search-input]");
      const notFound = root.querySelector("[data-live-search-not-found]");

      const options = {
        listClass: "stories_list",
        valueNames: [
          "stories_item_text",
          "stories_item_category_text",
          "stories_categories_text",
        ],
        fuzzySearch: {
          location: 0,
          distance: 100,
          threshold: 0.3,
        },
      };

      const list = new List(root, options);

      function updateNotFound() {
        if (!notFound) return;
        const q = (input && input.value ? input.value : "").trim();
        if (list.matchingItems.length === 0 && q !== "") {
          notFound.style.display = "block";
          const p = notFound.querySelector("p");
          if (p) p.textContent = `We couldn't find a match for "${q}"`;
        } else {
          notFound.style.display = "none";
        }
      }

      function runSearch() {
        const q = (input && input.value ? input.value : "").trim();

        if (!q) {
          list.search();
          updateNotFound();
          if (onReset) onReset();

          return;
        }

        if (typeof list.fuzzySearch === "function") {
          list.fuzzySearch(q);
        } else {
          list.search(q, [
            "stories_item_text",
            "stories_item_category_text",
            "stories_categories_text",
          ]);
        }

        updateNotFound();

        const matchedEls = list.matchingItems.map((i) => i.elm);
        if (onSearch) onSearch(matchedEls);
      }

      if (input) {
        input.addEventListener("input", runSearch);
      }

      root._pageSearchList = list;
      list.search();
      updateNotFound();
    });
  }
};

const initListLoadMore = (container, config = {}) => {
  const {
    itemSelector = "[data-list-load-more='item']",
    buttonSelector = '[data-list-load-more="button"]',
    initialItems = 6,
    itemsPerLoad = 4,
    hiddenStyle = "none",
    visibleStyle = "",
  } = config;

  const items = container.querySelectorAll(itemSelector);
  const loadMoreBtnWrap = container.querySelector(buttonSelector);

  if (!items.length || !loadMoreBtnWrap) return;

  let currentlyVisible = initialItems;

  const renderItems = () => {
    items.forEach((item, index) => {
      if (index < currentlyVisible) {
        item.style.display = visibleStyle;
      } else {
        item.style.display = hiddenStyle;
      }
    });
  };

  const updateButtonVisibility = () => {
    if (currentlyVisible >= items.length) {
      loadMoreBtnWrap.style.display = hiddenStyle;
    } else {
      loadMoreBtnWrap.style.display = visibleStyle;
    }
  };

  const handleLoadMoreClick = (e) => {
    e.preventDefault();
    currentlyVisible += itemsPerLoad;
    renderItems();
    updateButtonVisibility();
  };

  renderItems();
  updateButtonVisibility();

  loadMoreBtnWrap.addEventListener("click", handleLoadMoreClick);
};

const initTOCCaseStudy = (container) => {
  const tocLinks = container.querySelectorAll(".stories_toc_text");
  const sections = container.querySelectorAll(
    ".stories-main_content_wrap > div[id]"
  );

  const removeActiveClasses = () => {
    tocLinks.forEach((link) => link.classList.remove("is-active"));
  };

  tocLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const targetId = link.textContent.trim().toLowerCase();
      const targetSection = document.getElementById(targetId);

      if (targetSection) {
        targetSection.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    });
  });

  const observerOptions = {
    root: null,
    rootMargin: "-20% 0px -70% 0px",

    threshold: 0,
  };

  const observerCallback = (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        const id = entry.target.getAttribute("id");

        removeActiveClasses();

        const activeLink = Array.from(tocLinks).find(
          (link) => link.textContent.trim().toLowerCase() === id
        );

        if (activeLink) {
          activeLink.classList.add("is-active");
        }
      }
    });
  };

  const observer = new IntersectionObserver(observerCallback, observerOptions);
  sections.forEach((section) => observer.observe(section));
};

function initBasicFilterSetupMultiMatch(container) {
  const transitionDelay = 300;

  // --- LOAD MORE CONFIGURATION ---
  const initialItemsCount = 8; // <-- The number of items to show initially
  const itemsToLoadCount = 4; // <-- The number of items to add per "Load More" click
  // -------------------------------

  const groups = [...container.querySelectorAll("[data-filter-group]")];
  if (!groups.length) return;

  groups.forEach((group) => {
    let currentLimit = initialItemsCount; // Tracks the current max allowed items
    let isInitialLoad = true; // Prevents animation delays on the first page load

    const buttons = [...group.querySelectorAll("[data-filter-target]")];
    const items = [...group.querySelectorAll("[data-filter-name]")];
    const emptyEl = group.querySelector("[data-filter-empty]");

    // Select the actual Load More button directly (instead of the wrapper)
    const loadMoreBtnEl = group.querySelector('[data-filter-btn="load-more"]');

    // Collect category names from child collect-nodes and store pipe-delimited
    items.forEach((item) => {
      const cs = item.querySelectorAll("[data-filter-name-collect]");
      if (!cs.length) return;
      const seen = new Set(),
        out = [];
      cs.forEach((c) => {
        const v = (c.getAttribute("data-filter-name-collect") || "")
          .trim()
          .toLowerCase();
        if (v && !seen.has(v)) {
          seen.add(v);
          out.push(v);
        }
      });
      if (out.length) item.setAttribute("data-filter-name", out.join("|"));
    });

    // Cache token sets, splitting on "|"
    const itemTokens = new Map();
    items.forEach((el) => {
      const tokens = (el.getAttribute("data-filter-name") || "")
        .trim()
        .toLowerCase()
        .split("|")
        .map((t) => t.trim())
        .filter(Boolean);
      itemTokens.set(el, new Set(tokens));
    });

    const setItemState = (el, on) => {
      const next = on ? "active" : "not-active";
      if (el.getAttribute("data-filter-status") !== next) {
        el.setAttribute("data-filter-status", next);
        el.setAttribute("aria-hidden", on ? "false" : "true");
      }
    };

    const setButtonState = (btn, on) => {
      const next = on ? "active" : "not-active";
      if (btn.getAttribute("data-filter-status") !== next) {
        btn.setAttribute("data-filter-status", next);
        btn.setAttribute("aria-pressed", on ? "true" : "false");
      }
    };

    // Show/hide the empty state based on whether any item is active
    const updateEmptyState = () => {
      if (!emptyEl) return;
      const hasMatch = items.some(
        (el) => el.getAttribute("data-filter-status") === "active"
      );
      emptyEl.setAttribute(
        "data-filter-empty",
        hasMatch ? "hidden" : "visible"
      );
    };

    let activeTarget = null;

    const itemMatches = (el) => {
      if (!activeTarget || activeTarget === "all") return true;
      return itemTokens.get(el).has(activeTarget);
    };

    const paint = (rawTarget) => {
      const target = (rawTarget || "").trim().toLowerCase();
      activeTarget = !target || target === "all" ? "all" : target;

      let matchCount = 0; // Tracks how many items match the current category

      items.forEach((el) => {
        if (el._ft) clearTimeout(el._ft);

        const isMatch = itemMatches(el);
        let next = false;

        // Count match and apply limits
        if (isMatch) {
          matchCount++;
          // Only flag as 'next = true' if it falls within the current Load More limit
          if (matchCount <= currentLimit) {
            next = true;
          }
        }

        const cur = el.getAttribute("data-filter-status");
        const targetStatus = next ? "active" : "not-active";

        // ANTI-FLICKER: If the item is already in the correct state, don't re-animate it.
        if (cur === targetStatus) return;

        // INSTANT LOAD: Hide excess items immediately on first load without animation
        if (isInitialLoad) {
          setItemState(el, next);
          return;
        }

        if (cur === "active" && transitionDelay > 0 && !next) {
          el.setAttribute("data-filter-status", "transition-out");
          el._ft = setTimeout(() => {
            setItemState(el, next);
            el._ft = null;
          }, transitionDelay);
        } else if (transitionDelay > 0) {
          el._ft = setTimeout(() => {
            setItemState(el, next);
            el._ft = null;
          }, transitionDelay);
        } else {
          setItemState(el, next);
        }
      });

      // BUTTON VISIBILITY: Hide the actual "Load More" button if there are no more matches to reveal
      if (loadMoreBtnEl) {
        if (matchCount > currentLimit) {
          loadMoreBtnEl.style.display = ""; // Show Button
        } else {
          loadMoreBtnEl.style.display = "none"; // Hide Button
        }
      }

      buttons.forEach((btn) => {
        const t = (btn.getAttribute("data-filter-target") || "")
          .trim()
          .toLowerCase();
        setButtonState(
          btn,
          (activeTarget === "all" && t === "all") || (t && t === activeTarget)
        );
      });

      // Check after items have finished transitioning
      setTimeout(updateEmptyState, transitionDelay);

      isInitialLoad = false; // Turn off initial load override after first paint
    };

    group.addEventListener("click", (e) => {
      const filterBtn = e.target.closest("[data-filter-target]");
      const loadMoreBtn = e.target.closest('[data-filter-btn="load-more"]');

      // 1. If a Category Filter is Clicked
      if (filterBtn && group.contains(filterBtn)) {
        currentLimit = initialItemsCount; // Reset back to initial limit
        paint(filterBtn.getAttribute("data-filter-target"));
      }
      // 2. If the 'Load More' button is Clicked
      else if (loadMoreBtn && group.contains(loadMoreBtn)) {
        currentLimit += itemsToLoadCount; // Expand the limit
        paint(activeTarget); // Repaint with the new limit
      }
    });

    // Run the script on Page Load to instantly apply limits
    paint("all");
  });
}

const startDialog = (container) => {
  const dialogEl = container.querySelector("[data-modal-start='dialog']");
  if (!dialogEl) return;

  const openDialogs = container.querySelectorAll("[data-modal-start='open']");
  const closeDialogs = container.querySelectorAll("[data-modal-start='close']");

  if (openDialogs) {
    openDialogs.forEach((openDialog) => {
      openDialog.addEventListener("click", () => {
        dialogEl.showModal();
      });
    });
  }

  if (closeDialogs) {
    closeDialogs.forEach((closeDialog) => {
      closeDialog.addEventListener("click", () => {
        dialogEl.close();
      });
    });
  }
};

const initMediaSwiper = (container) => {
  const selector = container.querySelector(".swiper.is-media");
  if (!selector) return;
  new Swiper(selector, {
    slideClass: "swiper-slide",
    wrapperClass: "swiper-wrapper",
    slidesPerView: 1,
    effect: "fade",
    fadeEffect: {
      crossFade: true,
    },

    speed: 800,
    loop: true,

    autoplay: {
      delay: 4000,

      disableOnInteraction: false,

      pauseOnMouseEnter: true,
    },

    navigation: {
      nextEl: ".p-media_button.is-next",
      prevEl: ".p-media_button.is-prev",
    },
  });
};

const initNavMenuAnim = (container) => {
  // 1. Setup MatchMedia for Mobile (65em)
  let mm = gsap.matchMedia();

  // mm.add("(max-width: 65em)", () => {
  const navMobile = container.querySelector(".nav_mobile_wrap");
  if (!navMobile) return;
  // Scoped queries using container
  const toggles = navMobile.querySelectorAll("[data-dropdown-toggle]");
  const navListItems = navMobile.querySelectorAll("[data-nav-list-item]");
  const panels = navMobile.querySelectorAll("[data-nav-content]");
  const megaNavWrap = navMobile.querySelector(".meganav_dropdown_wrap");
  const megaNavBg = navMobile.querySelector(".meganav_dropdown_bg");
  const backBtn = navMobile.querySelector("[data-mobile-back]");
  const hamburger = navMobile.querySelector(".nav_button_wrap.w-nav-button");

  let activePanel = null;
  let isAnimating = false;

  // 3. Open Panel Animation
  const openPanel = (panelName) => {
    if (isAnimating) return;
    isAnimating = true;

    const targetPanel = navMobile.querySelector(
      `[data-nav-content="${panelName}"]`
    );
    activePanel = targetPanel;

    // Get the specific fade/slide items inside the panel that is opening
    const panelFadeItems = targetPanel.querySelectorAll("[data-menu-fade]");

    // Enable pointer events on wrapper and show panel wrapper
    gsap.set(megaNavWrap, { pointerEvents: "auto" });
    gsap.set(targetPanel, { visibility: "visible", display: "flex" });

    const tl = gsap.timeline({
      onComplete: () => {
        isAnimating = false;
      },
    });

    // Fade in Mega Menu Background
    tl.to(
      megaNavBg,
      {
        opacity: 1,
        duration: 0.6,
        ease: "osmo",
      },
      0
    );

    // Slide and fade OUT the main nav list items (staggered to the left)
    tl.to(
      navListItems,
      {
        x: -20,
        opacity: 0,
        duration: 0.6,
        ease: "osmo",
        stagger: 0.05,
      },
      0
    );

    // Fade in the panel wrapper itself
    tl.fromTo(
      targetPanel,
      { opacity: 0 },
      { opacity: 1, duration: 0.6, ease: "osmo" },
      0.1
    );

    // Slide and fade IN the panel elements (staggered from the right)
    if (panelFadeItems.length) {
      tl.fromTo(
        panelFadeItems,
        { x: 20, opacity: 0 },
        { x: 0, opacity: 1, duration: 0.3, ease: "osmo", stagger: 0.06 },
        0.1
      );
    }

    // Slide and fade IN the Back Button
    tl.fromTo(
      backBtn,
      { x: 20, opacity: 0 },
      { x: 0, opacity: 1, duration: 0.3, ease: "osmo" },
      0
    );
  };

  // 4. Close Panel Animation (Back Button)
  const closePanel = (instant = false) => {
    if (!activePanel || isAnimating) return;
    isAnimating = true;

    const duration = instant ? 0 : 0.6;
    const easeType = instant ? "none" : "osmo";
    const panelFadeItems = activePanel.querySelectorAll("[data-menu-fade]");

    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(activePanel, { visibility: "hidden", opacity: 0 });
        gsap.set(megaNavWrap, { pointerEvents: "none" });
        activePanel = null;
        isAnimating = false;
      },
    });

    // Slide and fade OUT the panel elements (to the right)
    if (panelFadeItems.length) {
      tl.to(
        panelFadeItems,
        {
          x: 20,
          opacity: 0,
          duration: duration,
          ease: easeType,
        },
        0
      );
    }

    // Fade out the panel wrapper
    tl.to(
      activePanel,
      {
        opacity: 0,
        duration: duration,
        ease: easeType,
      },
      0
    );

    // Fade out Mega Menu Background
    tl.to(
      megaNavBg,
      {
        opacity: 0,
        duration: duration,
        ease: easeType,
      },
      0
    );

    // Slide and fade OUT the Back Button
    tl.to(
      backBtn,
      {
        opacity: 0,
        x: -10,
        duration: 0,
        ease: easeType,
      },
      0
    );

    // Slide and fade IN the main nav list items (staggered from the left)
    tl.to(
      navListItems,
      {
        x: 0,
        opacity: 1,
        duration: duration,
        ease: easeType,
        stagger: instant ? 0 : 0.02, // Reverses stagger direction
      },
      0
    );
  };

  // 5. Event Listeners for Toggles
  toggles.forEach((toggle) => {
    toggle.addEventListener("click", (e) => {
      // Prevent Webflow native dropdown behavior
      e.preventDefault();
      e.stopPropagation();

      const toggleName = toggle.getAttribute("data-dropdown-toggle");
      openPanel(toggleName);
    });
  });

  // 6. Event Listener for Back Button
  if (backBtn) {
    backBtn.addEventListener("click", (e) => {
      e.preventDefault();
      closePanel();
    });
  }

  // 7. Reset Menu if Hamburger is closed while a panel is open
  if (hamburger) {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        if (mutation.attributeName === "class") {
          // Check if Webflow removed the 'w--open' class from the hamburger
          if (!hamburger.classList.contains("w--open") && activePanel) {
            // Pass 'true' to instantly close without animation
            closePanel(true);
          }
        }
      });
    });

    observer.observe(hamburger, { attributes: true });
  }

  // Cleanup function when resizing above 65em to prevent desktop layout breaking
  return () => {
    const allFadeItems = container.querySelectorAll("[data-menu-fade]");
    gsap.set(
      [
        megaNavWrap,
        megaNavBg,
        backBtn,
        ...panels,
        ...navListItems,
        ...allFadeItems,
      ],
      {
        clearProps: "all",
      }
    );
    activePanel = null;
    isAnimating = false;
  };
  // });
};

function initBackHistory(container) {
  const backButtons = container.querySelectorAll(
    '[data-button="back-history"]'
  );

  if (backButtons.length === 0) return;

  backButtons.forEach((button) => {
    button.addEventListener("click", (e) => {
      e.preventDefault();

      window.history.back();
    });
  });
}

// Run setup steps one after another and hand control back to the browser in
// between (scheduler.yield, else setTimeout), so it can paint and respond.
function yieldToMain() {
  if (window.scheduler && typeof window.scheduler.yield === "function") return window.scheduler.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}
async function runSteps(steps) {
  for (const fn of steps) {
    try {
      fn();
    } catch (e) {
      console.error("[framen] init", e);
    }
    await yieldToMain();
  }
}

function initfunction(container) {
  const steps = [];
  const step = (fn) => steps.push(fn);
  gsap.set(container, { clearProps: "all" });

  window.scrollTo(0, 0);

  setTimeout(() => {
    const hash = window.location.hash;

    if (hash) {
      const targetElement = document.querySelector(hash);

      if (targetElement) {
        targetElement.scrollIntoView({ behavior: "smooth" });
      }
    }
  }, 200);

  // Home first (hero at the top, pinned sections before other scroll triggers)
  step(() => initHeroAnimation(container));
  step(() => initMainHeroVideoControl(container));
  step(() => initStartAnimation(container));
  step(() => initStartVideoControl(container));
  step(() => initStickySteps(container));
  step(() => lazyInit(container, "[data-draggable-marquee-init]", initDraggableMarquee));

  // Global
  step(() => initSplitTextAnimation(container));
  step(() => initNumberOdometer(container));
  step(() => initVideoAnimation(container));
  step(() => initLineAnimation(container));
  step(() => initDetectScrollingDirection(container));
  step(() => initFaqOpenFirstItem(container));
  step(() => iniDynamicYear(container));
  step(() => initTelephoneValidation(container));
  step(() => initEmailValidation(container));
  step(() => initFilterBasic(container));
  step(() => initBasicFilterSetupMultiMatch(container));
  step(() => startDialog(container));
  step(() => initNavMenuAnim(container));
  step(() => initListLoadMore(container));
  step(() => initBackHistory(container));

  // Swiper (library + slider set up on approach, whenNear)
  step(() => lazySwiper(container, ".areas_wrap .areas_slider", initAreasSwiper));
  step(() => lazySwiper(container, ".case_wrap .case_list_wrap", initCaseSwiper));
  step(() => lazySwiper(container, ".testimonial_wrap .testimonial_swiper", initTestimonialSwiper));
  step(() => lazySwiper(container, ".milestones_slider", initMilestonesSwiper));
  step(() => lazySwiper(container, ".events_wrap .events_slider", initEventsSwiper));
  step(() => lazySwiper(container, ".hero_events_wrap .hero_events_gallery_slider", initGalleryEventSwiper));
  step(() => lazySwiper(container, ".swiper.is-media", initMediaSwiper));
  step(() => lazySwiper(container, ".press_other_slider", initPressOtherSwiper));

  // Success Stories
  step(() => initStoriesDialog(container));

  // Screen Location
  step(() => initPartnerFunc(container));

  // News & Blog
  step(() =>
    initListLoadMore(container, {
      itemSelector: "[data-list-load-more='blog-item']",
      buttonSelector: '[data-list-load-more="blog-button"]',
      initialItems: 4,
      itemsPerLoad: 6,
    })
  );

  // Case Study
  step(() => initTOCCaseStudy(container));
  return runSteps(steps);
}

// -----------------------------------------------------------------------------
// Boot on page load (replaces Barba "once" + hooks)
// -----------------------------------------------------------------------------
(function framenBoot() {
  var container = document.querySelector(".page_wrap") || document.body;
  function start() {
    nextPage = container;
    try { applyThemeFrom(container); } catch (e) { console.error("[framen] applyThemeFrom", e); }
    try { initOnceFunctions(); } catch (e) { console.error("[framen] initOnceFunctions", e); }
    try { initBeforeEnterFunctions(container); } catch (e) { console.error("[framen] initBeforeEnterFunctions", e); }
    var done;
    try { done = initAfterEnterFunctions(container); } catch (e) { console.error("[framen] initAfterEnterFunctions", e); }
    Promise.resolve(done).then(function () {
      try { gsap.set(container, { clearProps: "position,top,left,right" }); } catch (e) {}
      if (typeof lenis !== "undefined" && lenis) { lenis.resize(); lenis.start(); }
      if (hasScrollTrigger && ScrollTrigger.getAll().length > 0) ScrollTrigger.refresh();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();

// =============================================================================
// PAGE TRANSITIONS (v1.1.0, replaces Barba)
// =============================================================================
// Normal page loads instead of Barba, with the same look as before
// (ported from the agency's rewrite, framen-website.vercel.app, 29.11.2026):
//   - purple wipe panel with the page name for the main pages
//     (home, venues, advertising, industries, pricing),
//   - a short fade for every other page.
// Flow: click -> leave animation (GSAP) -> normal navigation. The new page
// starts covered (a class set by a tiny script in the site <head>, before the
// first paint) and reveals itself with a CSS animation (styles.css, section
// "Page transitions"). Back/forward from the bfcache is reset to a clean state.
// Preloading: Speculation Rules in the <head> (Chrome) plus <link rel=prefetch>
// on hover/touch.
// Markup used: [data-transition-wrap] > [data-transition-panel],
// [data-transition-label], [data-transition-label-text] (already on every page).
// Opt a link out with data-transition-prevent on the link or a parent.
(function () {
  var html = document.documentElement;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var KEY = "framen:pt";
  var PANEL_NAMES = { "/": "FRAMEN", "/venues": "For Venues", "/advertising": "For Advertisers", "/pricing-plans": "Pricing" };
  var SCREEN_NAMES = { gym: "Gym", hotels: "Hotels", coworking: "Co-Working", other: "Other" };
  var EASE = "osmo"; // CustomEase defined at the top of this file (0.625, 0.05, 0, 1)
  var SKIP_EXT = /\.(pdf|mp3|wav|zip|json|xml|txt|jpe?g|png|webp|avif|svg|mp4|webm|vcf)$/i;

  function panelName(path) {
    if (PANEL_NAMES[path]) return PANEL_NAMES[path];
    var m = path.match(/^\/screens\/([^/]+)$/);
    return m ? SCREEN_NAMES[m[1]] || "FRAMEN" : null;
  }
  function els() {
    var wrap = document.querySelector("[data-transition-wrap]");
    return {
      page: document.querySelector(".page_wrap"),
      panel: wrap && wrap.querySelector("[data-transition-panel]"),
      label: wrap && wrap.querySelector("[data-transition-label]"),
      labelText: wrap && wrap.querySelector("[data-transition-label-text]"),
    };
  }
  function cleanup() {
    var e = els();
    html.classList.remove("pt-in-panel", "pt-in-fade", "pt-leaving", "pt-go");
    if (window.gsap) {
      if (e.panel) gsap.set(e.panel, { clearProps: "all" });
      if (e.label) gsap.set(e.label, { clearProps: "all" });
      if (e.page) gsap.set(e.page, { clearProps: "transform,opacity,visibility" });
    }
  }

  // ---- Reveal on the new page ----
  // Pure CSS animation on the compositor (transform / opacity only), started
  // once the page is built (fonts ready or 350 ms, plus two frames), so script
  // work during load can't make it stutter.
  function enter() {
    var isPanel = html.classList.contains("pt-in-panel");
    var isFade = html.classList.contains("pt-in-fade");
    if (!isPanel && !isFade) return;
    var e = els();
    if (window.__ptLabel && e.labelText) e.labelText.textContent = window.__ptLabel;
    if (reduced) return cleanup();
    var target = isPanel ? e.panel : e.page;
    if (!target) return cleanup();
    var done = false;
    var finish = function () { if (done) return; done = true; html.classList.remove("pt-go"); cleanup(); };
    target.addEventListener("animationend", function (ev) { if (ev.target === target) finish(); });
    setTimeout(finish, 2000); // safety net
    var go = function () { requestAnimationFrame(function () { requestAnimationFrame(function () { html.classList.add("pt-go"); }); }); };
    var fonts = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fonts, new Promise(function (r) { setTimeout(r, 350); })]).then(go, go);
  }

  // ---- Leave on click ----
  function shouldHandle(ev, a) {
    if (ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return false;
    if (!a || !a.href || a.target === "_blank" || a.hasAttribute("download") || a.closest("[data-transition-prevent]")) return false;
    if (a.classList.contains("w-tab-link") || a.closest(".w-tab-link")) return false;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || SKIP_EXT.test(url.pathname)) return false;
    if (url.pathname === location.pathname && url.search === location.search) return false; // anchor or same page
    return url;
  }
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a");
    var url = shouldHandle(ev, a);
    if (!url || reduced || !window.gsap) return;
    ev.preventDefault();
    var path = url.pathname.replace(/\/$/, "") || "/";
    var name = panelName(path);
    var e = els();
    var go = function () { location.href = url.href; };
    try { sessionStorage.setItem(KEY, name ? "panel|" + name : "fade|"); } catch (err) {}
    html.classList.add("pt-leaving");
    setTimeout(go, 1200); // safety net
    if (typeof lenis !== "undefined" && lenis && lenis.stop) lenis.stop();
    if (name && e.panel) {
      if (e.labelText) e.labelText.textContent = name;
      gsap.timeline({ onComplete: go })
        .set(e.panel, { autoAlpha: 1 })
        .fromTo(e.panel, { yPercent: 0 }, { yPercent: -100, duration: 0.6, ease: EASE }, 0)
        .fromTo(e.label, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.3 }, 0.25)
        .to(e.page, { y: "-8vh", duration: 0.6, ease: EASE }, 0);
    } else if (e.page) {
      gsap.to(e.page, { autoAlpha: 0, y: -12, duration: 0.28, ease: "power2.in", onComplete: go });
    } else go();
  });

  // ---- Back/forward from the bfcache: restore a clean state ----
  window.addEventListener("pageshow", function (ev) {
    if (ev.persisted) { cleanup(); if (typeof lenis !== "undefined" && lenis && lenis.start) lenis.start(); }
  });

  // ---- Preload on hover/touch ----
  var prefetched = {};
  function prefetch(ev) {
    var a = ev.target.closest && ev.target.closest("a");
    if (!a || !a.href) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || SKIP_EXT.test(url.pathname) || url.pathname === location.pathname || prefetched[url.pathname]) return;
    prefetched[url.pathname] = 1;
    var l = document.createElement("link"); l.rel = "prefetch"; l.href = url.pathname; document.head.appendChild(l);
  }
  document.addEventListener("pointerover", prefetch, { passive: true });
  document.addEventListener("touchstart", prefetch, { passive: true });

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", enter);
  else enter();
  setTimeout(function () { if (html.classList.contains("pt-in-panel") || html.classList.contains("pt-in-fade")) cleanup(); }, 3500);
})();

// =============================================================================
// VIDEO PLAYBACK (v1.1.0, ported from framen-website.vercel.app/vendor/video.js)
// =============================================================================
// Videos behave like on apple.com: they play muted while in view and pause
// outside it. A small round button (bottom right) pauses and plays; after a
// visitor pauses, the video doesn't restart by itself. If autoplay is blocked
// (iOS Low Power Mode), the small button shows "play" and the poster image
// stays on top instead of iOS's big play button.
// Skipped: videos with their own controls (hero, start section), Webflow
// background videos, hidden videos, and any <video data-frv-skip>.
(function () {
  "use strict";
  var POSTER_BASE = "https://cdn.prod.website-files.com/6a0b1580fb8b8acaf60a39c5/";
  // id in the video file name -> [full-size poster, 720p poster]
  var POSTERS = {"69d60bb3cb6b50a0baab5e4b":["6b25d1992f3f917673c804dd_69d60bb3cb6b50a0baab5e4b_framen-fur_standorte_schirtt_2_reveal.webp","6b25d1994dc94afdb4e5d534_69d60bb3cb6b50a0baab5e4b_framen-fur_standorte_schirtt_2_reveal-720.webp"],"69d61019ec64df854f21df4e":["6b25d199046ee6279f0fcb43_69d61019ec64df854f21df4e_sharing_advertise_idle.webp","6b25d19945f57e2a839b1cb8_69d61019ec64df854f21df4e_sharing_advertise_idle-720.webp"],"69d60bb3afdd20913a485309":["6b25d199c716e8467c07ca13_69d60bb3afdd20913a485309_framen-fur_standorte_schritt_3_reveal_hover.webp","6b25d19987dccc86578bf7d7_69d60bb3afdd20913a485309_framen-fur_standorte_schritt_3_reveal_hover-720.webp"],"69d6102b996845747bc02ef5":["6b25d1998aa5f7e58a66d596_69d6102b996845747bc02ef5_radar_advertise_idle.webp","6b25d199b398cf0a9e867db3_69d6102b996845747bc02ef5_radar_advertise_idle-720.webp"],"69d60bb24610e4648b778a0d":["6b25d199d40d4561b4480228_69d60bb24610e4648b778a0d_framen-fur_standorte-schritt_1_hover.webp","6b25d199966133f40a04deee_69d60bb24610e4648b778a0d_framen-fur_standorte-schritt_1_hover-720.webp"],"69d6102edda5d5bcf354f465":["6b25d198db93568021cf4fc9_69d6102edda5d5bcf354f465_campaign_advertise_hover.webp","6b25d199f233edcfde9c435b_69d6102edda5d5bcf354f465_campaign_advertise_hover-720.webp"],"69d6119030a06fd3945a185b":["6b25d1987b9f4e423a93958d_69d6119030a06fd3945a185b_schritt_1_black_reveal.webp","6b25d1987b9f4e423a93958a_69d6119030a06fd3945a185b_schritt_1_black_reveal-720.webp"],"69d611a0285e7c2c9543d130":["6b25d19868fd1fbda5adfef2_69d611a0285e7c2c9543d130_schritt_2_black_reveal.webp","6b25d198d40d4561b447fdfc_69d611a0285e7c2c9543d130_schritt_2_black_reveal-720.webp"],"69d611a344af2178c63f8f54":["6b25d198b13cbc7581ff6d3e_69d611a344af2178c63f8f54_schritt_3_black_reveal.webp","6b25d198966133f40a04ded6_69d611a344af2178c63f8f54_schritt_3_black_reveal-720.webp"],"69d61bdfafdd20913a4bd21f":["6b25d197c6a9d7392242de8c_69d61bdfafdd20913a4bd21f_framen-geschaftsarten_zusatzliche_reveal.webp","6b25d197db93568021cf4fa9_69d61bdfafdd20913a4bd21f_framen-geschaftsarten_zusatzliche_reveal-720.webp"],"69e8abd30e8f2949a36b9519":["6b25d197f615e5958d2209f7_69e8abd30e8f2949a36b9519_Amex.webp","6b25d197e406da1299a8fc39_69e8abd30e8f2949a36b9519_Amex-720.webp"],"69d61bd89bce39c4be14c2d9":["6b25d197e63cad7f7ccf4a99_69d61bd89bce39c4be14c2d9_framen-geschaftsarten_gewinnung_idle.webp","6b25d19756ece9b4e61b42d2_69d61bd89bce39c4be14c2d9_framen-geschaftsarten_gewinnung_idle-720.webp"],"69e8ac46eb75d87794b9b000":["6b25d1973831127c523e4478_69e8ac46eb75d87794b9b000_Jobs.sh.webp","6b25d19758ea0dba208dc58a_69e8ac46eb75d87794b9b000_Jobs.sh-720.webp"],"69e8ac299fe000311100cf9f":["6b25d19758ea0dba208dc587_69e8ac299fe000311100cf9f_BVG.webp","6b25d197e646dcab0f478116_69e8ac299fe000311100cf9f_BVG-720.webp"],"69e8ac04d68b842c7dc16b49":["6b25d197f233edcfde9c4342_69e8ac04d68b842c7dc16b49_Bumpee.webp","6b25d197dd6cbbea692a0e45_69e8ac04d68b842c7dc16b49_Bumpee-720.webp"],"69d61bdc1a020960ff037403":["6b25d197e63cad7f7ccf4a95_69d61bdc1a020960ff037403_framen-geschaftsarten_informiert_reveal.webp","6b25d1971cb00fe9085a61c9_69d61bdc1a020960ff037403_framen-geschaftsarten_informiert_reveal-720.webp"],"69e8aaa3243c6f8b1a0f23ef":["6b25d1974dc94afdb4e5d113_69e8aaa3243c6f8b1a0f23ef_Hankel.webp","6b25d197b13cbc7581ff6d1b_69e8aaa3243c6f8b1a0f23ef_Hankel-720.webp"],"69e8ac73ae9196baf8e9c1d3":["6b25d196eb2270f383482361_69e8ac73ae9196baf8e9c1d3_Nespresso.webp","6b25d19719cba2dc6fc6d4f3_69e8ac73ae9196baf8e9c1d3_Nespresso-720.webp"],"69e8ac907a33e76487631ead":["6b25d197845c1bb5a1c1d58f_69e8ac907a33e76487631ead_ProColombia.webp","6b25d196420be1a481b4de0e_69e8ac907a33e76487631ead_ProColombia-720.webp"],"69f09bd2b36b89fb27bf0d62":["6b25d19640ef5f6294b3f91e_69f09bd2b36b89fb27bf0d62_encoded-gym-1.webp","6b25d1962b0545bff6712570_69f09bd2b36b89fb27bf0d62_encoded-gym-1-720.webp"],"69e8b6557190e438a5385f85":["6b25d196669c597e5192571f_69e8b6557190e438a5385f85_Clanq.webp","6b25d196ced28cdea025cfb2_69e8b6557190e438a5385f85_Clanq-720.webp"],"69f09c85c9e6afd6f7e6fd17":["6b25d1952b0545bff6712560_69f09c85c9e6afd6f7e6fd17_encoded-general-2.webp","6b25d196eb2270f383482343_69f09c85c9e6afd6f7e6fd17_encoded-general-2-720.webp"],"69e8b9a5c87a8fed69d83aac":["6b25d1968f88b09ae7baf290_69e8b9a5c87a8fed69d83aac_Malfy.webp","6b25d19649be6b250faf705a_69e8b9a5c87a8fed69d83aac_Malfy-720.webp"],"69f09c7fbe5349bfb6d437f7":["6b25d19649be6b250faf7056_69f09c7fbe5349bfb6d437f7_encoded-general-1.webp","6b25d19686d25d072d67760a_69f09c7fbe5349bfb6d437f7_encoded-general-1-720.webp"],"69e8acc20c91b62526e8be33":["6b25d19686d25d072d677607_69e8acc20c91b62526e8be33_Tinder.webp","6b25d1963831127c523e4455_69e8acc20c91b62526e8be33_Tinder-720.webp"],"69e8b99edcab33dd517afb57":["6b25d196eb2270f38348233f_69e8b99edcab33dd517afb57_Lenovo.webp","6b25d19650e8008e34eb324b_69e8b99edcab33dd517afb57_Lenovo-720.webp"],"015afbfc-c27c-4d78-8259-08b75a7f8f23":["6b25d195046ee6279f0fc6de_video-015afbfc-c27c-4d78-8259-08b75a7f8f23-opt-1654x1080.webp","6b25d19556ece9b4e61b428e_video-015afbfc-c27c-4d78-8259-08b75a7f8f23-opt-1654x1080-720.webp"],"056821a5-826c-4603-b063-9d0aed63ff51":["6b25d195c07fb4704114738a_video-056821a5-826c-4603-b063-9d0aed63ff51-opt-1654x1080.webp","6b25d195c513780d79e860bf_video-056821a5-826c-4603-b063-9d0aed63ff51-opt-1654x1080-720.webp"],"05db61a4-83b7-440c-a3ad-59dfdb0628df":["6b25d1959c7b48ddac0289b8_video-05db61a4-83b7-440c-a3ad-59dfdb0628df-opt-1920x1080.webp","6b25d195f233edcfde9c4314_video-05db61a4-83b7-440c-a3ad-59dfdb0628df-opt-1920x1080-720.webp"],"1b887a5b-9a3c-4640-9d3d-14b3365f3789":["6b25d194bc27321df1fd073d_video-1b887a5b-9a3c-4640-9d3d-14b3365f3789-opt-1920x1072.webp","6b25d19450e8008e34eb2eb6_video-1b887a5b-9a3c-4640-9d3d-14b3365f3789-opt-1920x1072-720.webp"],"06b282a0-673c-41ce-92b5-06fbbed094e2":["6b25d19450e8008e34eb2eab_video-06b282a0-673c-41ce-92b5-06fbbed094e2-opt-1920x1080.webp","6b25d19434872be5aeee0024_video-06b282a0-673c-41ce-92b5-06fbbed094e2-opt-1920x1080-720.webp"],"19b5ceb7-7e23-45e5-998a-3324c0c75661":["6b25d1945a15ea8722c9e29e_video-19b5ceb7-7e23-45e5-998a-3324c0c75661-opt-1654x1080.webp","6b25d194e63cad7f7ccf46fc_video-19b5ceb7-7e23-45e5-998a-3324c0c75661-opt-1654x1080-720.webp"],"06669a74-4cf4-417f-9917-992701465b54":["6b25d19483ba45c19920b77b_video-06669a74-4cf4-417f-9917-992701465b54-opt-1920x1072.webp","6b25d1945a15ea8722c9e29b_video-06669a74-4cf4-417f-9917-992701465b54-opt-1920x1072-720.webp"],"18a89a49-0e3a-4b8c-978a-676228021d52":["6b25d194b398cf0a9e8675eb_video-18a89a49-0e3a-4b8c-978a-676228021d52-opt-1920x1080.webp","6b25d194e6cde20cc7d70b6c_video-18a89a49-0e3a-4b8c-978a-676228021d52-opt-1920x1080-720.webp"],"067c13c5-c275-40d8-b9df-da3c0db6b382":["6b25d19440ef5f6294b3f90d_video-067c13c5-c275-40d8-b9df-da3c0db6b382-opt-1920x1080.webp","6b25d19487dccc86578bf3a3_video-067c13c5-c275-40d8-b9df-da3c0db6b382-opt-1920x1080-720.webp"],"20acfcaf-b485-40d6-af2b-bffcfe4b5e8d":["6b25d194329e42ff7f65958a_video-20acfcaf-b485-40d6-af2b-bffcfe4b5e8d-opt-1920x1080.webp","6b25d19445f57e2a839b110b_video-20acfcaf-b485-40d6-af2b-bffcfe4b5e8d-opt-1920x1080-720.webp"],"10bbc7f7-87e9-4160-b266-55db0465145f":["6b25d194f233edcfde9c42fe_video-10bbc7f7-87e9-4160-b266-55db0465145f-opt-1920x1080.webp","6b25d1940ab5f1f3695c2b63_video-10bbc7f7-87e9-4160-b266-55db0465145f-opt-1920x1080-720.webp"],"22a6d12e-47cb-4e66-8503-d0334be2349a":["6b25d194fc5d6f88b12c2312_video-22a6d12e-47cb-4e66-8503-d0334be2349a.webp","6b25d194fe2cdd485e429546_video-22a6d12e-47cb-4e66-8503-d0334be2349a-720.webp"],"5bdad1e7-946f-4d75-bee8-429a3ba74e8d":["6b25d19386d25d072d6775b3_video-5bdad1e7-946f-4d75-bee8-429a3ba74e8d-opt-1080x1920-a.webp","6b25d1920d9f20d48497b08d_video-5bdad1e7-946f-4d75-bee8-429a3ba74e8d-opt-1080x1920-a-720.webp"],"2a795624-1168-429c-ad6a-3672e556a785":["6b25d1933831127c523e3d6e_video-2a795624-1168-429c-ad6a-3672e556a785-opt-1920x1080.webp","6b25d193ced28cdea025c900_video-2a795624-1168-429c-ad6a-3672e556a785-opt-1920x1080-720.webp"],"51db4b7c-b849-4cc8-a1d0-6b4beca6b9ac":["6b25d193f615e5958d220658_video-51db4b7c-b849-4cc8-a1d0-6b4beca6b9ac-opt-1920x1072.webp","6b25d1939f5bcdea8437fcd2_video-51db4b7c-b849-4cc8-a1d0-6b4beca6b9ac-opt-1920x1072-720.webp"],"51c74669-5213-43c9-8458-328384859fa4":["6b25d193fe4a31d0bb5e963a_video-51c74669-5213-43c9-8458-328384859fa4-opt-1920x1080.webp","6b25d193aefb3c1485ecf2bd_video-51c74669-5213-43c9-8458-328384859fa4-opt-1920x1080-720.webp"],"44293d89-80f0-4223-b5b7-d14be9ff5f81":["6b25d1930ab5f1f3695c27ff_video-44293d89-80f0-4223-b5b7-d14be9ff5f81.webp","6b25d193845c1bb5a1c1d197_video-44293d89-80f0-4223-b5b7-d14be9ff5f81-720.webp"],"51da5e37-bc24-4f97-94b1-64cc563f6f58":["6b25d193e406da1299a8fa25_video-51da5e37-bc24-4f97-94b1-64cc563f6f58-opt-1920x1080.webp","6b25d193d40d4561b447f66c_video-51da5e37-bc24-4f97-94b1-64cc563f6f58-opt-1920x1080-720.webp"],"434747bc-fb73-455b-beef-a850120a3386":["6b25d1936b151b64850eb352_video-434747bc-fb73-455b-beef-a850120a3386-opt-1920x1080.webp","6b25d1934dc94afdb4e5ccf6_video-434747bc-fb73-455b-beef-a850120a3386-opt-1920x1080-720.webp"],"3b299bc2-cb1f-4e7f-b1dc-a76fdc3357d0":["6b25d193c07fb4704114736e_video-3b299bc2-cb1f-4e7f-b1dc-a76fdc3357d0-opt-1654x1080.webp","6b25d193c513780d79e86099_video-3b299bc2-cb1f-4e7f-b1dc-a76fdc3357d0-opt-1654x1080-720.webp"],"59cac594-0269-45d7-9151-a68a0bf09f87":["6b25d193db93568021cf4c00_video-59cac594-0269-45d7-9151-a68a0bf09f87-opt-1920x1080.webp","6b25d193e646dcab0f477d8d_video-59cac594-0269-45d7-9151-a68a0bf09f87-opt-1920x1080-720.webp"],"8380116e-72bc-4d29-a283-07874159cfc0":["6b25d1919f5bcdea8437fc91_video-8380116e-72bc-4d29-a283-07874159cfc0-opt-1654x1080.webp","6b25d191e6cde20cc7d70811_video-8380116e-72bc-4d29-a283-07874159cfc0-opt-1654x1080-720.webp"],"6333772a-3e1c-4f92-bcb1-291908682d03":["6b25d1919f5bcdea8437fc8e_video-6333772a-3e1c-4f92-bcb1-291908682d03-opt-1920x1072.webp","6b25d1915a15ea8722c9e26e_video-6333772a-3e1c-4f92-bcb1-291908682d03-opt-1920x1072-720.webp"],"69b2abaa-9380-4671-b0c3-7cefe53ce949":["6b25d19132089b2cc7fad471_video-69b2abaa-9380-4671-b0c3-7cefe53ce949-opt-1920x1072.webp","6b25d191b398cf0a9e8672b9_video-69b2abaa-9380-4671-b0c3-7cefe53ce949-opt-1920x1072-720.webp"],"71f4b5b2-0ef3-4d54-8e2b-05f91dd3d5eb":["6b25d19156ece9b4e61b3f40_video-71f4b5b2-0ef3-4d54-8e2b-05f91dd3d5eb.webp","6b25d191b13cbc7581ff6caf_video-71f4b5b2-0ef3-4d54-8e2b-05f91dd3d5eb-720.webp"],"76b78561-c110-4f44-bd17-e702c8c87b85":["6b25d191bbbe3f8eaf89bd27_video-76b78561-c110-4f44-bd17-e702c8c87b85-opt-1920x1072.webp","6b25d1917b9f4e423a939511_video-76b78561-c110-4f44-bd17-e702c8c87b85-opt-1920x1072-720.webp"],"8dbef81e-e4da-41d3-a0b5-6905a68f157f":["6b25d191e406da1299a8fa11_video-8dbef81e-e4da-41d3-a0b5-6905a68f157f-opt-1920x1080.webp","6b25d19123a49f1ca9432e92_video-8dbef81e-e4da-41d3-a0b5-6905a68f157f-opt-1920x1080-720.webp"],"89de97f6-84a3-430c-8a9e-1da66b6b749d":["6b25d19158ea0dba208dbe7a_video-89de97f6-84a3-430c-8a9e-1da66b6b749d.webp","6b25d1913831127c523e3d4a_video-89de97f6-84a3-430c-8a9e-1da66b6b749d-720.webp"],"90559695-1160-484b-ab27-731a3fecac62":["6b25d191669c597e5192502f_video-90559695-1160-484b-ab27-731a3fecac62-opt-1920x1080.webp","6b25d191c716e8467c07c526_video-90559695-1160-484b-ab27-731a3fecac62-opt-1920x1080-720.webp"],"af9f8eb1-cdd3-44d4-9822-b4710a11d51c":["6b25d19058ea0dba208dbe6a_video-af9f8eb1-cdd3-44d4-9822-b4710a11d51c.webp","6b25d190046ee6279f0fc33c_video-af9f8eb1-cdd3-44d4-9822-b4710a11d51c-720.webp"],"af3f480d-d859-4b49-afef-dc7a1e35df57":["6b25d19068fd1fbda5adf2ea_video-af3f480d-d859-4b49-afef-dc7a1e35df57-opt-1920x1080.webp","6b25d19023a49f1ca9432e83_video-af3f480d-d859-4b49-afef-dc7a1e35df57-opt-1920x1080-720.webp"],"96b86196-cc72-4021-9580-d8a601a7d5bb":["6b25d1908f88b09ae7baf24d_video-96b86196-cc72-4021-9580-d8a601a7d5bb-opt-1920x1080.webp","6b25d190b13cbc7581ff6c92_video-96b86196-cc72-4021-9580-d8a601a7d5bb-opt-1920x1080-720.webp"],"9f14ad62-d009-4843-a99d-2e167c4cf9a7":["6b25d190f233edcfde9c395d_video-9f14ad62-d009-4843-a99d-2e167c4cf9a7-opt-1920x1080.webp","6b25d190d40d4561b447f64b_video-9f14ad62-d009-4843-a99d-2e167c4cf9a7-opt-1920x1080-720.webp"],"9e0e0966-9396-499d-beb8-40b8ec71a7df":["6b25d190b82640146449f139_video-9e0e0966-9396-499d-beb8-40b8ec71a7df.webp","6b25d1904dc94afdb4e5ccd1_video-9e0e0966-9396-499d-beb8-40b8ec71a7df-720.webp"],"9d85f10d-ef36-4198-86cd-7bb6a1a395e8":["6b25d190bc27321df1fd06fb_video-9d85f10d-ef36-4198-86cd-7bb6a1a395e8-opt-1654x1080.webp","6b25d1908ca484271a173d30_video-9d85f10d-ef36-4198-86cd-7bb6a1a395e8-opt-1654x1080-720.webp"],"9da35f24-c423-4aaf-a40c-b58cb9a891e8":["6b25d190f615e5958d2202ee_video-9da35f24-c423-4aaf-a40c-b58cb9a891e8-opt-1920x1072.webp","6b25d190fe2cdd485e429212_video-9da35f24-c423-4aaf-a40c-b58cb9a891e8-opt-1920x1072-720.webp"],"bf33e198-248e-4477-9e25-e00748f3df17":["6b25d190dd6cbbea692a069b_video-bf33e198-248e-4477-9e25-e00748f3df17.webp","6b25d190669c597e51925019_video-bf33e198-248e-4477-9e25-e00748f3df17-720.webp"],"ca699a08-770f-4f1a-ba1f-ac9019dd780f":["6b25d18f3831127c523e36ef_video-ca699a08-770f-4f1a-ba1f-ac9019dd780f-opt-1920x1072.webp","6b25d18f8aa5f7e58a66cebb_video-ca699a08-770f-4f1a-ba1f-ac9019dd780f-opt-1920x1072-720.webp"],"bffb0485-ce26-472a-b285-5f5fb99fa2c2":["6b25d18fdd6cbbea692a068b_video-bffb0485-ce26-472a-b285-5f5fb99fa2c2-opt-1654x1080.webp","6b25d18fb82640146449f10d_video-bffb0485-ce26-472a-b285-5f5fb99fa2c2-opt-1654x1080-720.webp"],"ce7cbf34-fcf7-4947-a31a-64bbd9ff82ff":["6b25d18fced28cdea025c5c5_video-ce7cbf34-fcf7-4947-a31a-64bbd9ff82ff-opt-1920x1080.webp","6b25d18fe646dcab0f477d14_video-ce7cbf34-fcf7-4947-a31a-64bbd9ff82ff-opt-1920x1080-720.webp"],"fce7a67e-2347-4fa2-b293-ce01ffc45a6c":["6b25d18f23a49f1ca9432e54_video-fce7a67e-2347-4fa2-b293-ce01ffc45a6c-opt-1920x1080.webp","6b25d18f9f5bcdea8437f939_video-fce7a67e-2347-4fa2-b293-ce01ffc45a6c-opt-1920x1080-720.webp"],"cb738582-b23a-44d0-b3e2-6da34e7fd07b":["6b25d18fdb93568021cf4bcb_video-cb738582-b23a-44d0-b3e2-6da34e7fd07b-opt-1654x1080.webp","6b25d18fc6a9d7392242d64b_video-cb738582-b23a-44d0-b3e2-6da34e7fd07b-opt-1654x1080-720.webp"],"d10bb780-9932-4e96-b4b3-978e17e91b46":["6b25d18fec105f274975acdb_video-d10bb780-9932-4e96-b4b3-978e17e91b46.webp","6b25d18f420be1a481b4da50_video-d10bb780-9932-4e96-b4b3-978e17e91b46-720.webp"],"c322d8c4-38d9-4274-a0e1-a0e9ac65bdb7":["6b25d18f50e8008e34eb2af8_video-c322d8c4-38d9-4274-a0e1-a0e9ac65bdb7.webp","6b25d18f669c597e51925000_video-c322d8c4-38d9-4274-a0e1-a0e9ac65bdb7-720.webp"],"09ab9515-f096-4093-afe7-c23099e1f781":["6b265db52f080022237d1c2d_video-09ab9515-f096-4093-afe7-c23099e1f781-opt-1920x1080-f.webp","6b265db4576166c1bf091f7b_video-09ab9515-f096-4093-afe7-c23099e1f781-opt-1920x1080-f-720.webp"],"bac10baf-977c-4cab-bf8b-36b7bdf3bd19":["6b265db48830601a4e63d339_video-bac10baf-977c-4cab-bf8b-36b7bdf3bd19-opt-1920x1080-f.webp","6b265db4189ccba3c5ab7166_video-bac10baf-977c-4cab-bf8b-36b7bdf3bd19-opt-1920x1080-f-720.webp"],"e513e5a5-2253-4c85-af7f-bc8cedcd2c24":["6b265db49b2976f6f2065456_video-e513e5a5-2253-4c85-af7f-bc8cedcd2c24-opt-1920x1080-f.webp","6b265db4e77c82478931aed2_video-e513e5a5-2253-4c85-af7f-bc8cedcd2c24-opt-1920x1080-f-720.webp"],"62959006-3413-4852-892c-4827e6d873c1":["6b265db4878668f42096ddec_video-62959006-3413-4852-892c-4827e6d873c1-opt-1920x1080-f.webp","6b265db4823b9c7426f60db1_video-62959006-3413-4852-892c-4827e6d873c1-opt-1920x1080-f-720.webp"],"fe8fff5e-337e-44da-b8fe-3014965877e5":["6b265db49410033ba4e8507f_video-fe8fff5e-337e-44da-b8fe-3014965877e5-opt-1920x1080-f.webp","6b265db426d22867f2e5f748_video-fe8fff5e-337e-44da-b8fe-3014965877e5-opt-1920x1080-f-720.webp"],"637d1491-7bb8-4f9d-bbd8-4df0898d5bca":["6b265db4bc0f4e9e57e4287d_video-637d1491-7bb8-4f9d-bbd8-4df0898d5bca-opt-1920x1080-f.webp","6b265db40d8d9639c6011558_video-637d1491-7bb8-4f9d-bbd8-4df0898d5bca-opt-1920x1080-f-720.webp"],"550cfd48-0751-44dd-ba27-bc995fbfac74":["6b265db474be33c30231d71c_video-550cfd48-0751-44dd-ba27-bc995fbfac74-opt-1920x1080-f.webp","6b265db484a6bf27737268dc_video-550cfd48-0751-44dd-ba27-bc995fbfac74-opt-1920x1080-f-720.webp"],"f88214ad-3841-4879-89d3-d276f2837ae4":["6b265db47575d97dfc327871_video-f88214ad-3841-4879-89d3-d276f2837ae4-opt-1920x1080-f.webp","6b265db43923b430169b0dd1_video-f88214ad-3841-4879-89d3-d276f2837ae4-opt-1920x1080-f-720.webp"]};
  var PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 3.2v9.6c0 .5.5.8.9.5l7.2-4.8a.6.6 0 0 0 0-1L5.9 2.7c-.4-.3-.9 0-.9.5Z" fill="currentColor"/></svg>';
  var PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4" y="3" width="2.6" height="10" rx="1" fill="currentColor"/><rect x="9.4" y="3" width="2.6" height="10" rx="1" fill="currentColor"/></svg>';
  var lang = (document.documentElement.lang || "en").slice(0, 2);
  var T = {
    en: ["Pause video", "Play video"], de: ["Video pausieren", "Video abspielen"], fr: ["Mettre la vidéo en pause", "Lire la vidéo"],
    es: ["Pausar vídeo", "Reproducir vídeo"], it: ["Metti in pausa il video", "Riproduci il video"], pt: ["Pausar vídeo", "Reproduzir vídeo"],
  }[lang] || ["Pause video", "Play video"];

  function setup(v, boxStatic) {
    if (v.dataset.frv) return;
    v.dataset.frv = "1";
    v.muted = true;
    v.setAttribute("playsinline", "");
    v.removeAttribute("autoplay");
    // v1.3.3: no play/pause button any more (not wanted); videos just play in view
    var userPaused = false;
    function paint() {}
    // Industries section (sticky steps): four TVs stacked, only the active one plays
    var step = v.closest("[data-sticky-steps-item]");
    var visible = false;
    var ok = function () { return !userPaused && visible && (!step || step.getAttribute("data-sticky-steps-item-status") === "active"); };
    var sync = function () { if (ok()) v.play().catch(paint); else if (!v.paused) v.pause(); };
    if (step) new MutationObserver(sync).observe(step, { attributes: true, attributeFilter: ["data-sticky-steps-item-status"] });
    return { v: v, play: function () { visible = true; sync(); }, pause: function () { visible = false; v.pause(); } };
  }

  // The poster sits on top of each video as its own image until the video
  // really plays, then fades out. Read all layout first, then write, and set
  // positions only in the ResizeObserver (layout is fresh there).
  var posters = new Map();
  var ro = "ResizeObserver" in window ? new ResizeObserver(function (entries) { placeAll(entries.map(function (e) { return e.target; })); }) : null;
  function placeAll(vids) {
    var geo = vids.map(function (v) {
      if (!posters.has(v)) return null;
      var c = getComputedStyle(v);
      var bb = c.boxSizing === "border-box";
      return { v: v, l: v.offsetLeft, t: v.offsetTop, w: bb || !parseFloat(c.width) ? v.offsetWidth : parseFloat(c.width), h: bb || !parseFloat(c.height) ? v.offsetHeight : parseFloat(c.height) };
    });
    geo.forEach(function (g) {
      if (!g) return;
      var st = posters.get(g.v).style;
      st.left = g.l + "px"; st.top = g.t + "px"; st.width = g.w + "px"; st.height = g.h + "px";
      posters.get(g.v).classList.add("is-placed");
    });
  }
  function cover(v, cs) {
    var img = document.createElement("img");
    img.className = "frv-poster";
    img.alt = "";
    img.setAttribute("aria-hidden", "true");
    img.decoding = "async";
    img.src = v.poster;
    img.style.objectFit = cs.fit;
    img.style.objectPosition = cs.pos;
    img.style.borderRadius = cs.rad;
    if (cs.z !== "auto") img.style.zIndex = cs.z;
    v.insertAdjacentElement("afterend", img);
    posters.set(v, img);
    if (ro) ro.observe(v);
    v.addEventListener("playing", function () {
      img.classList.add("is-gone");
      setTimeout(function () { if (ro) ro.unobserve(v); posters.delete(v); img.remove(); }, 450);
    }, { once: true });
  }

  function posterFor(v) {
    var src = v.getAttribute("src") || "";
    if (!v.getAttribute("poster")) {
      var id = (src.match(/video-([0-9a-f-]{36})/) || src.match(/\/([0-9a-f]{24})_/) || [])[1];
      var p = id && POSTERS[id];
      if (p) {
        var big = (v.offsetWidth || v.parentElement.offsetWidth) * (window.devicePixelRatio || 1) > 1300;
        v.setAttribute("poster", POSTER_BASE + (big ? p[0] : p[1]));
        if (!v.hasAttribute("autoplay")) v.setAttribute("preload", "none");
        return;
      }
    }
    if (!v.getAttribute("poster") && src && src.indexOf("#") < 0) {
      v.setAttribute("preload", "metadata");
      v.setAttribute("src", src + "#t=0.001");
    }
  }

  function init() {
    var all = [].slice.call(document.querySelectorAll("video")).filter(function (v) {
      return !v.hasAttribute("data-frv-skip") && !v.dataset.frv && !v.closest(".w-background-video");
    });
    // v1.4.0: poster image on every video (Webflow assets, folder "Poster images").
    // Matched by the id in the video's file name, so a re-uploaded, smaller file
    // with the same name keeps its poster. Small videos get the 720p poster.
    // A poster set in the Designer always wins. Videos with no poster fall back
    // to showing their first frame (preload="metadata" + #t=0.001 for Safari).
    all.forEach(posterFor);
    // 1. read
    var info = all.map(function (v) {
      var s = v.parentElement.closest("section, [data-main-hero], [data-start-el]");
      var cs = getComputedStyle(v);
      return {
        v: v,
        cover: !!v.poster && !(!v.paused && v.readyState > 2),
        cs: { fit: cs.objectFit, pos: cs.objectPosition, rad: cs.borderRadius, z: cs.zIndex },
        // hidden videos (closed tabs, inactive slides) are included too: they no longer
        // autoplay (v1.3.1, preload="none"), so the observer starts them once they show
        own: !(s && s.querySelector('[data-main-hero="control-btn"], [data-start-el="control-btn"]')),
        boxStatic: getComputedStyle(v.parentElement).position === "static",
      };
    });
    // 2. write
    var map = new Map();
    info.forEach(function (i) {
      if (i.cover) { i.v.dataset.frvc = "1"; cover(i.v, i.cs); }
      if (i.own) { var c = setup(i.v, i.boxStatic); if (c) map.set(i.v, c); }
    });
    if (!ro) requestAnimationFrame(function () { placeAll([].slice.call(posters.keys())); });
    window.addEventListener("resize", function () { placeAll([].slice.call(posters.keys())); });
    if (!("IntersectionObserver" in window)) { map.forEach(function (c) { c.play(); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        var c = map.get(e.target);
        if (!c) return;
        if (e.isIntersecting && e.intersectionRatio >= 0.35) c.play(); else c.pause();
      });
    }, { threshold: [0, 0.35, 0.6] });
    map.forEach(function (c, v) { v.pause(); io.observe(v); });
  }
  // Start after the first frame, when layout is already computed.
  function later() { requestAnimationFrame(function () { setTimeout(init, 0); }); }
  // posters go on right away (not after the first frame) so nothing shows black
  function start() {
    [].slice.call(document.querySelectorAll("video")).forEach(function (v) { if (!v.closest(".w-background-video") && !v.hasAttribute("data-frv-skip")) posterFor(v); });
    later();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
