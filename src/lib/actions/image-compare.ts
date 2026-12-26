/**
 * Turns every `.image-compare` block inside a post into a slider that wipes between its
 * two pictures. A post only has to carry the plain markup:
 *
 *     <div class="image-compare">
 *     <img src="before.jpg" alt="Before" width="1920" height="1088" loading="lazy">
 *     <img src="after.jpg" alt="After" width="1920" height="1088" loading="lazy">
 *     </div>
 *
 * The `alt` texts double as the labels in the corners. Without scripts the stylesheet
 * shows the two pictures side by side instead, see `_image-compare.scss`.
 */
export function imageCompare(node: HTMLElement) {
    const controller = new AbortController();

    for (const block of node.querySelectorAll<HTMLElement>(".image-compare")) {
        enhance(block, controller.signal);
    }

    return {
        destroy() {
            controller.abort();
        },
    };
}

function enhance(block: HTMLElement, signal: AbortSignal) {
    const images = block.querySelectorAll("img");

    if (images.length !== 2) {
        return;
    }

    const [before, after] = images;

    // The real control. It stays out of the pointer's way and carries the keyboard and
    // screen reader side, which a range input already gets right.
    const range = document.createElement("input");
    range.type = "range";
    range.className = "image-compare__range";
    range.min = "0";
    range.max = "100";
    range.value = "50";
    range.setAttribute("aria-label", `${before.alt} / ${after.alt}`);

    const handle = document.createElement("span");
    handle.className = "image-compare__handle";
    handle.setAttribute("aria-hidden", "true");

    const setPosition = (percent: number) => {
        const position = Math.min(100, Math.max(0, percent));

        range.value = String(Math.round(position));
        block.style.setProperty("--position", `${position}%`);
    };

    const followPointer = (event: PointerEvent) => {
        const { left, width } = block.getBoundingClientRect();

        setPosition(((event.clientX - left) / width) * 100);
    };

    const labels = [before, after].map((image, index) => {
        // A layer as big as the picture, so the divider wipes the label along with it.
        const layer = document.createElement("span");
        const label = document.createElement("span");
        layer.className = `image-compare__layer image-compare__layer--${index === 0 ? "before" : "after"}`;
        layer.setAttribute("aria-hidden", "true");
        label.className = "image-compare__label";
        label.textContent = image.alt;
        layer.append(label);
        image.draggable = false;

        return layer;
    });

    let start: { x: number; y: number } | null = null;
    let following = false;

    range.addEventListener("input", () => setPosition(range.valueAsNumber), { signal });

    // Focus that came from a press gets no ring until the keyboard is used.
    range.addEventListener("keydown", () => delete block.dataset.pressed, { signal });

    block.addEventListener(
        "pointerdown",
        (event) => {
            if (event.button !== 0) {
                return;
            }

            start = { x: event.clientX, y: event.clientY };
            // A finger landing here may be about to scroll the page. It only moves the
            // divider once it slides sideways, or lifts again as a tap.
            following = event.pointerType !== "touch";

            block.dataset.pressed = "";
            block.setPointerCapture(event.pointerId);
            range.focus({ preventScroll: true });

            if (following) {
                followPointer(event);
            }

            // Keeps the browser from taking the focus back or starting a text selection.
            event.preventDefault();
        },
        { signal },
    );

    block.addEventListener(
        "pointermove",
        (event) => {
            if (!start) {
                return;
            }

            const x = Math.abs(event.clientX - start.x);
            const y = Math.abs(event.clientY - start.y);
            following ||= x > 4 && x > y;

            if (following) {
                followPointer(event);
            }
        },
        { signal },
    );

    block.addEventListener(
        "pointerup",
        (event) => {
            if (start) {
                followPointer(event);
                start = null;
            }
        },
        { signal },
    );

    // The touch turned into a scroll.
    block.addEventListener("pointercancel", () => (start = null), { signal });

    block.append(...labels, handle, range);
}
