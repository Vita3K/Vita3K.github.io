<script lang="ts">
    import { browser } from "$app/env";
    import { afterNavigate, onNavigate } from "$app/navigation";
    import type { Path } from "$app/types";
    import { asset, resolve } from "$app/paths";
    import { page } from "$app/state";
    import {
        getLocale,
        locales,
        localizeHref,
    } from "#lib/paraglide/runtime.js";
    import { m } from "#lib/paraglide/messages.js";
    import favicon from "#lib/assets/favicon.ico";

    import Navbar from "#lib/components/navbar.svelte";
    import Footer from "#lib/components/Footer.svelte";

    import "bootstrap/scss/bootstrap.scss";
    import "#lib/scss/creative.scss";

    const image = `https://vita3k.org/${asset("img/logo.webp")}`;

    let { children } = $props();
    let scrollY = $state(0);

    // Every page is prerendered as English. Name the language it is actually shown in, for
    // screen readers and for the line breaking rules of Japanese and Chinese.
    if (browser) {
        const locale = getLocale();

        document.documentElement.lang = locale === "pirate" ? "en" : locale;
    }

    // One page steps back and the next one comes up, see _page.scss.
    onNavigate((navigation) => {
        if (navigation.from?.url.pathname !== navigation.to?.url.pathname) {
            // The new page is where it should be at once. Only links within a page glide.
            document.documentElement.style.scrollBehavior = "auto";
            navigation.complete
                .catch(() => {})
                .finally(() => (document.documentElement.style.scrollBehavior = ""));
        }

        if (
            !document.startViewTransition ||
            navigation.from?.url.pathname === navigation.to?.url.pathname ||
            window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
            return;
        }

        return new Promise<void>((proceed) => {
            const transition = document.startViewTransition(async () => {
                proceed();
                await navigation.complete.catch(() => {});
            });

            // Another click before it has ended skips it, which is no error.
            transition.ready.catch(() => {});
            transition.finished.catch(() => {});
        });
    });

    afterNavigate(({ type, to }) => {
        // Going back returns to where the reader was, and a link to a question to that question. On
        // a slow connection someone may have scrolled before the first page comes to life.
        if (type === "enter" || type === "popstate" || to?.url.hash) {
            return;
        }

        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
    });
</script>

<Navbar />

<svelte:head>
    <link rel="icon" href={favicon} />
    <!-- Shared typography and icons -->
    <link
        href="https://use.fontawesome.com/releases/v5.0.6/css/all.css"
        rel="stylesheet"
    />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous" />
    <link
        href="https://fonts.googleapis.com/css2?family=Inter:opsz,wght@14..32,400..800&display=swap"
        rel="stylesheet"
        type="text/css"
    />

    <meta charset="utf-8" />

    <meta
        name="keywords"
        content="vita3k, PSVita, PSVita emulator, PSVita emulation, PSVita, emulator, windows, macos, linux, android"
    />
    <!-- Written out here, as a CompositeMeta would come after the size that belongs to it -->
    <meta property="image" content={image} />
    <meta name="image" content={image} />
    <meta property="og:image" content={image} />
    <meta name="og:image" content={image} />
    <meta property="twitter:image" content={image} />
    <meta name="twitter:image" content={image} />
    <meta property="og:image:width" content="1024" />
    <meta property="og:image:height" content="1024" />
    <meta property="og:url" content="https://vita3k.org/" />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary" />
    <meta name="twitter:site" content="@Vita3K" />

    <meta name="theme-color" content="#ffa500" />
    <meta
        name="viewport"
        content="width=device-width, initial-scale=1, shrink-to-fit=no"
    />
</svelte:head>

<div style="display:none">
    {#each locales as locale (locale)}
        <a
            href={resolve(
                localizeHref(page.url.pathname, { locale }) as Path,
            )}>{locale}</a
        >
    {/each}
</div>

<noscript>
    <iframe
        title="gtm"
        src="https://www.googletagmanager.com/ns.html?id=UA-118291431-10"
        height="0"
        width="0"
        style="display:none;visibility:hidden"
    >
    </iframe>
</noscript>

<svelte:window bind:scrollY />

{@render children()}

<Footer />

<!-- Page top button -->
<a
    href="#top"
    id="page_top"
    class:is-visible={scrollY > 600}
    aria-label={m.nav_back_to_top()}
    onclick={(event) => {
        event.preventDefault();
        window.scrollTo({ top: 0 });
    }}
>
    <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2.5"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        <path d="M12 19V5M5 12l7-7 7 7" />
    </svg>
</a>
