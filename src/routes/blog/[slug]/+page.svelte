<script lang="ts">
    import { tick } from "svelte";
    import { prefersReducedMotion } from "svelte/motion";
    import { afterNavigate } from "$app/navigation";
    import { resolve } from "$app/paths";
    import { m } from "#lib/paraglide/messages.js";
    import { imageCompare } from "#lib/actions/image-compare.js";
    import { reveal } from "#lib/actions/reveal.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";
    import PageSky from "#lib/components/PageSky.svelte";
    import TranslatedHtml from "#lib/components/TranslatedHtml.svelte";

    interface Entry {
        id: string;
        text: string;
        /** 0 for a chapter, 1 for a section inside one. */
        depth: number;
        heading: HTMLElement;
    }

    /** A post with fewer headings gets no table of contents. */
    const MIN_ENTRIES = 3;

    /** How long a click on an entry keeps it marked while the page scrolls there. */
    const CLICK_HOLD_MS = 1200;

    let { data } = $props();
    let post = $derived(data.post);

    let title = $derived(post ? post.meta.title : m.blog_post_not_found());
    let author = $derived(post ? post.meta.author : "");

    let entries: Entry[] = $state.raw([]);
    let current = $state(0);
    let progress = $state(0);
    let marker = $state({ top: 0, height: 0 });
    let contentsOpen = $state(false);
    /** Whether text runs below the contents, where they are a bar on top of it. */
    let contentsCover = $state(false);
    /** The height below the bar, for the list that opens from it. */
    let contentsRoom = $state(0);
    let listScrolled = $state(false);

    let contents: HTMLElement | null = $state(null);
    let list: HTMLElement | null = $state(null);
    let heldUntil = 0;

    /**
     * Lists the headings of a post and gives each one an id. Posts start their chapters at any
     * level and skip levels, so what counts is which heading stands inside which.
     */
    function collectEntries(body: HTMLElement) {
        const found: Entry[] = [];
        const open: number[] = [];

        for (const heading of body.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")) {
            const level = Number(heading.tagName[1]);
            // Without the pull requests that many headings end with, "(#122, merged in #154)"
            const text = (heading.textContent ?? "")
                .replace(/\([^()]*#\d[^()]*\)/g, "")
                .replace(/\s+/g, " ")
                .trim();

            while (open.length && open[open.length - 1] >= level) {
                open.pop();
            }

            const depth = open.length;
            open.push(level);

            // Two levels, and what an old post has as sections one level further down
            if (!text || depth > 2 || (depth === 2 && (level > 3 || /^(screenshots?|videos?)$/i.test(text)))) {
                continue;
            }

            const slug = text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "section";
            let id = slug;

            for (let copy = 2; found.some((entry) => entry.id === id); copy += 1) {
                id = `${slug}-${copy}`;
            }

            heading.id = id;
            found.push({ id, text, depth: Math.min(depth, 1), heading });
        }

        return found;
    }

    /** The entry whose heading was the last to get to where a click on it would bring it. */
    function findCurrent() {
        const { scrollMarginTop } = getComputedStyle(entries[0].heading);
        const limit = document.documentElement.scrollHeight - window.innerHeight;
        const stops = entries.map(
            ({ heading }) => heading.getBoundingClientRect().top + window.scrollY - parseFloat(scrollMarginTop),
        );

        // The last headings may never get that far up. They share the rest of the way.
        const reachable = stops.filter((stop) => stop <= limit).length;
        const start = stops[reachable - 1] ?? 0;
        const share = (limit - start) / (stops.length - reachable);

        const passed = stops.filter((stop, index) => {
            const position = index < reachable ? stop : start + share * (index - reachable + 1);

            return position <= window.scrollY + 8;
        });

        return Math.max(0, passed.length - 1);
    }

    /** Sets up the contents for the body of a post and keeps up with the reader. */
    function followReading(body: HTMLElement) {
        entries = collectEntries(body);
        current = 0;
        contentsOpen = false;

        // The text stays where it is. Only chapters and pictures come in with the scrolling.
        const reveals = Array.from(body.children)
            .filter((child) => child.matches("h1, iframe, .image-compare") || child.querySelector(":scope > img, :scope > a > img"))
            .map((child) => reveal(child as HTMLElement));

        const update = () => {
            frame = 0;

            const { top, bottom } = body.getBoundingClientRect();
            const end = window.scrollY + bottom - window.innerHeight;
            progress = end > 0 ? Math.min(1, Math.max(0, window.scrollY / end)) : 1;

            if (!entries.length) {
                return;
            }

            if (performance.now() > heldUntil) {
                current = findCurrent();
            }

            const link = list?.querySelectorAll("a")[current];

            if (contents && link) {
                const bar = contents.getBoundingClientRect().bottom;

                contentsCover = bar > top;
                contentsRoom = window.innerHeight - bar;
                marker = { top: link.offsetTop, height: link.offsetHeight };
            }
        };

        let frame = 0;
        const schedule = () => {
            frame ||= requestAnimationFrame(update);
        };

        // Pictures that arrive late move everything below them.
        const observer = new ResizeObserver(schedule);
        observer.observe(body);
        window.addEventListener("scroll", schedule, { passive: true });

        return {
            destroy() {
                cancelAnimationFrame(frame);
                observer.disconnect();
                window.removeEventListener("scroll", schedule);
                reveals.forEach((entry) => entry?.destroy());
            },
        };
    }

    function handleEntryClick(index: number) {
        heldUntil = performance.now() + CLICK_HOLD_MS;
        current = index;
        contentsOpen = false;
    }

    function handleWindowClick(event: MouseEvent) {
        if (contentsOpen && !contents?.contains(event.target as Node)) {
            contentsOpen = false;
        }
    }

    function handleFocusOut(event: FocusEvent) {
        if (event.relatedTarget && !contents?.contains(event.relatedTarget as Node)) {
            contentsOpen = false;
        }
    }

    function handleKeydown(event: KeyboardEvent) {
        if (contentsOpen && event.key === "Escape") {
            contentsOpen = false;
            contents?.querySelector("button")?.focus();
        }
    }

    // A long list scrolls on its own, so that the current entry is always in it.
    $effect(() => {
        if (list && list.scrollHeight > list.clientHeight) {
            list.scrollTo({
                top: marker.top - list.clientHeight / 2,
                behavior: prefersReducedMotion.current ? "instant" : "smooth",
            });
        }
    });

    // The ids are not in the page yet when the browser looks for the one in the address, and the
    // layout starts every page at its top.
    afterNavigate(async ({ type }) => {
        const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];

        // Whoever comes back or reloads is returned to where they were reading.
        if (type === "popstate" || (type === "enter" && load?.type !== "navigate")) {
            return;
        }

        await tick();
        entries
            .find(({ id }) => `#${encodeURIComponent(id)}` === window.location.hash || `#${id}` === window.location.hash)
            ?.heading.scrollIntoView({ behavior: "instant" });
    });
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<svelte:head>
    <title>{title}</title>
</svelte:head>

<CompositeMeta key="title" content={title} />
<CompositeMeta key="author" content={author} />
<CompositeMeta
    key="description"
    content={post ? post.excerptText : ""}
/>

{#snippet backLink()}
    <a class="blog-back" href={resolve("/blog")}>
        <Icon name="arrow-left" />
        {m.nav_blog()}
    </a>
{/snippet}

<!-- Posts are only written in English, whatever language the page around them is in -->
{#if post}
    <div class="blog-progress" style:--progress={progress} aria-hidden="true"></div>

    <section class="page-route page blog-page">
        <article class="site-wrap">
            <PageSky />
            <header class="page-header site-grid blog-header">
                <div class="page-header__title">
                    {@render backLink()}
                    <h1 class="page-title" id="post-title" lang="en">{post.meta.title}</h1>
                    <p class="blog-header__meta">
                        {#if post.publishedLabel}
                            <time datetime={post.slug.slice(0, 10)} lang="en">{post.publishedLabel}</time>
                        {/if}
                        <span>
                            <TranslatedHtml html={m.blog_written_by({
                                author: post.meta.author,
                            })} />
                        </span>
                    </p>
                </div>
            </header>

            <div class="blog-post site-grid">
                <div class="blog-post__aside">
                    {#if entries.length >= MIN_ENTRIES}
                        <nav
                            class="blog-contents"
                            class:blog-contents--open={contentsOpen}
                            class:blog-contents--cover={contentsCover}
                            aria-labelledby="post-title"
                            lang="en"
                            style:--room={`${contentsRoom}px`}
                            onfocusout={handleFocusOut}
                            bind:this={contents}
                        >
                            <!-- Where the list has no column of its own it opens from here -->
                            <button
                                type="button"
                                class="blog-contents__toggle"
                                aria-expanded={contentsOpen}
                                aria-controls="blog-contents-list"
                                onclick={() => (contentsOpen = !contentsOpen)}
                            >
                                {#key current}
                                    <span>{entries[current].text}</span>
                                {/key}
                                <Icon name="chevron" />
                            </button>
                            <ol
                                class="blog-contents__list"
                                id="blog-contents-list"
                                style:--marker-top={`${marker.top}px`}
                                style:--marker-height={marker.height}
                                style:--fade={listScrolled ? "28px" : "0px"}
                                onscroll={() => (listScrolled = (list?.scrollTop ?? 0) > 4)}
                                bind:this={list}
                            >
                                {#each entries as entry, index (entry.id)}
                                    <li class:blog-contents__section={entry.depth > 0}>
                                        <!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- stays on this page -->
                                        <a
                                            href={`#${entry.id}`}
                                            aria-current={index === current ? "location" : undefined}
                                            onclick={() => handleEntryClick(index)}
                                        >
                                            <span>{entry.text}</span>
                                        </a>
                                    </li>
                                {/each}
                            </ol>
                        </nav>
                    {/if}
                </div>

                <div class="blog-post__main">
                    <!-- Keyed so that a link from one post to another sets the new body up again -->
                    {#key post.slug}
                        <div class="blog-body" lang="en" use:imageCompare use:followReading>
                            <!-- eslint-disable-next-line svelte/no-at-html-tags -- posts are files of this repository -->
                            {@html post.html.body}
                        </div>

                        <div class="blog-end">
                            <a class="btn btn-ghost btn-xl" href={resolve("/blog")}>
                                <Icon name="arrow-left" />
                                {m.nav_blog()}
                            </a>
                        </div>
                    {/key}
                </div>
            </div>
        </article>
    </section>
{:else}
    <section class="page-route page blog-page">
        <div class="site-wrap">
            <PageHeader title={m.blog_post_not_found()}>
                {@render backLink()}
            </PageHeader>
        </div>
    </section>
{/if}
