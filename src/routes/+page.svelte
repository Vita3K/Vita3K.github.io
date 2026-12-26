<script lang="ts">
    import { onMount } from "svelte";
    import { Tween, prefersReducedMotion } from "svelte/motion";
    import { cubicOut } from "svelte/easing";
    import { m } from "#lib/paraglide/messages.js";
    import { getLocale } from "#lib/paraglide/runtime.js";
    import { resolve } from "$app/paths";
    import { inView, markInView } from "#lib/actions/in-view.js";
    import { reveal } from "#lib/actions/reveal.js";
    import {
        fetchCompatibilitySummary,
        SUMMARY_STATUSES,
        type CompatibilitySummary,
        type SummaryStatus,
    } from "#lib/compatibility-summary.js";
    import logo from "#lib/assets/logo.svg";
    import HomeScreen from "#lib/components/HomeScreen.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageDots from "#lib/components/PageDots.svelte";
    import ShowcaseImage from "#lib/components/ShowcaseImage.svelte";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import TranslatedHtml from "#lib/components/TranslatedHtml.svelte";
    import VitaWaves from "#lib/components/VitaWaves.svelte";

    let { data } = $props();

    const PLATFORMS = [
        {
            name: "Windows",
            viewBox: "0 0 18 18",
            paths: [
                "M1 3.4 8 2.4v6.2H1zM9 2.2 17 1v7.6H9zM1 9.5h7v6.2l-7-1zM9 9.5h8V17l-8-1.2z",
            ],
        },
        {
            name: "macOS",
            viewBox: "0 0 384 512",
            paths: [
                "M318.700 268.700c-.2-36.700 16.400-64.400 50-84.800-18.800-26.900-47.200-41.700-84.700-44.600-35.500-2.800-74.300 20.700-88.500 20.700-15 0-49.400-19.700-76.400-19.700C63.300 141.200 4 184.800 4 273.500q0 39.300 14.400 81.200c12.800 36.700 59 126.700 107.200 125.200 25.200-.6 43-17.900 75.800-17.900 31.800 0 48.300 17.900 76.400 17.900 48.600-.7 90.400-82.500 102.600-119.300-65.200-30.700-61.700-90-61.700-91.900zm-56.600-164.200c27.300-32.400 24.800-61.900 24-72.500-24.100 1.400-52 16.400-67.900 34.900-17.500 19.800-27.800 44.300-25.600 71.900 26.100 2 49.900-11.400 69.500-34.300z",
            ],
        },
        {
            name: "Linux",
            viewBox: "0 0 18 18",
            paths: [
                "M9 .6C6.900.6 5.700 2 5.700 4c0 1.900.1 2.600-.8 4-1.200 1.800-2 3.300-2 5 0 2.300 2.600 3.500 6.100 3.500s6.100-1.200 6.100-3.500c0-1.700-.8-3.200-2-5-.9-1.400-.8-2.100-.8-4 0-2-1.200-3.400-3.300-3.400zM9 7.100c1.700 0 3.100 2.700 3.100 5 0 1.900-1.300 2.900-3.100 2.900s-3.100-1-3.100-2.900c0-2.300 1.400-5 3.100-5zM7.700 3.300a.7.8 0 1 1 0 1.600.7.8 0 0 1 0-1.600zm2.600 0a.7.8 0 1 1 0 1.600.7.8 0 0 1 0-1.600z",
                "m3.500 13.200-2.100 2.100c-.5.5-.2 1.200.4 1.400l3.200.8c1 .2 1.700-.7 1.300-1.600l-.9-2.200c-.3-.9-1.200-1.100-1.900-.5zm11 0 2.100 2.100c.5.5.2 1.200-.4 1.400l-3.200.8c-1 .2-1.700-.7-1.300-1.600l.9-2.200c.3-.9 1.200-1.100 1.900-.5z",
            ],
        },
        {
            name: "Android",
            viewBox: "0 0 24 24",
            paths: [
                "M17.600 9.480l1.840-3.180a.38.38 0 0 0-.66-.38l-1.870 3.230A11.400 11.400 0 0 0 12 8.090c-1.750 0-3.420.38-4.910 1.060L5.220 5.920a.38.38 0 0 0-.66.38L6.400 9.480C3.240 11.200 1.080 14.400.76 18.180h22.480C22.920 14.400 20.760 11.200 17.600 9.480zM6.850 15.040a.94.94 0 1 1 0-1.880.94.94 0 0 1 0 1.880zm10.300 0a.94.94 0 1 1 0-1.880.94.94 0 0 1 0 1.880z",
            ],
        },
    ];

    const SHOWCASE = [
        { name: "Persona 4 Golden", imageLink: "1.webp" },
        { name: "Freedom Wars", imageLink: "2.webp" },
        { name: "Hatsune Miku Project DIVA X", imageLink: "3.webp" },
        { name: "Muramasa Rebirth", imageLink: "4.webp" },
        { name: "Borderlands 2", imageLink: "5.webp" },
        { name: "Soul Sacrifice Delta", imageLink: "6.webp" },
    ];

    const SECTIONS = [
        { id: "home", label: () => "Vita3K" },
        { id: "about", label: () => m.home_about_vita3k() },
        { id: "blog", label: () => m.home_whats_new() },
        { id: "compatibility", label: () => m.home_check_out_what_currently_runs(), light: true },
        // Only there for the colour of the dots, which stand over it for a while
        { id: "showcase", label: () => "", hidden: true },
        { id: "donate", label: () => m.home_show_us_your_love(), light: true },
    ];

    const HEART = "M71 58 48.5 35.5a15.5 15.5 0 0 1 22-22L71 14l.5-.5a15.5 15.5 0 0 1 22 22z";

    // The small hearts that rise from the cup.
    const PUFFS = [
        { x: 2, y: 22, scale: 0.36, delay: "0s" },
        { x: 82, y: 14, scale: 0.42, delay: "-1.2s" },
        { x: 34, y: -2, scale: 0.28, delay: "-2.4s" },
    ];

    // Best first, so the bar and its legend read from what works to what does not.
    const STATUS_ORDER = [...SUMMARY_STATUSES].reverse();

    const STATUS_CLASSES: Record<SummaryStatus, string> = {
        Nothing: "nothing",
        Bootable: "bootable",
        Intro: "intro",
        Menu: "menu",
        "Ingame -": "ingame-minus",
        "Ingame +": "ingame-plus",
        Playable: "playable",
    };

    let summary: CompatibilitySummary | null = $state(null);
    let summaryFailed = $state(false);
    let cardSeen = $state(false);

    /** How much of every number and of the bar is shown. Climbs once the card is in view. */
    const progress = new Tween(0, { duration: 1600, easing: cubicOut });

    $effect(() => {
        if (summary && cardSeen) {
            progress.set(1, prefersReducedMotion.current ? { duration: 0 } : undefined);
        }
    });

    let lightbox: { name: string; src: string } | null = $state(null);
    let lightboxDialog: HTMLDialogElement | null = $state(null);
    let showcase: HTMLElement | null = $state(null);
    let showcaseFocused = $state(false);

    function getStatusLabel(status: SummaryStatus) {
        switch (status) {
            case "Nothing":
                return m.compatibility_nothing();
            case "Bootable":
                return m.compatibility_bootable();
            case "Intro":
                return m.compatibility_intro();
            case "Menu":
                return m.compatibility_menu();
            case "Ingame -":
                return m.compatibility_ingame_minus();
            case "Ingame +":
                return m.compatibility_ingame_plus();
            default:
                return m.compatibility_playable();
        }
    }

    function getShare(status: SummaryStatus) {
        if (!summary || summary.total === 0) {
            return 0;
        }

        return (summary.counts[status] / summary.total) * 100;
    }

    function formatNumber(value: number, fractionDigits = 0) {
        return new Intl.NumberFormat(getLocale(), {
            maximumFractionDigits: fractionDigits,
            minimumFractionDigits: fractionDigits,
        }).format(value);
    }

    /** Stops the band and brings the screenshot that a keyboard user got to into the window. */
    function handleShowcaseFocus(event: FocusEvent) {
        const tile = event.target as HTMLElement;

        if (!showcase || !tile.matches(":focus-visible")) {
            return;
        }

        const row = tile.closest<HTMLElement>(".showcase-row");

        // Closing the enlarged picture gives the focus back to the copy that was clicked. Only the
        // first row is there for the keyboard.
        if (row?.ariaHidden) {
            const index = [...row.querySelectorAll("a")].indexOf(tile as HTMLAnchorElement);
            const first = showcase.querySelector(".showcase-row");

            first?.querySelectorAll("a")[index]?.focus({ preventScroll: true });
            return;
        }

        showcaseFocused = true;

        const margin = 24;
        const [slide] = showcase.querySelector(".showcase-track")?.getAnimations() ?? [];

        if (slide && row) {
            // The band moves on to where this one stands at the left.
            const place = tile.getBoundingClientRect().left - row.getBoundingClientRect().left;

            slide.currentTime =
                Math.max(0, (place - margin) / row.offsetWidth) *
                Number(slide.effect?.getComputedTiming().duration);
        } else {
            tile.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
    }

    function handleShowcaseBlur() {
        showcaseFocused = false;
    }

    function openLightbox(name: string, src: string) {
        lightbox = { name, src };
        lightboxDialog?.showModal();
    }

    function closeLightbox() {
        lightboxDialog?.close();
    }

    function handleLightboxClick(event: MouseEvent) {
        if (event.target === lightboxDialog) {
            closeLightbox();
        }
    }

    onMount(() => {
        fetchCompatibilitySummary()
            .then((result) => (summary = result))
            .catch((error) => {
                console.error("Failed to fetch compatibility summary", error);
                summaryFailed = true;
            });
    });
</script>

<svelte:head>
    <title>{m.meta_title()}</title>
    <!-- The compatibility card reads the feed -->
    <link rel="preconnect" href="https://api.vita3k.org" crossorigin="anonymous" />
</svelte:head>

<CompositeMeta key="title" content={m.meta_title()} />
<CompositeMeta key="description" content={m.home_meta_description()} />

<main class="home">
<header class="home-hero" id="home">
    <VitaWaves />
    <div class="site-wrap">
        <div class="site-grid home-hero__grid">
            <div class="home-hero__copy">
                <img
                    class="home-hero__logo"
                    src={logo}
                    width="112"
                    height="112"
                    alt={m.footer_logo_alt()}
                />
                <h1 class="home-hero__title">Vita3K</h1>
                <p class="home-hero__lead">{m.home_description()}</p>

                <div class="home-hero__actions">
                    <a class="btn btn-primary btn-xl" href={resolve("/download")}>
                        <Icon name="download" />
                        {m.nav_download()}
                    </a>
                    <a class="btn btn-ghost btn-xl" href={resolve("/quickstart")}>
                        {m.nav_quickstart()}
                    </a>
                </div>

                <ul class="home-hero__platforms">
                    {#each PLATFORMS as platform (platform.name)}
                        <li>
                            <svg viewBox={platform.viewBox} fill-rule="evenodd" aria-hidden="true">
                                {#each platform.paths as path (path)}
                                    <path d={path} />
                                {/each}
                            </svg>
                            {platform.name}
                        </li>
                    {/each}
                </ul>
            </div>

            <div class="home-hero__screen">
                <HomeScreen />
            </div>
        </div>

        <a class="home-hero__more" href="#about">
            {m.home_find_out_more()}
            <Icon name="arrow-down" />
        </a>
    </div>
</header>

<section class="home-about" id="about">
    <div class="site-wrap">
        <div class="site-grid" use:reveal>
            <h2 class="home-heading">{m.home_about_vita3k()}</h2>
            <div class="home-body">
                <p class="home-lead">{m.home_vita3k_description()}</p>
                <div class="home-about__foot">
                    <p>{m.home_legal_notice()}</p>
                    <a
                        class="btn btn-ink btn-xl"
                        href="https://github.com/Vita3K/Vita3K"
                        target="_blank"
                        rel="noreferrer"
                    >
                        <i class="fab fa-github" aria-hidden="true"></i>
                        GitHub
                    </a>
                </div>
            </div>
        </div>
    </div>
</section>

<section class="home-news" id="blog">
    <div class="site-wrap site-grid">
        <div class="home-copy" use:reveal>
            <h2 class="home-heading">{m.home_whats_new()}</h2>
            <p>{m.home_blog_description()}</p>
            <a class="btn btn-primary btn-xl" href={resolve("/blog")}>
                {m.home_blog()}
            </a>
        </div>

        <ol class="home-body home-posts">
            {#each data.posts as post, index (post.slug)}
                <li use:reveal={120 + index * 140}>
                    <a href={resolve("/blog/[slug]", { slug: post.slug })}>
                        <p class="home-posts__meta">
                            <time datetime={post.date} lang="en">{post.publishedLabel}</time>
                            <span>{post.author}</span>
                        </p>
                        <h3 lang="en">{post.title}</h3>
                        <Icon name="arrow-right" />
                    </a>
                </li>
            {/each}
        </ol>
    </div>
</section>

<section class="home-light" id="compatibility">
    <div class="site-wrap site-grid">
        <div class="home-copy" use:reveal>
            <h2 class="home-heading">
                {m.home_check_out_what_currently_runs()}
            </h2>
            <p>
                <TranslatedHtml
                    html={m.home_the_emulator_can_run_some_commercial_games()}
                />
                <br />
                <TranslatedHtml
                    html={m.home_check_out_their_compatibility_list({
                        link: resolve("/compatibility"),
                    })}
                />
            </p>
            <a class="btn btn-primary btn-xl" href={resolve("/compatibility")}>
                {m.nav_compatibility()}
                <Icon name="arrow-right" />
            </a>
        </div>

        {#if !summaryFailed}
            <div
                class="home-body compat-card"
                class:compat-card--loading={!summary}
                aria-busy={!summary}
                use:reveal={120}
                use:inView={() => (cardSeen = true)}
            >
                <div class="compat-card__top">
                    <span class="compat-card__label">
                        <span class="status-dot bg-playable"></span>
                        {m.compatibility_playable()}
                    </span>
                    {#if summary}
                        <span class="compat-card__total">
                            {formatNumber(summary.total * progress.current)}
                            {m.compatibility_games()}
                        </span>
                    {/if}
                </div>

                <p
                    class="compat-card__figure"
                    class:compat-card__figure--counting={progress.current < 1}
                >
                    {#if summary}
                        {formatNumber(getShare("Playable") * progress.current, 1)}<small>%</small>
                    {:else}
                        <span class="compat-card__skeleton"></span>
                    {/if}
                </p>

                <div
                    class="compat-card__bar"
                    role="presentation"
                    style={`--shown: ${summary ? progress.current : 1}`}
                >
                    {#each STATUS_ORDER as status (status)}
                        <span
                            class={`bg-${STATUS_CLASSES[status]}`}
                            style={`flex-grow: ${summary ? summary.counts[status] : 1}`}
                            title={`${getStatusLabel(status)} · ${formatNumber(getShare(status), 1)}%`}
                        ></span>
                    {/each}
                </div>

                <ul class="compat-card__legend">
                    {#each STATUS_ORDER as status (status)}
                        <li>
                            <span class={`status-dot bg-${STATUS_CLASSES[status]}`}></span>
                            <span class="compat-card__legend-name"
                                >{getStatusLabel(status)}</span
                            >
                            <span class="compat-card__legend-value">
                                {summary
                                    ? `${formatNumber(getShare(status) * progress.current, 1)}%`
                                    : "—"}
                            </span>
                        </li>
                    {/each}
                </ul>
            </div>
        {/if}
    </div>
</section>

<section
    class="home-showcase"
    class:home-showcase--paused={lightbox !== null || showcaseFocused}
    id="showcase"
    bind:this={showcase}
    onfocusin={handleShowcaseFocus}
    onfocusout={handleShowcaseBlur}
>
    <div class="showcase-track">
        {#each [false, true] as copy (copy)}
            <ul class="showcase-row" aria-hidden={copy || undefined}>
                {#each SHOWCASE as shot (shot.imageLink)}
                    <li><ShowcaseImage {...shot} {copy} onopen={openLightbox} /></li>
                {/each}
            </ul>
        {/each}
    </div>
</section>

<section class="home-light" id="donate" use:markInView>
    <div class="site-wrap site-grid" use:reveal>
        <h2 class="home-heading">{m.home_show_us_your_love()}</h2>
        <div class="home-body">
            <p class="home-lead">
                <TranslatedHtml
                    html={m.home_ko_fi_page({ link: "https://ko-fi.com/vita3k/" })}
                />
            </p>
            <div class="home-donate__foot">
                <a
                    class="btn btn-primary btn-xl"
                    href="https://ko-fi.com/vita3k/tiers"
                    target="_blank"
                    rel="noreferrer"
                >
                    {m.home_become_a_supporter()}
                </a>
                <svg class="home-donate__cup" viewBox="0 0 176 176" aria-hidden="true">
                    {#each PUFFS as puff (puff.x)}
                        <g transform={`translate(${puff.x} ${puff.y}) scale(${puff.scale})`}>
                            <path
                                class="home-donate__puff"
                                style={`--delay: ${puff.delay}`}
                                d={HEART}
                            />
                        </g>
                    {/each}
                    <path
                        class="home-donate__heart"
                        d={HEART}
                    />
                    <path d="M8 84h126v40a44 44 0 0 1-44 44H52a44 44 0 0 1-44-44z" />
                    <path d="M134 96h12a22 22 0 0 1 0 44h-14" />
                </svg>
            </div>
        </div>
    </div>
</section>

<PageDots sections={SECTIONS} />
</main>

<dialog
    class="lightbox"
    bind:this={lightboxDialog}
    onclick={handleLightboxClick}
    onclose={() => (lightbox = null)}
    aria-label={lightbox?.name}
>
    {#if lightbox}
        <figure>
            <img src={lightbox.src} alt={lightbox.name} width="3840" height="2176" />
            <figcaption>{lightbox.name}</figcaption>
        </figure>
        <button
            type="button"
            class="lightbox__close"
            onclick={closeLightbox}
            aria-label={m.compatibility_close()}
        >
            ✕
        </button>
    {/if}
</dialog>
