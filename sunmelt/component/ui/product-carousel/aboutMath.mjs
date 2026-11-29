import { wrap } from "./carouselMath.mjs";

const clamp = value => Math.max(0, Math.min(1, value));
const ease = (p, start, end) => {
    const t = clamp((p - start) / (end - start));
    return t * t * (3 - 2 * t);
};

export const MANGO_READY = .46;

export const aboutPhases = progress => ({
    settle: ease(progress, 0, .18),
    travel: ease(progress, .18, .46),
    fade: ease(progress, MANGO_READY, .68),
    land: ease(progress, .68, 1),
    // Delay About content until the outgoing cans are mostly transparent.
    reveal: ease(progress, .60, .90),
});

export const nearestFlavorPosition = (position, index, count) =>
    position + wrap(index - position, count);

export const preparationDuration = distance => ({
    settle: .32,
    travel: distance < .001 ? 0 : .25 + .23 * distance,
});
export const preparationProgress = (elapsed, duration) => {
    if (elapsed < duration.settle) return .18 * clamp(elapsed / duration.settle);
    if (!duration.travel) return MANGO_READY;
    return .18 + (MANGO_READY - .18) * clamp((elapsed - duration.settle) / duration.travel);
};
export const aboutScrollProgress = raw => MANGO_READY + (1 - MANGO_READY) * clamp(raw);

// Smooth, symmetric easing for menu-triggered scrolling; manual scroll is unchanged.
export const aboutNavigationEase = progress => ease(progress, 0, 1);

// Forward scroll stays directly responsive. Returning toward the hero is
// rate-limited and eases into its final pose even after a large wheel delta.
export const advanceAboutProgress = (current, target, dt, immediate = false) => {
    const next = clamp(target);
    if (immediate || next >= current) return next;
    const gap = current - next;
    if (gap < .001) return next;
    const step = Math.min(.78 * Math.max(0, dt), gap * (1 - Math.exp(-4.5 * Math.max(0, dt))));
    return Math.max(next, current - step);
};

// The layout viewport can remain taller than the visible area in iPadOS.
// Reserve enough document height to reach the section, but center its content
// in the currently visible viewport. Ignore pinch zoom when sizing the layout.
export const aboutViewportMetrics = (innerHeight, clientHeight, visualHeight, scale = 1, offsetTop = 0) => {
    const layoutHeight = Math.max(1, innerHeight, clientHeight);
    const useVisual = Number.isFinite(visualHeight) && visualHeight > 0 && Math.abs(scale - 1) < .01;
    const visibleHeight = Math.max(1, Math.round(useVisual ? visualHeight : innerHeight || clientHeight));
    return {
        visibleHeight,
        scrollHeight: Math.ceil(Math.max(layoutHeight, visibleHeight + (useVisual ? Math.max(0, offsetTop) : 0))),
    };
};

// Second About transition uses the live section offsets so it reverses naturally.
export const ingredientsScrollProgress = (aboutTop, ingredientsTop, viewportTop = 0) => {
    const distance = ingredientsTop - aboutTop;
    return distance > 0 ? clamp((viewportTop - aboutTop) / distance) : 0;
};
export const ingredientsRotationProgress = progress => ease(progress, .08, .86);

// On phones, limit only the forward landing spin. The scroll-driven position
// and reverse motion remain unchanged. A full turn takes at least ~.9s.
export const advanceMobileLandingSpin = (current, target, dt, immediate = false) => {
    const next = clamp(target);
    if (immediate || next <= current) return next;
    return Math.min(next, current + 1.1 * Math.max(0, dt));
};

// During reverse animation, the scroll position can reach Home before the
// eased can pose does. Do not keep chasing an offscreen About tile downward.
export const reverseLandingTargetY = (centerY, sectionTop, viewportTop, reversing) =>
    reversing ? centerY - Math.max(0, sectionTop - viewportTop) : centerY;

// Phones use one continuous native gesture, including the initial centering.
// No scroll lock or independent rotation timer competes with touch momentum.
export const mobileAboutScrollProgress = (raw, mobile = true) => {
    const p = clamp(raw);
    const center = mobile ? .24 : .32;
    const fade = mobile ? .43 : .54;
    if (p <= center) return MANGO_READY * p / center;
    if (p <= fade) return MANGO_READY + (.68 - MANGO_READY) * (p - center) / (fade - center);
    return .68 + .32 * (p - fade) / (1 - fade);
};

// A boundary is eligible only once native scrolling reaches or crosses it.
 // No threshold, anticipation or nearest-section attraction.
/** @param {number[]} stops
 * @param {number} previous
 * @param {number} current
 * @param {number | null} [excluded]
 * @returns {number | null}
 */
export const crossedPinBoundary = (stops, previous, current, excluded = null) => {
    if (current === previous) return null;
    const candidates = stops.filter(stop => {
        if (excluded !== null && Math.abs(stop - excluded) < 1) return false;
        return current > previous ? previous < stop && current >= stop : previous > stop && current <= stop;
    });
    if (!candidates.length) return null;
    return current > previous ? Math.min(...candidates) : Math.max(...candidates);
};

// Mobile: spread the full landing turn evenly over its scroll interval,
// with short ramps at both ends instead of a second cubic acceleration.
export const mobileLandingTurn = progress => {
    const p = clamp((progress - .68) / .32);
    const ramp = .12;
    if (p < ramp) return p * p / (2 * ramp * (1 - ramp));
    if (p > 1 - ramp) return 1 - (1 - p) ** 2 / (2 * ramp * (1 - ramp));
    return (p - ramp / 2) / (1 - ramp);
};
// The copy must not appear underneath the departing can. Reveal it near
// the end of the landing while retaining the glass artwork's original fade.
export const mobileAboutCopyFade = progress => ease(progress, .89, .99);
