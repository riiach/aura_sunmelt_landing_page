"use client";

import { useEffect, useRef, useState } from "react";
import { gsap } from "gsap";
import styles from "./StoriesSection.module.css";
import ArticlePanel from "./ArticlePanel";
import { stories, storyImage, type Story } from "./stories";

const StoriesSection = ({ className }: { className?: string }) => {
    const railRef = useRef<HTMLDivElement>(null);
    const indicatorRef = useRef<HTMLDivElement>(null);
    const moveRef = useRef<(direction: -1 | 1) => void>(() => {});
    const cancelSnapRef = useRef<() => void>(() => {});
    const [edges, setEdges] = useState({ start: true, end: false });
    const [selectedStory, setSelectedStory] = useState<Story | null>(null);
    const [articleOpen, setArticleOpen] = useState(false);
    useEffect(() => {
        const slug = new URLSearchParams(window.location.search).get("story");
        const story = stories.find(item => item.slug === slug);
        if (!story) return;
        const frame = requestAnimationFrame(() => {
            setSelectedStory(story);
            setArticleOpen(true);
        });
        return () => cancelAnimationFrame(frame);
    }, []);
    const closeArticle = () => {
        setArticleOpen(false);
        const url = new URL(window.location.href);
        if (url.searchParams.has("story")) {
            url.searchParams.delete("story");
            window.history.replaceState(window.history.state, "", url);
        }
    };

    useEffect(() => {
        const rail = railRef.current;
        if (!rail) return;
        const update = () => {
            const maxScroll = Math.max(0, rail.scrollWidth - rail.clientWidth);
            const position = Math.min(maxScroll, Math.max(0, rail.scrollLeft));
            const start = position <= 2;
            const end = maxScroll - position <= 2;
            const indicator = indicatorRef.current;
            if (indicator) {
                const fraction = rail.scrollWidth > 0 ? Math.min(1, rail.clientWidth / rail.scrollWidth) : 1;
                const progress = maxScroll > 0 ? position / maxScroll : 0;
                indicator.style.setProperty("--indicator-width", `${fraction * 100}%`);
                indicator.style.setProperty("--indicator-offset", `${progress * (1 - fraction) * 100}%`);
                indicator.hidden = maxScroll <= 2;
            }
            setEdges(previous => previous.start === start && previous.end === end ? previous : { start, end });
        };
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
        let tween: gsap.core.Tween | null = null;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let destination: number | null = null;
        let touching = false;
        let gesture: { id: number; x: number; y: number; start: number; axis: "pending" | "x" | "y" } | null = null;
        let suppressClick = false;
        const snapPoints = () => {
            const max = Math.max(0, rail.scrollWidth - rail.clientWidth);
            const cards = Array.from(rail.children);
            const first = cards[0]?.getBoundingClientRect().left ?? 0;
            return [...new Set([0, ...cards.map(card =>
                Math.max(0, Math.min(max, card.getBoundingClientRect().left - first))), max])].sort((a, b) => a - b);
        };
        const clearTimer = () => { clearTimeout(timer); timer = undefined; };
        const cancelSnap = () => {
            clearTimer();
            tween?.kill();
            tween = null;
            destination = null;
            rail.removeAttribute("data-gsap-scrolling");
        };
        const nearest = (points: number[], position: number) =>
            points.reduce((best, point) => Math.abs(point - position) < Math.abs(best - position) ? point : best, points[0]);
        const snapTo = (target: number) => {
            const from = rail.scrollLeft;
            cancelSnap();
            rail.dataset.gsapScrolling = "true";
            rail.scrollLeft = from;
            if (Math.abs(from - target) <= 1 || reduced.matches) {
                rail.scrollLeft = target;
                rail.removeAttribute("data-gsap-scrolling");
                update();
                return;
            }
            destination = target;
            rail.dataset.gsapScrolling = "true";
            const proxy = { x: from };
            tween = gsap.to(proxy, {
                x: target,
                duration: window.matchMedia("(max-width: 767px)").matches ? .32 : .48,
                ease: "power3.out",
                onUpdate: () => {
                    rail.scrollLeft = proxy.x;
                    update();
                },
                onComplete: () => {
                    rail.scrollLeft = target;
                    tween = null;
                    destination = null;
                    rail.removeAttribute("data-gsap-scrolling");
                    update();
                },
            });
        };
        const settle = () => {
            clearTimer();
            if (rail.hasAttribute("data-page-scrolling") || touching || tween || document.querySelector("dialog[open]")) return;
            const target = nearest(snapPoints(), rail.scrollLeft);
            if (Math.abs(target - rail.scrollLeft) > 1) snapTo(target);
        };
        const queueSnap = () => {
            clearTimer();
            if (!touching && !tween) timer = setTimeout(settle, 180);
        };
        const onScroll = () => {
            update();
            if (!tween) queueSnap();
        };
        const onWheel = (event: WheelEvent) => {
            cancelSnap();
            if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) rail.removeAttribute("data-page-scrolling");
        };
        const onPointerDown = (event: PointerEvent) => {
            if (!event.isPrimary || event.button !== 0) return;
            const start = rail.scrollLeft;
            rail.removeAttribute("data-page-scrolling");
            cancelSnap();
            suppressClick = false;
            // Touch and pen retain native horizontal momentum and CSS snap.
            // Only a mouse needs an explicit drag implementation.
            if (event.pointerType !== "mouse") return;
            touching = true;
            gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, start, axis: "pending" };
        };
        const onPointerMove = (event: PointerEvent) => {
            if (!gesture || event.pointerId !== gesture.id) return;
            const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
            if (gesture.axis === "pending") {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
                gesture.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
                if (gesture.axis === "x") {
                    rail.dataset.gsapScrolling = "true";
                    rail.setPointerCapture(event.pointerId);
                    rail.dataset.dragging = "true";
                    suppressClick = true;
                }
            }
            if (gesture.axis !== "x") return;
            if (event.cancelable) event.preventDefault();
            rail.scrollLeft = gesture.start - dx;
            update();
        };
        const finishPointer = (event: PointerEvent) => {
            if (!gesture || event.pointerId !== gesture.id) return;
            const drag = gesture;
            gesture = null;
            touching = false;
            rail.removeAttribute("data-dragging");
            if (rail.hasPointerCapture(event.pointerId)) rail.releasePointerCapture(event.pointerId);
            if (drag.axis === "x") {
                const points = snapPoints();
                const origin = nearest(points, drag.start);
                const shift = rail.scrollLeft - drag.start;
                const step = Math.abs(shift) > 28 ? Math.sign(shift) : 0;
                const nearestPoint = nearest(points, rail.scrollLeft);
                const index = points.indexOf(origin);
                const target = nearestPoint === origin && step
                    ? points[Math.max(0, Math.min(points.length - 1, index + step))]
                    : nearestPoint;
                snapTo(target);
            } else queueSnap();
        };
        const onTouchStart = () => { cancelSnap(); touching = true; suppressClick = false; };
        const onTouchEnd = (event: TouchEvent) => {
            touching = event.touches.length > 0;
            if (!touching) queueSnap();
        };
        const preventNativeDrag = (event: DragEvent) => event.preventDefault();
        const onClickCapture = (event: MouseEvent) => {
            if (!suppressClick) return;
            suppressClick = false;
            if (event.detail !== 0) { event.preventDefault(); event.stopPropagation(); }
        };
        const onScrollEnd = () => { if (!touching && !tween) settle(); };
        moveRef.current = direction => {
            const points = snapPoints();
            const position = destination ?? rail.scrollLeft;
            const target = direction === 1
                ? points.find(point => point > position + 2) ?? points[points.length - 1]
                : [...points].reverse().find(point => point < position - 2) ?? points[0];
            rail.removeAttribute("data-page-scrolling");
            snapTo(target);
        };
        cancelSnapRef.current = cancelSnap;
        const observer = new ResizeObserver(() => { cancelSnap(); update(); });
        observer.observe(rail);
        if (rail.firstElementChild) observer.observe(rail.firstElementChild);
        rail.addEventListener("scroll", onScroll, { passive: true });
        rail.addEventListener("scrollend", onScrollEnd);
        rail.addEventListener("wheel", onWheel, { passive: true });
        rail.addEventListener("pointerdown", onPointerDown, { passive: true });
        window.addEventListener("pointermove", onPointerMove, { passive: false });
        window.addEventListener("pointerup", finishPointer);
        window.addEventListener("pointercancel", finishPointer);
        rail.addEventListener("touchstart", onTouchStart, { passive: true });
        rail.addEventListener("touchend", onTouchEnd, { passive: true });
        rail.addEventListener("touchcancel", onTouchEnd, { passive: true });
        rail.addEventListener("dragstart", preventNativeDrag);
        rail.addEventListener("lostpointercapture", finishPointer);
        rail.addEventListener("click", onClickCapture, true);
        update();
        return () => {
            cancelSnap();
            moveRef.current = () => {};
            cancelSnapRef.current = () => {};
            observer.disconnect();
            rail.removeEventListener("scroll", onScroll);
            rail.removeEventListener("scrollend", onScrollEnd);
            rail.removeEventListener("wheel", onWheel);
            rail.removeEventListener("pointerdown", onPointerDown);
            window.removeEventListener("pointermove", onPointerMove);
            window.removeEventListener("pointerup", finishPointer);
            window.removeEventListener("pointercancel", finishPointer);
            rail.removeEventListener("touchstart", onTouchStart);
            rail.removeEventListener("touchend", onTouchEnd);
            rail.removeEventListener("touchcancel", onTouchEnd);
            rail.removeEventListener("dragstart", preventNativeDrag);
            rail.removeAttribute("data-dragging");
            rail.removeEventListener("lostpointercapture", finishPointer);
            rail.removeEventListener("click", onClickCapture, true);
        };
    }, []);

    const move = (direction: -1 | 1) => moveRef.current(direction);

    const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
    return (
        <>
        <section id="section-four" className={`${className || ""} ${styles.stories}`} aria-labelledby="stories-title">
            <div className={styles.heading}>
                <h2 id="stories-title">Stories &amp; Articles</h2>
                <div className={styles.controls}>
                    {([-1, 1] as const).map(direction => (
                        <button key={direction} type="button"
                            className={styles.arrow}
                            aria-label={direction === -1 ? "Previous story" : "Next story"}
                            aria-controls="stories-rail"
                            disabled={direction === -1 ? edges.start : edges.end}
                            onClick={() => move(direction)}>
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                                <path d={direction === -1 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"}
                                    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                        </button>
                    ))}
                </div>
            </div>
            <div id="stories-rail" ref={railRef} className={styles.rail}
                tabIndex={-1} role="region" aria-label="VERDE editorial stories">
                {stories.map(story => (
                    <a key={story.slug} className={styles.story}
                        draggable={false}
                        href={`?story=${story.slug}`}
                        aria-haspopup="dialog"
                        aria-controls="article-reader"
                        onClick={event => {
                            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                            event.preventDefault();
                            cancelSnapRef.current();
                            setSelectedStory(story);
                            setArticleOpen(true);
                        }}>
                        {/* Static export uses Unsplash's responsive image URLs directly. */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className={styles.storyImage} alt="" draggable={false} loading="lazy" decoding="async"
                            src={storyImage(story, 900)}
                            srcSet={[360, 600, 900, 1200].map(width => `${storyImage(story, width)} ${width}w`).join(", ")}
                            sizes="(max-width: 767px) min(76vw, 360px), (max-width: 1023px) 36vw, 28vw"
                            style={{ objectPosition: story.position }}
                            onError={event => {
                                const image = event.currentTarget;
                                const fallback = `${base}/backgrounds/${story.fallback}.webp`;
                                if (image.getAttribute("src") === fallback) return;
                                image.removeAttribute("srcset");
                                image.src = fallback;
                            }} />
                        <span className={styles.storyCopy}>
                            <span className={styles.category}>{story.category}</span>
                            <span className={styles.storyTitle}>{story.title}</span>
                        </span>
                    </a>
                ))}
            </div>
            <div ref={indicatorRef} className={styles.indicator} aria-hidden="true">
                <span className={styles.indicatorThumb} />
            </div>
        </section>
        <ArticlePanel story={selectedStory} open={articleOpen} onClose={closeArticle} />
        </>
    );
};

export default StoriesSection;
