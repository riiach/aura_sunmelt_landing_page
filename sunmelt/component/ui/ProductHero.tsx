"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import type { ReactNode } from "react";
import ProductCarousel from "./ProductCarousel";
import StoriesSection from "./StoriesSection";
import Footer from "../../layout/Footer";
import ContactPanel from "../../layout/ContactPanel";
import type { AboutSceneState, IntroPhase } from "./ProductCarousel";
import AboutSection, { IngredientsSection } from "./AboutSection";
import { aboutPhases, mobileAboutScrollProgress, mobileAboutCopyFade, aboutNavigationEase, aboutViewportMetrics, MANGO_READY } from "./product-carousel/aboutMath.mjs";
import styles from "./ProductCarousel.module.css";

/* Temporarily disabled for the white-background preview.
const palettes = [
    { name: "Mango Glow", colors: ["#e5a048", "#98531b"] },
    { name: "Peach Glow", colors: ["#e69c84", "#95534f"] },
    { name: "Grapefruit Fizz", colors: ["#e48d82", "#a04542"] },
    { name: "Pomegranate Aura", colors: ["#dc8eae", "#8b3658"] },
    { name: "Grape Aura", colors: ["#bca1d6", "#6d4b89"] },
];
*/

/* Temporarily disabled for the plain white hero preview.
// Uploaded background artwork is stored in public/backgrounds.
// Keep the existing grapefruit can until its replacement lychee artwork is supplied.
const imageBackgrounds = ["mango", "grape", "peach", "pomegranate", "lychee"] as const;

const backgroundFor = (name: string) => {
    const flavor = name.toLowerCase().split(" ")[0];
    return flavor === "grapefruit" ? "lychee" : flavor;
};
*/

interface ProductHeroProps {
    header: ReactNode;
}

