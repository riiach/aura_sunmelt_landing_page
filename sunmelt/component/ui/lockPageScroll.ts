// Shared full-screen modal lock (including exit animation).
let count = 0;
let restore: (() => void) | undefined;
export function lockPageScroll(): () => void {
    if (count++ === 0) {
        const root = document.documentElement;
        const body = document.body;
        const x = window.scrollX, y = window.scrollY;
        const previous = {
            position: body.style.position, top: body.style.top, left: body.style.left,
            width: body.style.width, overflow: body.style.overflow,
        };
        // iOS Safari can still move a document with overflow:hidden alone.
        // Freeze the body at its exact visible offset for the modal lifetime.
        root.setAttribute("data-modal-scroll-lock", "");
        Object.assign(body.style, {
            position: "fixed", top: `-${y}px`, left: `-${x}px`, width: "100%", overflow: "hidden",
        });
        const preventOutside = (event: Event) => {
            const target = event.target;
            if (!(target instanceof Element) || !target.closest("dialog[open]")) {
                if (event.cancelable) event.preventDefault();
            }
        };
        document.addEventListener("wheel", preventOutside, { capture: true, passive: false });
        document.addEventListener("touchmove", preventOutside, { capture: true, passive: false });
        restore = () => {
            document.removeEventListener("wheel", preventOutside, true);
            document.removeEventListener("touchmove", preventOutside, true);
            Object.assign(body.style, previous);
            window.scrollTo({ left: x, top: y, behavior: "instant" });
            root.removeAttribute("data-modal-scroll-lock");
            window.dispatchEvent(new Event("sunmelt:modal-scroll-unlocked"));
        };
    }
    let released = false;
    return () => {
        if (released) return;
        released = true;
        if (--count === 0) { restore?.(); restore = undefined; }
    };
}
