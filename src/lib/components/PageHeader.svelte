<script lang="ts">
    import type { Snippet } from "svelte";
    import PageSky from "#lib/components/PageSky.svelte";

    interface Props {
        title: string;
        description?: string;
        /** Set when the description is not in the language of the page. */
        descriptionLang?: string;
        children?: Snippet;
    }

    let { title, description = "", descriptionLang, children }: Props = $props();
</script>

<PageSky />

<!-- Stands in a .site-wrap in a .page, on the same columns as what follows it -->
<header class="page-header site-grid">
    <div class="page-header__title">
        <h1 class="page-title">{title}</h1>
    </div>

    {#if description || children}
        <div class="page-header__body">
            {#if description}
                <p class="page-header__description" lang={descriptionLang}>{description}</p>
            {/if}
            {@render children?.()}
        </div>
    {/if}
</header>
