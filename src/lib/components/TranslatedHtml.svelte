<script lang="ts">
    import { onMount } from "svelte";
    import { sanitize } from "#lib/sanitize.js";

    /**
     * A translated message that carries markup.
     *
     * Pages are prerendered in English, and Svelte keeps the server's `{@html}` while it
     * hydrates, so without a second render the sentence would stay English for everyone.
     */
    const { html }: { html: string } = $props();

    let mounted = $state(false);

    onMount(() => {
        mounted = true;
    });
</script>

<!-- eslint-disable-next-line svelte/no-at-html-tags -- sanitize() keeps only the tags translations use -->
{#key mounted}{@html sanitize(html)}{/key}
