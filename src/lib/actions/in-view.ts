/** Calls back once, the first time an element scrolls into view. */
export function inView(node: HTMLElement, onEnter: () => void) {
    if (typeof IntersectionObserver === "undefined") {
        onEnter();
        return;
    }

    const observer = new IntersectionObserver(
        (entries) => {
            if (entries.some(({ isIntersecting }) => isIntersecting)) {
                observer.disconnect();
                onEnter();
            }
        },
        { threshold: 0.25 },
    );

    observer.observe(node);

    return {
        destroy() {
            observer.disconnect();
        },
    };
}

/** Marks an element while it is in view, for animations that need not run when nobody sees them. */
export function markInView(node: HTMLElement) {
    const observer = new IntersectionObserver(([entry]) => {
        node.classList.toggle("is-in-view", entry.isIntersecting);
    });

    observer.observe(node);

    return {
        destroy() {
            observer.disconnect();
        },
    };
}
