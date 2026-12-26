<script lang="ts">
    import { onMount } from "svelte";
    import { m } from "#lib/paraglide/messages.js";

    /**
     * The dots at the left edge of the console's home screen, which tell its pages apart. Here
     * they stand for the sections of the page.
     */
    const {
        sections,
    }: { sections: { id: string; label: () => string; light?: boolean; hidden?: boolean }[] } =
        $props();

    let current = $state(0);

    onMount(() => {
        const targets = sections
            .map(({ id }) => document.getElementById(id))
            .filter((target) => target !== null);

        // A section is the current one while it crosses the middle of the window.
        const observer = new IntersectionObserver(
            (entries) => {
                for (const entry of entries) {
                    if (entry.isIntersecting) {
                        current = targets.indexOf(entry.target as HTMLElement);
                    }
                }
            },
            { rootMargin: "-50% 0px -50% 0px" },
        );

        for (const target of targets) {
            observer.observe(target);
        }

        return () => observer.disconnect();
    });
</script>

<nav class="page-dots" class:page-dots--dark={sections[current].light} aria-label={m.nav_home()}>
    <ul>
        {#each sections as section, index (section.id)}
            {#if !section.hidden}
                <li>
                    <a
                        href={`#${section.id}`}
                        aria-label={section.label()}
                        title={section.label()}
                        aria-current={index === current ? "true" : undefined}
                    ></a>
                </li>
            {/if}
        {/each}
    </ul>
</nav>

<style>
    /* Only where the margin of the page has room for them. 1241px */
    .page-dots {
        display: none;
        position: absolute;
        inset-block: 0;
        left: calc((var(--page-margin) - 24px) / 2);
        z-index: 20;
        pointer-events: none;
        color: #fff;
        transition: color 0.25s;
    }

    .page-dots--dark {
        color: #191919;
    }

    @media (min-width: 77.5em) {
        .page-dots {
            display: block;
        }
    }

    /* In the middle of the window, and never over the footer */
    ul {
        position: sticky;
        top: calc(50vh - 60px);
        margin: 0;
        padding: 0;
        list-style: none;
        pointer-events: auto;
    }

    a {
        display: grid;
        place-items: center;
        width: 24px;
        height: 24px;
        border-radius: 50%;
        color: inherit;
    }

    a::before {
        content: "";
        width: 8px;
        height: 8px;
        border: 1.5px solid currentColor;
        border-radius: 50%;
        opacity: 0.6;
        transition:
            scale 0.35s cubic-bezier(0.34, 1.7, 0.5, 1),
            background-color 0.25s,
            opacity 0.25s;
    }

    a:hover::before {
        opacity: 1;
        scale: 1.25;
    }

    a[aria-current]::before {
        background: currentColor;
        opacity: 1;
        scale: 1.35;
    }

    @media (prefers-reduced-motion: reduce) {
        a::before {
            transition: none;
        }
    }
</style>