const ProductHero = ({ header }: ProductHeroProps) => {
    // const [activeProduct, setActiveProduct] = useState("Grapefruit Fizz");
    // const activeBackground = backgroundFor(activeProduct);
    const [introPhase, setIntroPhase] = useState<IntroPhase>("lineup");
    const frameRef = useRef<HTMLDivElement>(null);
    const trackRef = useRef<HTMLDivElement>(null);
    const tileRef = useRef<HTMLDivElement>(null);
    const ingredientsRef = useRef<HTMLDivElement>(null);
    const aboutState = useRef<AboutSceneState>({ progress: 0, target: null, ingredientsTarget: null, returnToMango: false, preparing: false, failed: false });
    const [aboutInteractive, setAboutInteractive] = useState(false);
    const [contactOpen, setContactOpen] = useState(false);
    const closeContact = useCallback(() => setContactOpen(false), []);
    useEffect(() => {
        const root = trackRef.current, frame = frameRef.current;
        if (!root || !frame) return;
        const about = root.querySelector<HTMLElement>("#about");
        const stories = root.querySelector<HTMLElement>("#section-four");
        const aboutStart = root.querySelector<HTMLElement>("[data-about-start]");
        const ingredientsStart = root.querySelector<HTMLElement>("[data-ingredients-stop]");
        const storiesPanel = root.querySelector<HTMLElement>("[data-stories-panel]");
        const storiesSlot = root.querySelector<HTMLElement>("[data-stories-slot]");
        const storiesRail = stories?.querySelector<HTMLElement>("#stories-rail");
        if (!storiesRail || !about || !stories || !storiesPanel || !storiesSlot || !aboutStart || !ingredientsStart) return;
        const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
        const mobile = window.matchMedia("(max-width: 767px)");
        const touchViewport = window.matchMedia("(any-pointer: coarse)");
        const state = aboutState.current;
        const html = document.documentElement;
        let scheduled = 0, navigationFrame = 0;
        let sectionStep: ((time: number, deltaMs: number) => void) | null = null;
        const navigating = () => Boolean(navigationFrame || sectionStep);
        let followSection: HTMLElement | null = null;
        let alignedScrollY: number | null = null;
        let pendingSection: HTMLElement | null = null;
        const visual = window.visualViewport;
        let locked = false, prepared = false, entered = false;
        let priorOverflow = "", priorGutter = "";
        let safetyTimer: ReturnType<typeof setTimeout> | undefined;
        const overlayVisible = () => html.hasAttribute("data-modal-scroll-lock") || Boolean(root.querySelector("dialog[open]"));
        let slide: Animation | null = null;
        let finishSlide: (() => void) | null = null;
        const top = () => window.scrollY + root.getBoundingClientRect().top;
        const aboutTop = () => window.scrollY + aboutStart.getBoundingClientRect().top;
        const visualTop = () => !touchViewport.matches && visual && Math.abs(visual.scale - 1) < .01 ? visual.offsetTop : 0;
        const aboutRemaining = () => aboutStart.getBoundingClientRect().top - visualTop();
        const sectionDestination = (section: HTMLElement) =>
            Math.max(0, Math.min(html.scrollHeight - html.clientHeight,
                window.scrollY + section.getBoundingClientRect().top - visualTop()));
        const scrollRange = () => Math.max(1, aboutTop() - top());
        const pinToHero = () => window.scrollTo({ top: top(), behavior: "instant" });
        const syncViewport = () => {
            const { visibleHeight, scrollHeight } = aboutViewportMetrics(
                window.innerHeight, html.clientHeight, visual?.height,
                visual?.scale, visual?.offsetTop,
            );
            // Touch browsers can resize the visual viewport during a
            // swipe. Keep the section geometry tied to the stable hero frame
            // so the ice-grid destination does not jump mid-gesture.
            const stableTouchHeight = Math.max(1, frame.clientHeight);
            for (const [key, value] of [
                ["--about-view-height", `${touchViewport.matches ? stableTouchHeight : visibleHeight}px`],
                ["--about-scroll-height", `${touchViewport.matches ? stableTouchHeight : scrollHeight}px`],
            ]) {
                if (root.style.getPropertyValue(key) !== value) root.style.setProperty(key, value);
            }
        };
        const alignSection = (section: HTMLElement) => {
            const target = sectionDestination(section);
            if (Math.abs(window.scrollY - target) > 1) {
                window.scrollTo({ top: target, behavior: "instant" });
            }
            alignedScrollY = window.scrollY;
            schedule();
        };
        const cancelNavigation = () => {
            if (sectionStep) gsap.ticker.remove(sectionStep);
            sectionStep = null;
            if (navigationFrame) cancelAnimationFrame(navigationFrame);
            navigationFrame = 0;
            followSection = null;
            alignedScrollY = null;
        };
        const scrollToSection = (section: HTMLElement, duration = mobile.matches ? 1100 : 1450) => {
            cancelNavigation();
            followSection = section;
            syncViewport();
            const from = window.scrollY;
            const target = sectionDestination(section);
            if (motion.matches || Math.abs(from - target) <= 1) {
                alignSection(section);
                return;
            }
            let elapsed = 0;
            sectionStep = (_time, deltaMs) => {
                // After a slow WebGL frame, continue from the last painted pose.
                elapsed += Math.min(deltaMs, 32);
                const progress = Math.min(1, elapsed / duration);
                window.scrollTo({
                    top: from + (target - from) * aboutNavigationEase(progress),
                    behavior: "instant",
                });
                if (scheduled) cancelAnimationFrame(scheduled);
                update();
                if (progress === 1 && sectionStep) {
                    gsap.ticker.remove(sectionStep);
                    sectionStep = null;
                    syncViewport();
                    alignSection(section);
                }
            };
            // Publish the section position before the carousel renders on this tick.
            gsap.ticker.add(sectionStep, false, true);
        };
        const unlock = () => {
            clearTimeout(safetyTimer);
            if (!locked) return;
            locked = false;
            html.style.overflowY = priorOverflow;
            html.style.scrollbarGutter = priorGutter;
            root.removeAttribute("data-scroll-locked");
        };
        const publish = (progress: number) => {
            const phases = aboutPhases(progress);
            state.progress = progress;
            state.target = tileRef.current;
            state.ingredientsTarget = ingredientsRef.current;
            root.style.setProperty("--about-land", String(phases.land));
            // Keep About readable even when WebGL cannot render the transition.
            if (state.failed) {
                root.style.setProperty("--about-content-fade", String(phases.reveal));
                root.style.setProperty("--about-copy-fade", String(mobileAboutCopyFade(progress)));
            }
            const interactive = progress >= .985;
            root.dataset.aboutActive = String(interactive);
            setAboutInteractive(interactive);
        };
        const completePreparation = () => {
            if (!locked) return;
            state.preparing = false;
            prepared = true;
            publish(MANGO_READY);
            pinToHero();
            unlock();
            if (pendingSection) {
                const section = pendingSection;
                pendingSection = null;
                scrollToSection(section === about ? aboutStart : section);
            }
        };
        state.onPrepared = completePreparation;
        const beginPreparation = () => {
            if (locked || prepared) return;
            if (state.failed) { prepared = true; return; }
            priorOverflow = html.style.overflowY;
            priorGutter = html.style.scrollbarGutter;
            html.style.scrollbarGutter = "stable";
            html.style.overflowY = "hidden";
            locked = true;
            state.preparing = true;
            root.dataset.scrollLocked = "true";
            pinToHero();
            safetyTimer = setTimeout(() => {
                state.failed = true;
                completePreparation();
            }, 12000);
        };
        const update = () => {
            scheduled = 0;
            state.target = tileRef.current;
            state.ingredientsTarget = ingredientsRef.current;
            if (slide || overlayVisible()) return;
            if (locked) {
                if (Math.abs(root.getBoundingClientRect().top) > 1) pinToHero();
                return;
            }
            const remaining = aboutRemaining();
            const raw = Math.abs(root.getBoundingClientRect().top - visualTop()) <= 2
                ? 0 : remaining <= 1 ? 1 : Math.max(0, Math.min(1, 1 - remaining / scrollRange()));
            // Native scrolling drives the animation until a section is reached.
            const wasEntered = entered;
            prepared = raw > 0;
            entered = prepared;
            state.returnToMango = !mobile.matches && wasEntered && !entered;
            publish(motion.matches && raw > 0 ? 1 : mobileAboutScrollProgress(raw, mobile.matches));
        };
        const schedule = () => { if (!scheduled) scheduled = requestAnimationFrame(update); };
        const stops = [aboutStart, ingredientsStart, storiesSlot];
        const atStoriesPin = () => Math.abs(window.scrollY - sectionDestination(storiesSlot)) <= 1;
        const railEnd = () => Math.max(0, storiesRail.scrollWidth - storiesRail.clientWidth);
        const storiesRemaining = () => railEnd() - storiesRail.scrollLeft;
        let heldStop = -1;
        let gestureConsumed = false;
        let gestureDistance = 0;
        let trackingScroll = false;
        let lastWheelTime = -Infinity;
        let touchPoint: Touch | undefined;
        let touchAxis: "x" | "y" | null = null;
        let touchTime = 0, touchVelocity = 0;
        let glide: gsap.core.Tween | undefined;
        const stopGlide = () => { glide?.kill(); glide = undefined; };
        const resetGesture = () => {
            gestureConsumed = false;
            gestureDistance = 0;
        };
        const leaveStops = () => {
            storiesRail.removeAttribute("data-page-scrolling");
            stopGlide();
            heldStop = -1;
            trackingScroll = false;
            resetGesture();
        };
        const hold = (index: number) => {
            stopGlide();
            heldStop = index;
            gestureConsumed = true;
            gestureDistance = 0;
            const remaining = sectionDestination(stops[index]) - window.scrollY;
            if (remaining > 1) {
                scrollToSection(stops[index], Math.min(600, 60 + remaining * 0.65));
            } else alignSection(stops[index]);
        };
        const crossedStop = (from: number, to: number) =>
            stops.findIndex(stop => {
                const y = sectionDestination(stop);
                return from < y && to >= y;
            });
        const handleDelta = (delta: number) => {
            if (!delta) return false;
            if (!navigating() && atStoriesPin() && delta > 0) {
                if (gestureConsumed) return true;
                if (storiesRemaining() > 1) {
                    heldStop = stops.length - 1;
                    storiesRail.dataset.pageScrolling = "true";
                    const end = railEnd();
                    const next = Math.min(end, storiesRail.scrollLeft + delta);
                    storiesRail.scrollLeft = end - next <= 1 ? end : next;
                    // Discard momentum at the end. The next gesture resumes page scrolling.
                    if (storiesRemaining() <= 1) gestureConsumed = true;
                    return true;
                }
                leaveStops();
                return false;
            }
            if (!trackingScroll && !navigating() && heldStop < 0 && delta > 0) {
                // A menu link or restored scroll position may already be at a pin.
                heldStop = stops.findIndex(stop => Math.abs(window.scrollY - sectionDestination(stop)) <= 1);
            }
            trackingScroll = true;
            if (heldStop >= 0) {
                if (navigating()) gestureConsumed = true;
                if (gestureConsumed) return true;
                if (delta < 0 || heldStop === stops.length - 1) {
                    leaveStops();
                } else {
                    gestureDistance += delta;
                    if (gestureDistance >= 40) {
                        heldStop++;
                        gestureConsumed = true;
                        gestureDistance = 0;
                        scrollToSection(stops[heldStop]);
                    }
                    return true;
                }
            }
            cancelNavigation();
            const index = delta > 0 ? crossedStop(window.scrollY, window.scrollY + delta) : -1;
            if (index >= 0) hold(index);
            else {
                if (window.scrollY >= sectionDestination(storiesSlot) && delta > 0) return false;
                window.scrollBy({ top: delta, behavior: "instant" });
            }
            return true;
        };
        const ignoreGesture = (target: EventTarget | null) =>
            overlayVisible() || (target as Element | null)?.closest?.('nav[aria-label="Mobile navigation"], [data-rotate-control]');
        const onWheel = (event: WheelEvent) => {
            if (ignoreGesture(event.target) || event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
            if (slide || locked) { if (event.cancelable) event.preventDefault(); return; }
            // WheelEvent has no gesture-end flag. Each momentum event extends the quiet period.
            stopGlide();
            const now = event.timeStamp;
            if (now - lastWheelTime > 180) resetGesture();
            lastWheelTime = now;
            const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
            if (event.cancelable && handleDelta(event.deltaY * unit)) event.preventDefault();
        };
        const onTouchStart = (event: TouchEvent) => {
            stopGlide();
            touchPoint = undefined;
            touchAxis = null;
            touchVelocity = 0;
            if (event.touches.length !== 1 || ignoreGesture(event.target) || slide || locked) return;
            // At the rail end, leave the next swipe to native page scrolling.
            if (!navigating() && window.scrollY >= sectionDestination(storiesSlot) - 1 &&
                (!atStoriesPin() || storiesRemaining() <= 1)) {
                leaveStops();
                cancelNavigation();
                return;
            }
            touchPoint = event.touches[0];
            touchTime = event.timeStamp;
            resetGesture();
            if (heldStop < 0) cancelNavigation();
        };
        const onTouchMove = (event: TouchEvent) => {
            if (event.touches.length !== 1 || ignoreGesture(event.target)) return;
            if ((event.target as Element | null)?.closest?.('[data-rotating="true"]')) {
                touchPoint = undefined;
                if (event.cancelable) event.preventDefault();
                return;
            }
            if (!touchPoint) return;
            const point = event.touches[0];
            const delta = touchPoint.clientY - point.clientY;
            const dx = touchPoint.clientX - point.clientX;
            if (!touchAxis) {
                if (Math.max(Math.abs(delta), Math.abs(dx)) < 2) return;
                touchAxis = Math.abs(delta) >= Math.abs(dx) ? "y" : "x";
            }
            touchPoint = point;
            if (touchAxis !== "y" || !event.cancelable) return;
            touchVelocity = delta / Math.max(8, event.timeStamp - touchTime);
            touchTime = event.timeStamp;
            if (handleDelta(delta)) event.preventDefault();
        };
        const onTouchEnd = (event: TouchEvent) => {
            const coast = touchPoint && touchAxis === "y" && heldStop < 0 && !navigating() &&
                event.type === "touchend" && event.timeStamp - touchTime < 90 && !motion.matches;
            touchPoint = undefined;
            if (!coast || Math.abs(touchVelocity) < 0.25) return;
            const travel = { distance: 0 };
            let applied = 0;
            glide = gsap.to(travel, {
                distance: Math.max(-frame.clientHeight, Math.min(frame.clientHeight, touchVelocity * 150)),
                duration: 0.32, ease: "power2.out",
                onUpdate: () => {
                    const delta = travel.distance - applied;
                    applied = travel.distance;
                    handleDelta(delta);
                },
            });
        };

        const scrollToHome = () => {
            cancelNavigation();
            pendingSection = null;
            if (locked || state.preparing) {
                unlock();
                state.preparing = false;
            }
            // Retain the scroll-driven reverse transition, including a click
            // that interrupts preparation before the first scroll frame.
            if (prepared || state.progress > 0) {
                prepared = true;
                entered = true;
            }
            const from = window.scrollY;
            const destination = Math.max(0, top());
            const finish = () => {
                navigationFrame = 0;
                window.scrollTo({ top: Math.max(0, top()), behavior: "instant" });
                entered = false;
                prepared = false;
                state.returnToMango = true;
                publish(0);
                schedule();
            };
            if (motion.matches || Math.abs(from - destination) <= 1) {
                finish();
                return;
            }
            const started = performance.now();
            const step = (now: number) => {
                const progress = Math.min(1, (now - started) / (mobile.matches ? 1100 : 1450));
                window.scrollTo({
                    top: from + (Math.max(0, top()) - from) * aboutNavigationEase(progress),
                    behavior: "instant",
                });
                schedule();
                if (progress < 1) navigationFrame = requestAnimationFrame(step);
                else finish();
            };
            navigationFrame = requestAnimationFrame(step);
        };
        // Direct Stories navigation uses the actual stories panel as a
        // sliding cover. Its slot preserves the document height while fixed.
        // On return, place the destination and its can behind the cover
        // before revealing it, rather than passing through Ingredients.
        const directStoriesSlide = (opening: boolean, returnTo: "home" | "about" = "home") => {
            finishSlide?.();
            cancelNavigation();
            pendingSection = null;
            if (locked) unlock();
            state.preparing = false;
            const panelRect = storiesPanel.getBoundingClientRect();
            const viewportHeight = Math.max(window.innerHeight, html.clientHeight);
            const startY = opening ? viewportHeight : panelRect.top;
            const endY = opening ? visualTop() : viewportHeight;
            storiesSlot.style.height = `${panelRect.height}px`;
            storiesPanel.style.setProperty("--stories-slide-width", `${panelRect.width}px`);
            storiesPanel.style.setProperty("--stories-slide-left", `${panelRect.left}px`);
            root.dataset.storiesDestination = opening ? "stories" : returnTo;
            root.dataset.storiesSlide = "true";
            storiesPanel.style.transform = `translate3d(0,${startY}px,0)`;

            const placeDestination = () => {
                const returningToAbout = returnTo === "about";
                prepared = returningToAbout;
                entered = returningToAbout;
                state.returnToMango = false;
                state.snapToProgress = true;
                publish(returningToAbout ? 1 : 0);
                if (returningToAbout) alignSection(aboutStart);
                else pinToHero();
            };
            if (!opening) placeDestination();

            const finish = () => {
                const animation = slide;
                slide = null;
                finishSlide = null;
                if (animation) {
                    animation.onfinish = null;
                    animation.cancel();
                }
                root.removeAttribute("data-stories-slide");
                storiesPanel.style.removeProperty("--stories-slide-width");
                storiesPanel.style.removeProperty("--stories-slide-left");
                storiesPanel.style.removeProperty("transform");
                storiesSlot.style.removeProperty("height");
                if (opening) {
                    prepared = true;
                    entered = true;
                    state.snapToProgress = true;
                    publish(1);
                    alignSection(stories);
                } else {
                    placeDestination();
                    if (returnTo === "about") followSection = aboutStart;
                }
                syncViewport();
                // Clear the navigation override only after the real panel
                // has returned to flow and the destination has been aligned.
                root.removeAttribute("data-stories-destination");
                schedule();
            };
            finishSlide = finish;
            if (motion.matches || typeof storiesPanel.animate !== "function") {
                finish();
                return;
            }
            slide = storiesPanel.animate([
                { transform: `translate3d(0,${startY}px,0)` },
                { transform: `translate3d(0,${endY}px,0)` },
            ], { duration: 650, easing: "cubic-bezier(.22,1,.36,1)", fill: "forwards" });
            slide.onfinish = finish;
        };
        const onAboutLink = (event: MouseEvent) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const target = event.target as Element | null;
            if (target?.closest?.("dialog")) return;
            if (target?.closest?.('a[data-home-link], a[data-about-link], a[href="#home"], a[href="#section-four"], a[href="#contact"]')) leaveStops();
            if (target?.closest?.('a[href="#contact"]')) {
                event.preventDefault();
                finishSlide?.();
                cancelNavigation();
                pendingSection = null;
                if (locked) unlock();
                state.preparing = false;
                setContactOpen(true);
                return;
            }
            finishSlide?.();
            const anchor = target?.closest?.('a[data-about-link], a[href="#section-four"]');
            if (!anchor) {
                if ((event.target as Element | null)?.closest?.('a[href="#home"], a[data-home-link]')) {
                    event.preventDefault();
                    const midpoint = visualTop() + (visual?.height || window.innerHeight) / 2;
                    if (stories.getBoundingClientRect().top <= midpoint) directStoriesSlide(false);
                    else scrollToHome();
                }
                return;
            }
            const section = anchor.getAttribute("href") === "#section-four"
                ? stories : about;
            if (!section) return;
            event.preventDefault();
            const midpoint = visualTop() + (visual?.height || window.innerHeight) / 2;
            if (section === stories && aboutStart.getBoundingClientRect().top > midpoint) {
                directStoriesSlide(true);
                return;
            }
            if (section === about && stories.getBoundingClientRect().top <= midpoint) {
                directStoriesSlide(false, "about");
                return;
            }
            pendingSection = null;
            scrollToSection(section === about ? aboutStart : section);
        };
        // Only correct an explicit menu arrival if the user is still there.
        // VisualViewport scroll events include Safari rubber-band offsets;
        // they must not resize sections or trigger another document scroll.
        const onDocumentScroll = () => {
            if (overlayVisible()) return;
            if (!navigating() && followSection && alignedScrollY !== null &&
                Math.abs(window.scrollY - alignedScrollY) > 4) {
                followSection = null;
                alignedScrollY = null;
            }
            schedule();
        };
        const onViewportChange = () => {
            if (sectionStep || slide || overlayVisible()) return;
            const stillAtArrival = alignedScrollY !== null &&
                Math.abs(window.scrollY - alignedScrollY) <= 4;
            // Do not recalculate the section dimensions during out-of-bounds
            // elastic scrolling on older Safari versions.
            const maxY = Math.max(0, html.scrollHeight - html.clientHeight);
            if (window.scrollY < -1 || window.scrollY > maxY + 1) {
                schedule();
                return;
            }
            syncViewport();
            if (followSection && !navigating() && !locked && stillAtArrival) {
                alignSection(followSection);
            } else schedule();
        };
        const onPointerDown = (event: PointerEvent) => {
            if (event.pointerType === "mouse" && event.clientX >= html.clientWidth) {
                leaveStops();
                cancelNavigation();
            }
        };
        const onScrollKey = (event: KeyboardEvent) => {
            if (overlayVisible()) return;
            if (["ArrowUp", "ArrowDown", "PageUp", "PageDown", "Home", "End", " "].includes(event.key)
                && !(event.target as Element | null)?.closest?.("button, input, textarea, select, [contenteditable]")) {
                if (slide || locked) { event.preventDefault(); return; }
                const forwardStep = event.key === "ArrowDown" ? 40
                    : event.key === "PageDown" || (event.key === " " && !event.shiftKey) ? frame.clientHeight * .8 : 0;
                if (forwardStep && atStoriesPin() && storiesRemaining() > 1 && !event.defaultPrevented) {
                    resetGesture();
                    if (handleDelta(forwardStep)) event.preventDefault();
                    return;
                }
                leaveStops();
                cancelNavigation();
            }
        };
        const observer = new ResizeObserver(onViewportChange);
        observer.observe(root);
        observer.observe(frame);
        observer.observe(about);
        const ingredients = root.querySelector<HTMLElement>("#ingredients");
        if (ingredients) observer.observe(ingredients);
        window.addEventListener("scroll", onDocumentScroll, { passive: true });
        window.addEventListener("sunmelt:modal-scroll-unlocked", schedule);
        window.addEventListener("resize", onViewportChange, { passive: true });
        visual?.addEventListener("resize", onViewportChange, { passive: true });
        visual?.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("pointerdown", onPointerDown);
        window.addEventListener("keydown", onScrollKey);
        syncViewport();
        window.addEventListener("wheel", onWheel, { passive: false });
        window.addEventListener("touchstart", onTouchStart, { passive: true });
        root.dataset.gesturePins = "true";
        window.addEventListener("touchend", onTouchEnd);
        window.addEventListener("touchcancel", onTouchEnd);
        window.addEventListener("touchmove", onTouchMove, { passive: false });
        root.addEventListener("click", onAboutLink, true);
        motion.addEventListener("change", schedule);
        // The layout's early script clears reload anchors before hydration.
        // Pin once more before deriving the initial 3D scene from scroll position.
        const navigation = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (navigation?.type === "reload" || (!navigation && performance.navigation?.type === 1)) {
            window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        }
        update();
        return () => {
            if (slide) {
                slide.onfinish = null;
                slide.cancel();
                slide = null;
            }
            finishSlide = null;
            root.removeAttribute("data-stories-slide");
            root.removeAttribute("data-stories-destination");
            storiesPanel.style.removeProperty("transform");
            storiesPanel.style.removeProperty("--stories-slide-width");
            storiesPanel.style.removeProperty("--stories-slide-left");
            storiesSlot.style.removeProperty("height");
            unlock();
            state.preparing = false;
            state.onPrepared = undefined;
            cancelAnimationFrame(scheduled);
            cancelNavigation();
            observer.disconnect();
            window.removeEventListener("scroll", onDocumentScroll);
            window.removeEventListener("sunmelt:modal-scroll-unlocked", schedule);
            window.removeEventListener("resize", onViewportChange);
            visual?.removeEventListener("resize", onViewportChange);
            visual?.removeEventListener("scroll", schedule);
            window.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("keydown", onScrollKey);
            window.removeEventListener("wheel", onWheel);
            window.removeEventListener("touchstart", onTouchStart);
            stopGlide();
            storiesRail.removeAttribute("data-page-scrolling");
            delete root.dataset.gesturePins;
            window.removeEventListener("touchend", onTouchEnd);
            window.removeEventListener("touchcancel", onTouchEnd);
            window.removeEventListener("touchmove", onTouchMove);
            root.removeEventListener("click", onAboutLink, true);
            motion.removeEventListener("change", schedule);
        };
    }, []);
    const syncIntroProgress = useCallback((progress: number) => {
        trackRef.current?.style.setProperty("--intro-progress", String(Math.max(0, Math.min(1, progress))));
    }, []);

    return (
        <div id="home" ref={trackRef} className={styles.aboutTrack} data-intro-phase={introPhase}>
            <main>
                <h1 className="sr-only">VERDE Sparkling Botanical Soda</h1>
                <div className={styles.sceneTrack}>
                    <div className={styles.sections}>
                        <div ref={frameRef} className={styles.frame}>
                            {/* Hero background preview: artwork and glass flutes disabled together.
                            <div className={styles.backdrop} aria-hidden="true">
                                {imageBackgrounds.map(flavor => (
                                    <div key={flavor}
                                         className={styles.imageBackground}
                                         style={{
                                             opacity: activeBackground === flavor ? 1 : 0,
                                             backgroundImage: `url("${process.env.NEXT_PUBLIC_BASE_PATH || ""}/backgrounds/${flavor}.webp")`,
                                         }}
                                    />
                                ))}
                            </div>
                            */}
                        </div>
                        <div data-about-start aria-hidden="true" />
                        <div className={styles.aboutPinTrack}>
                            <AboutSection tileRef={tileRef} interactive={aboutInteractive} />
                        </div>
                        <div data-ingredients-stop aria-hidden="true" style={{ height: 0 }} />
                        <IngredientsSection tileRef={ingredientsRef} interactive={aboutInteractive} />
                        <div className={styles.ingredientsHold} aria-hidden="true" />
                    </div>
                    <ProductCarousel
                        onIntroPhase={setIntroPhase}
                        onIntroProgress={syncIntroProgress}
                        aboutState={aboutState}
                        aboutInteractive={aboutInteractive}
                    />
                </div>
                <div className={styles.storiesAndFooter}>
                    <div data-stories-slot>
                        <div data-stories-panel className={styles.storiesPanel}>
                            <StoriesSection className={styles.emptySection} />
                        </div>
                    </div>
                    <Footer />
                </div>
            </main>
            <div className={styles.headerReveal} inert={introPhase !== "active"}>
                {header}
            </div>
            <ContactPanel open={contactOpen} onClose={closeContact} />
        </div>
    );
};

export default ProductHero;
