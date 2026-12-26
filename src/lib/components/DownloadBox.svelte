<script lang="ts">
    import Icon from "#lib/components/Icon.svelte";
    import { m } from "#lib/paraglide/messages.js";

    let {
        name,
        link,
        icon,
        color,
        primaryText,
        secondaryText = null,
        secondaryLink = null,
        recommended = false,
    }: {
        name: string;
        link: string;
        icon: string;
        /** Of the ball the icon stands in. */
        color: string;
        primaryText: string;
        secondaryText?: string | null;
        secondaryLink?: string | null;
        recommended?: boolean;
    } = $props();

    const DOWNLOAD_URL_PREFIX =
        "https://github.com/Vita3K/Vita3K/releases/download/continuous/";

    const now = new Date().getTime();
    const linkTimed = $derived(DOWNLOAD_URL_PREFIX + link + "?time=" + now);
    const secondaryLinkTimed = $derived(
        secondaryLink ? DOWNLOAD_URL_PREFIX + secondaryLink + "?time=" + now : null,
    );
</script>

<article class="download-box" class:download-box--own={recommended}>
    <span class="download-box__ball" style:--color={color} aria-hidden="true">
        <i class={`fab ${icon}`}></i>
    </span>
    <div class="download-box__name">
        {#if recommended}
            <p>{m.download_recommended()}</p>
        {/if}
        <h2>{name}</h2>
    </div>
    <div class="download-box__actions">
        <a
            download
            class={recommended ? "btn btn-primary btn-xl" : "download-link"}
            href={linkTimed}
            aria-label={`${name} — ${primaryText}`}
        >
            <Icon name="download" />
            {primaryText}
        </a>
        {#if secondaryText && secondaryLinkTimed}
            <a
                download
                class={recommended ? "btn btn-ghost btn-xl" : "download-link"}
                href={secondaryLinkTimed}
                aria-label={`${name} — ${secondaryText}`}
            >
                <Icon name="download" />
                {secondaryText}
            </a>
        {/if}
    </div>
</article>
