<script lang="ts">
    import { asset } from "$app/paths";
    import type { AssetPath } from "$app/types";

    const {
        name,
        imageLink,
        copy = false,
        onopen,
    }: {
        name: string;
        imageLink: string;
        /** The second of the two that make the band endless. Only there to look at and to click. */
        copy?: boolean;
        onopen?: (name: string, src: string) => void;
    } = $props();

    const source = (size: "thumbnails" | "fullsize") =>
        asset(`img/portfolio/${size}/${imageLink}` as AssetPath);

    const fullsize = $derived(source("fullsize"));

    /** Keeps the plain link working for new tabs and no-script readers. */
    function handleClick(event: MouseEvent) {
        if (!onopen || event.metaKey || event.ctrlKey || event.shiftKey) {
            return;
        }

        event.preventDefault();
        onopen(name, fullsize);
    }
</script>

<a
    class="showcase-tile"
    href={fullsize}
    tabindex={copy ? -1 : undefined}
    onclick={handleClick}
>
    <img
        src={source("thumbnails")}
        alt={name}
        width="960"
        height="544"
        fetchpriority="low"
        decoding="async"
    />
    <span class="showcase-tile__caption" aria-hidden="true">{name}</span>
</a>
