<script lang="ts">
    import { onMount, tick } from "svelte";
    import { cubicOut } from "svelte/easing";
    import { Tween, prefersReducedMotion } from "svelte/motion";
    import { inView } from "#lib/actions/in-view.js";
    import { reveal } from "#lib/actions/reveal.js";
    import { m } from "#lib/paraglide/messages.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";

    /**
     * The results of the render tests of VitaAutotests on the latest build of Vita3K. VitaAutotests runs
     * them once a month, and publishes each run as a release tagged rendertest-*, see
     * tools/rendertest in that repository: the captures are its assets, and its body holds a JSON
     * comment with the tests and how they ended. Read in the browser, with the release API and the
     * assets' own links, so a deploy of this site isn't needed for new results.
     */
    // `?repo=<owner>/<name>` reads the releases of a fork, to try the workflow there
    const REPOSITORY =
        (typeof location !== "undefined" &&
            new URLSearchParams(location.search).get("repo")?.match(/^[\w.-]+\/[\w.-]+$/)?.[0]) ||
        "Vita3K/VitaAutotests";
    const RELEASES_URL = `https://api.github.com/repos/${REPOSITORY}/releases?per_page=30`;
    const META = /<!--\s*rendertest\s+(\{[\s\S]*\})\s*-->/;
    // What run_tests.py says of a capture that differs: "capture <name> differs from the Vita: <n> pixels ..."
    const CAPTURE_DIFFERS = /capture (\S+) differs from the Vita: (\d+) pixels/g;
    // Every capture is the 960x544 display
    const CAPTURE_PIXELS = 960 * 544;

    type TestStatus = { status: string; reason: string };
    type Meta = {
        build: string;
        commit: string;
        autotests: string;
        date: string;
        /** The captures of each test, the ones with an image a Vita gave */
        captures: Record<string, string[]>;
        status: Record<string, Record<string, TestStatus>>;
    };
    type Run = Meta & { tag: string; backends: string[]; assets: Record<string, string> };
    type Release = {
        tag_name: string;
        body: string | null;
        assets: { name: string; browser_download_url: string }[];
    };
    type Drawn = { image?: string; diff?: string; match: boolean; pixels?: number };

    const BACKEND_NAMES: Record<string, string> = { vulkan: "Vulkan", opengl: "OpenGL" };
    const backendName = (backend: string) => BACKEND_NAMES[backend] ?? backend;

    let runs: Run[] = $state([]);
    let selected = $state("");
    let loading = $state(true);
    let failed = $state(false);
    let onlyDiffering = $state(false);
    let showDifferences = $state(false);
    /** The images of the differences are only loaded once somebody asks for them. */
    let differencesWanted = $state(false);
    let overviewSeen = $state(false);

    let run = $derived(runs.find((entry) => entry.tag === selected));

    /** Takes the totals from nothing up to what they are, again for every run that is picked. */
    const rise = new Tween(0, { duration: 1100, easing: cubicOut });

    $effect(() => {
        if (selected) {
            rise.set(0, { duration: 0 });
            rise.set(1, prefersReducedMotion.current ? { duration: 0 } : undefined);
        }
    });

    const referenceUrl = (shown: Run, test: string, capture: string) =>
        `https://raw.githubusercontent.com/${REPOSITORY}/${shown.autotests}/tests/render/${test}.${capture}.png`;

    /** How many pixels of each capture of a test differ, from what run_tests.py printed for it. */
    function differingPixels(shown: Run, backend: string, test: string): Record<string, number> {
        const reason = shown.status[backend]?.[test]?.reason ?? "";

        return Object.fromEntries([...reason.matchAll(CAPTURE_DIFFERS)].map((match) => [match[1], Number(match[2])]));
    }

    /** What a backend drew for a capture: its image, and the image of the pixels that differ if it differs. */
    function drawn(shown: Run, backend: string, test: string, capture: string): Drawn {
        const image = shown.assets[`${backend}.${test}.${capture}.png`];
        const diff = shown.assets[`${backend}.${test}.${capture}.diff.png`];

        return {
            image,
            diff,
            match: image !== undefined && diff === undefined,
            pixels: differingPixels(shown, backend, test)[capture],
        };
    }

    /** Why a test failed besides its captures, like output that differs or a crash. */
    function otherReasons(shown: Run, backend: string, test: string): string[] {
        const status = shown.status[backend]?.[test];

        if (!status || status.status === "PASS" || status.status === "SKIP") {
            return [];
        }

        if (!status.reason) {
            return [status.status];
        }

        return status.reason.split("; ").filter((reason) => reason && !reason.startsWith("capture "));
    }

    function differs(shown: Run, test: string, capture: string): boolean {
        return shown.backends.some((backend) => !drawn(shown, backend, test, capture).match);
    }

    /** Every capture in the order of the table, and whether a backend draws it like the Vita. */
    function results(shown: Run, backend: string) {
        return Object.keys(shown.captures)
            .sort()
            .flatMap((test) =>
                shown.captures[test].map((capture, index) => ({
                    test,
                    capture,
                    // The first one is reached together with the name of its test.
                    target: index === 0 ? `test-${test}` : `test-${test}.${capture}`,
                    match: drawn(shown, backend, test, capture).match,
                })),
            );
    }

    /** A stroke can stand for a capture that the filter hides. */
    async function showCapture(target: string) {
        if (!document.getElementById(target)) {
            onlyDiffering = false;
            await tick();
            document.getElementById(target)?.scrollIntoView();
        }
    }

    function view(differences: boolean) {
        showDifferences = differences;
        differencesWanted ||= differences;
    }

    function percent(pixels: number): string {
        const share = (pixels / CAPTURE_PIXELS) * 100;

        return share >= 10 ? share.toFixed(0) : share >= 0.1 ? share.toFixed(1) : "<0.1";
    }

    /** The tests and captures to show, all of them or only the ones that differ. */
    let shown = $derived.by(() => {
        const current: Run | undefined = run;

        if (!current) {
            return [];
        }

        return Object.keys(current.captures)
            .sort()
            .map((test) => ({
                test,
                captures: current.captures[test].filter(
                    (capture) =>
                        !onlyDiffering ||
                        differs(current, test, capture) ||
                        current.backends.some((backend) => otherReasons(current, backend, test).length > 0),
                ),
            }))
            .filter((entry) => entry.captures.length > 0);
    });

    function toRun(release: Release): Run | null {
        const meta = release.body?.match(META)?.[1];

        if (!release.tag_name.startsWith("rendertest-") || !meta) {
            return null;
        }

        try {
            const parsed = JSON.parse(meta) as Meta;
            const assets = Object.fromEntries(
                release.assets.map((asset) => [asset.name, asset.browser_download_url]),
            );

            return { ...parsed, tag: release.tag_name, backends: Object.keys(parsed.status), assets };
        } catch {
            return null;
        }
    }

    onMount(async () => {
        try {
            const response = await fetch(RELEASES_URL);

            if (!response.ok) {
                throw new Error(`HTTP ${response.status}`);
            }

            const releases = (await response.json()) as Release[];
            runs = releases.map(toRun).filter((entry): entry is Run => entry !== null);
            selected = runs[0]?.tag ?? "";
        } catch {
            failed = true;
        } finally {
            loading = false;
        }

        // The link to a test arrives before the test does.
        await tick();

        const linked = document.getElementById(location.hash.slice(1));

        if (linked) {
            linked.scrollIntoView();
            // Follows the link again now that there is something to find, so that :target matches.
            location.replace(location.href);
        }
    });
</script>

<svelte:head>
    <title>Vita3K - {m.nav_rendertest()}</title>
</svelte:head>

<CompositeMeta key="title" content="Vita3K - {m.nav_rendertest()}" />
<CompositeMeta key="description" content={m.rendertest_meta_description()} />

{#snippet result(entry: Drawn)}
    {#if entry.match}
        <span class="rt-result rt-ok"><Icon name="check" />{m.rendertest_matches()}</span>
    {:else if !entry.image}
        <span class="rt-result rt-bad"><Icon name="close" />{m.rendertest_missing()}</span>
    {:else if entry.pixels !== undefined}
        <span
            class="rt-result rt-bad"
            title={m.rendertest_differs_pixels({ pixels: entry.pixels.toLocaleString() })}
            ><Icon name="close" />{m.rendertest_differs({ percent: percent(entry.pixels) })}</span
        >
    {:else}
        <span class="rt-result rt-bad"><Icon name="close" /><span class="visually-hidden">✗</span></span>
    {/if}
{/snippet}

<section class="page-route page rendertest-page">
    <div class="site-wrap">
        <PageHeader title={m.nav_rendertest()} description={m.rendertest_description()} />

        {#if failed}
            <div class="site-grid">
                <p class="rt-message rt-message--error" role="alert">{m.rendertest_error()}</p>
            </div>
        {:else if !loading && runs.length === 0}
            <div class="site-grid">
                <p class="rt-message">{m.rendertest_no_runs()}</p>
            </div>
        {:else if run}
            <!-- One set of columns for everything: what is tested on the left, then one per backend -->
            <div class="rt-body" style="--backends: {run.backends.length}">
                <div class="rt-axes rt-summary">
                    <div class="rt-run">
                        <label class="rt-run-select">
                            <span>{m.rendertest_run()}</span>
                            <span class="rt-select">
                                <select bind:value={selected}>
                                    {#each runs as entry (entry.tag)}
                                        <option value={entry.tag}
                                            >{entry.date} · {m.rendertest_build({ build: entry.build })}</option
                                        >
                                    {/each}
                                </select>
                                <Icon name="chevron" />
                            </span>
                        </label>
                        <p class="rt-run-meta">
                            <a href="https://github.com/Vita3K/Vita3K/commit/{run.commit}" target="_blank" rel="noopener"
                                >{m.rendertest_tested({ build: run.build, date: run.date })}<Icon name="external" /></a
                            >
                            <a href="https://github.com/{REPOSITORY}/commit/{run.autotests}" target="_blank" rel="noopener"
                                >VitaAutotests {run.autotests.slice(0, 8)}<Icon name="external" /></a
                            >
                        </p>
                    </div>

                    {#each run.backends as backend (backend)}
                        {@const captures = results(run, backend)}
                        {@const passing = captures.filter(({ match }) => match).length}
                        <div class="rt-score">
                            <p class="rt-score-name">{backendName(backend)}</p>
                            <p class="rt-score-count">
                                <strong>{Math.round(passing * rise.current)}</strong> / {captures.length}
                            </p>
                            <!-- One stroke per capture, so the two bars can be held against each other. The
                                 table has the same links for the keyboard. -->
                            {#key run.tag}
                                <div class="rt-score-bar" aria-hidden="true">
                                    {#each captures as { test, capture, target, match }, index (`${test}.${capture}`)}
                                        <a
                                            class:rt-differs={!match}
                                            style="--delay: {Math.round((index / captures.length) * 900)}ms"
                                            href="#{target}"
                                            title="{test} · {capture}"
                                            tabindex="-1"
                                            onclick={() => showCapture(target)}
                                        ></a>
                                    {/each}
                                </div>
                            {/key}
                            <p class="rt-score-label">{m.rendertest_captures_match()}</p>
                        </div>
                    {/each}
                </div>

                <div class="rt-axes rt-controls">
                    <button
                        type="button"
                        class="rt-chip"
                        class:active={onlyDiffering}
                        aria-pressed={onlyDiffering}
                        onclick={() => (onlyDiffering = !onlyDiffering)}>{m.rendertest_only_differing()}</button
                    >
                    <div class="rt-view" role="group" aria-label={m.rendertest_view()}>
                        <span class="rt-view-label" aria-hidden="true">{m.rendertest_view()}</span>
                        <div class="rt-segmented" class:rt-segmented--second={showDifferences}>
                            <button
                                type="button"
                                class:active={!showDifferences}
                                aria-pressed={!showDifferences}
                                onclick={() => view(false)}>{m.rendertest_view_captures()}</button
                            >
                            <button
                                type="button"
                                class:active={showDifferences}
                                aria-pressed={showDifferences}
                                onclick={() => view(true)}>{m.rendertest_view_differences()}</button
                            >
                        </div>
                    </div>
                </div>

                {#if shown.length === 0}
                    <p class="rt-message">{m.rendertest_all_match()}</p>
                {:else}
                    <div class="rt-overview">
                        <table class:rt-seen={overviewSeen}>
                            <colgroup>
                                <col class="rt-col-test" />
                                <col class="rt-col-capture" />
                                {#each run.backends as backend, index (backend)}
                                    <col class:rt-col-backend={index < run.backends.length - 1} />
                                {/each}
                            </colgroup>
                            <thead use:inView={() => (overviewSeen = true)}>
                                <tr>
                                    <th scope="col">{m.rendertest_test()}</th>
                                    <th scope="col">{m.rendertest_capture()}</th>
                                    {#each run.backends as backend (backend)}
                                        <th scope="col">{backendName(backend)}</th>
                                    {/each}
                                </tr>
                            </thead>
                            {#key `${run.tag} ${onlyDiffering}`}
                                {#each shown as entry, order (entry.test)}
                                    <tbody style="--order: {Math.min(order, 12)}">
                                        {#each entry.captures as capture, index (capture)}
                                            <tr>
                                                {#if index === 0}
                                                    <th scope="rowgroup" rowspan={entry.captures.length}>
                                                        <a href="#test-{entry.test}"
                                                            >{#each entry.test.split(/(?<=_)/) as part, at (at)}{part}<wbr
                                                                />{/each}<Icon name="arrow-down" /></a
                                                        >
                                                    </th>
                                                {/if}
                                                <th scope="row" class="rt-capture-name">{capture}</th>
                                                {#each run.backends as backend (backend)}
                                                    {@const entryDrawn = drawn(run, backend, entry.test, capture)}
                                                    <td>
                                                        {@render result(entryDrawn)}
                                                        {#if entryDrawn.image && entryDrawn.pixels}
                                                            <span
                                                                class="rt-share"
                                                                style="--share: {entryDrawn.pixels / CAPTURE_PIXELS}"
                                                            ></span>
                                                        {/if}
                                                    </td>
                                                {/each}
                                            </tr>
                                        {/each}
                                    </tbody>
                                {/each}
                            {/key}
                        </table>
                    </div>

                    <p class="rt-legend">{m.rendertest_legend()}</p>

                    {#each shown as entry (entry.test)}
                        <article class="rt-test" id="test-{entry.test}">
                            <h2>{entry.test}</h2>
                            {#each run.backends as backend (backend)}
                                {#each otherReasons(run, backend, entry.test) as reason (reason)}
                                    <p class="rt-note"><strong>{backendName(backend)}:</strong> {reason}</p>
                                {/each}
                            {/each}

                            {#each entry.captures as capture (capture)}
                                {@const reference = referenceUrl(run, entry.test, capture)}
                                <div class="rt-capture" id="test-{entry.test}.{capture}">
                                    <h3 data-test={entry.test}>{capture}</h3>
                                    <div class="rt-axes" use:reveal>
                                        <figure>
                                            <figcaption><span class="rt-column">{m.rendertest_reference()}</span></figcaption>
                                            <a class="rt-picture" href={reference} target="_blank" rel="noopener">
                                                <img
                                                    src={reference}
                                                    alt="{m.rendertest_reference()}: {entry.test} {capture}"
                                                    width="960"
                                                    height="544"
                                                    loading="lazy"
                                                />
                                                <span class="rt-open"><Icon name="external" /></span>
                                            </a>
                                        </figure>
                                        {#each run.backends as backend (backend)}
                                            {@const entryDrawn = drawn(run, backend, entry.test, capture)}
                                            {@const diff = entryDrawn.diff}
                                            {@const url = showDifferences ? (diff ?? entryDrawn.image) : entryDrawn.image}
                                            {@const alt = `${backendName(backend)}: ${entry.test} ${capture}`}
                                            {@const covered = showDifferences && diff !== undefined}
                                            <figure class:rt-differs={!entryDrawn.match}>
                                                <figcaption>
                                                    <span class="rt-column">{backendName(backend)}</span>
                                                    {@render result(entryDrawn)}
                                                </figcaption>
                                                {#if url}
                                                    <a class="rt-picture" href={url} target="_blank" rel="noopener">
                                                        {#if entryDrawn.image}
                                                            <img
                                                                src={entryDrawn.image}
                                                                alt={covered ? "" : alt}
                                                                width="960"
                                                                height="544"
                                                                loading="lazy"
                                                            />
                                                        {/if}
                                                        <!-- Lies over the capture, so one fades into the other -->
                                                        {#if diff && (differencesWanted || !entryDrawn.image)}
                                                            <img
                                                                class="rt-diff"
                                                                class:rt-diff--shown={showDifferences}
                                                                src={diff}
                                                                alt={covered ? alt : ""}
                                                                width="960"
                                                                height="544"
                                                                loading="lazy"
                                                            />
                                                        {/if}
                                                        <span class="rt-open"><Icon name="external" /></span>
                                                    </a>
                                                {:else}
                                                    <div class="rt-picture rt-missing">{m.rendertest_missing()}</div>
                                                {/if}
                                            </figure>
                                        {/each}
                                    </div>
                                </div>
                            {/each}
                        </article>
                    {/each}
                {/if}
            </div>
        {:else}
            <div class="site-grid">
                <p class="rt-message rt-message--loading" role="status">{m.rendertest_loading()}</p>
            </div>
        {/if}
    </div>
</section>

<style>
    /* The breakpoints are $compact (1240px) and $phone (720px) of _layout.scss. */

    .rendertest-page {
        --rt-line: 1px solid rgb(255 255 255 / 0.14);
        --rt-muted: rgb(255 255 255 / 0.74);
        --rt-faint: rgb(255 255 255 / 0.62);
        --rt-ok: #3fb950;
        --rt-bad: #f85149;
        --rt-ease: cubic-bezier(0.22, 1, 0.36, 1);
        --rt-controls-height: 60px;
    }

    .rendertest-page p {
        margin: 0;
    }

    /* Columns 1-4 of the page for what is tested, the other eight shared by the backends. */
    .rt-axes {
        display: grid;
        grid-template-columns:
            calc((100% - 11 * var(--page-gutter)) / 3 + 3 * var(--page-gutter))
            repeat(var(--backends), minmax(0, 1fr));
        column-gap: var(--page-gutter);
    }

    .rt-message {
        grid-column: 5 / -1;
        padding: 40px 0;
        color: var(--rt-muted);
    }

    .rendertest-page .rt-message--error {
        margin-top: 40px;
        padding: 20px 24px;
        border: 1px solid rgb(248 81 73 / 0.45);
        border-radius: 16px;
        background: rgb(248 81 73 / 0.12);
        color: #fff;
        animation: rt-rise 0.6s var(--rt-ease);
    }

    .rt-message--loading {
        animation: rt-breathe 1.1s ease-in-out infinite alternate;
    }

    /* The run, and how many captures each backend got right */

    .rt-summary {
        padding-block: 40px 44px;
    }

    .rt-run-select {
        display: block;
        max-width: 22rem;
    }

    .rt-run-select > span:first-child {
        display: block;
        margin-bottom: 8px;
        color: var(--rt-faint);
        font-size: 0.8125rem;
        font-weight: 600;
        line-height: 1.5;
    }

    .rt-select {
        position: relative;
        display: block;
    }

    .rt-select :global(.icon) {
        position: absolute;
        top: 50%;
        right: 18px;
        width: 14px;
        height: 14px;
        translate: 0 -50%;
        color: #f05f40;
        transition: transform 0.35s var(--rt-ease);
        pointer-events: none;
    }

    .rt-select:hover :global(.icon) {
        transform: translateY(3px);
    }

    select {
        appearance: none;
        width: 100%;
        min-height: 48px;
        padding: 8px 44px 8px 20px;
        overflow: hidden;
        border: 1px solid rgb(255 255 255 / 0.22);
        border-radius: 24px;
        background: rgb(255 255 255 / 0.04);
        color: #fff;
        font-weight: 600;
        text-overflow: ellipsis;
        cursor: pointer;
        transition: border-color 0.2s;
    }

    select:hover {
        border-color: rgb(255 255 255 / 0.4);
    }

    select:focus-visible {
        border-radius: 24px;
    }

    option {
        background: #202020;
    }

    .rt-run-meta {
        display: grid;
        justify-items: start;
        gap: 6px;
        font-size: 0.875rem;
        line-height: 1.5;
    }

    .rt-run .rt-run-meta {
        margin-top: 18px;
    }

    .rt-run-meta a {
        padding-right: 20px;
        color: var(--rt-muted);
        text-decoration: none;
    }

    .rt-run-meta a:hover {
        color: #ff8b6f;
    }

    .rt-run-meta :global(.icon) {
        width: 13px;
        height: 13px;
        /* Takes no room of its own, so it never ends up alone on a line. */
        margin-inline: 7px -20px;
        vertical-align: -1px;
        color: #f05f40;
        transition: transform 0.35s var(--rt-ease);
    }

    .rt-run-meta a:hover :global(.icon) {
        transform: translate(2px, -2px);
    }

    .rt-score-name {
        font-weight: 600;
        line-height: 1.4;
    }

    .rt-score-count {
        color: rgb(255 255 255 / 0.58);
        font-size: clamp(1.75rem, 2.4vw, 2.125rem);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        line-height: 1;
        letter-spacing: -0.01em;
        white-space: nowrap;
    }

    .rt-score .rt-score-count {
        margin-top: 14px;
    }

    .rt-score-count strong {
        display: inline-block;
        color: #fff;
        font-size: 2.35em;
        font-weight: 800;
        line-height: 0.8;
        letter-spacing: -0.04em;
    }

    .rt-score-bar {
        display: flex;
        height: 24px;
        margin-top: 22px;
    }

    .rt-score-bar a {
        flex: 1;
        min-width: 0;
        /* The gap belongs to the stroke, so the pointer never falls between two of them. */
        border-right: min(2px, 0.25vw) solid transparent;
        background: var(--rt-ok) padding-box;
        transform-origin: bottom;
        animation: rt-grow 0.6s var(--rt-ease) var(--delay) backwards;
        transition: transform 0.2s;
    }

    .rt-score-bar a:last-child {
        border-right: 0;
    }

    .rt-score-bar a.rt-differs {
        background-color: var(--rt-bad);
    }

    .rt-score-bar a:hover {
        transform: scaleY(1.4);
    }

    .rt-score-label {
        color: var(--rt-muted);
        font-size: 0.875rem;
        line-height: 1.5;
    }

    .rt-score .rt-score-label {
        margin-top: 10px;
    }

    /* The switches stay in reach while the pictures go by. */

    .rt-controls {
        position: sticky;
        top: var(--nav-height);
        z-index: 3;
        align-items: center;
        justify-items: start;
        height: var(--rt-controls-height);
        border-block: var(--rt-line);
        background: #191919;
        /* The frames of the pictures stand out a little on both sides. */
        box-shadow:
            -3px 0 #191919,
            3px 0 #191919;
    }

    .rt-chip,
    .rt-segmented button {
        min-height: 36px;
        padding: 4px 16px;
        border: 1px solid transparent;
        border-radius: 18px;
        background: none;
        color: #fff;
        font-size: 0.875rem;
        font-weight: 600;
        line-height: 1.3;
        white-space: nowrap;
        transition:
            background-color 0.25s,
            border-color 0.2s,
            color 0.25s;
    }

    .rt-chip:focus-visible,
    .rt-segmented button:focus-visible {
        border-radius: 18px;
    }

    .rt-chip {
        border-color: rgb(255 255 255 / 0.22);
    }

    .rt-chip:hover {
        border-color: #fff;
    }

    .rt-chip.active {
        border-color: #fff;
        background: #fff;
        color: #191919;
    }

    .rt-view {
        display: flex;
        align-items: center;
        gap: 14px;
    }

    .rt-view-label {
        color: var(--rt-faint);
        font-size: 0.875rem;
    }

    .rt-segmented {
        position: relative;
        display: grid;
        grid-template-columns: 1fr 1fr;
        border-radius: 18px;
        background: rgb(255 255 255 / 0.09);
        isolation: isolate;
    }

    /* The white pill slides under the word that is on. */
    .rt-segmented::before {
        content: "";
        position: absolute;
        inset: 0 50% 0 0;
        z-index: -1;
        border-radius: 18px;
        background: #fff;
        transition: transform 0.4s var(--rt-ease);
    }

    .rt-segmented--second::before {
        transform: translateX(100%);
    }

    .rt-segmented button.active {
        color: #191919;
    }

    /* The table */

    .rt-overview {
        container-type: inline-size;
    }

    table {
        width: 100%;
        table-layout: fixed;
        border-collapse: separate;
        border-spacing: 0;
        font-size: 0.9375rem;
        line-height: 1.5;
    }

    /* A third of the page and its gutter, which puts the backends on the same columns as above. */
    .rt-col-test {
        width: calc((100cqi + var(--page-gutter)) / 3 * 0.58);
    }

    .rt-col-capture {
        width: calc((100cqi + var(--page-gutter)) / 3 * 0.42);
    }

    .rt-col-backend {
        width: calc((100cqi + var(--page-gutter)) * 2 / 3 / var(--backends));
    }

    th,
    td {
        position: relative;
        padding: 8px var(--page-gutter) 8px 0;
        border-bottom: 1px solid rgb(255 255 255 / 0.07);
        font-weight: 500;
        text-align: left;
        vertical-align: top;
        overflow-wrap: anywhere;
    }

    th:last-child,
    td:last-child {
        padding-right: 0;
    }

    thead th,
    th[scope="rowgroup"],
    tbody tr:last-child > * {
        border-bottom-color: rgb(255 255 255 / 0.14);
    }

    thead th {
        padding-top: 20px;
        color: var(--rt-faint);
        font-size: 0.8125rem;
        font-weight: 600;
    }

    tbody {
        animation: rt-rise 0.5s var(--rt-ease) calc(var(--order) * 30ms) backwards;
    }

    tbody a {
        color: #fff;
        font-weight: 600;
        text-decoration: none;
    }

    tbody a:hover {
        color: #ff8b6f;
    }

    tbody a :global(.icon) {
        width: 13px;
        height: 13px;
        margin-inline: 7px -20px;
        vertical-align: -1px;
        color: #f05f40;
        opacity: 0;
        transform: translateY(-6px);
        transition:
            opacity 0.2s,
            transform 0.35s var(--rt-ease);
    }

    tbody:hover a :global(.icon),
    tbody a:focus-visible :global(.icon) {
        opacity: 1;
        transform: none;
    }

    .rt-capture-name {
        color: var(--rt-muted);
    }

    /* How much of the capture differs, drawn along the line below it. */
    .rt-share {
        position: absolute;
        inset: auto var(--page-gutter) -1px 0;
        height: 2px;
        background: var(--rt-bad);
        transform: scaleX(0);
        transform-origin: left;
        transition: transform 1s var(--rt-ease) calc(0.15s + var(--order) * 40ms);
    }

    td:last-child .rt-share {
        right: 0;
    }

    .rt-seen .rt-share {
        transform: scaleX(var(--share));
    }

    .rt-result {
        display: inline-flex;
        align-items: baseline;
        gap: 8px;
    }

    .rt-result :global(.icon) {
        width: 14px;
        height: 14px;
        stroke-width: 3;
        translate: 0 2px;
    }

    .rt-ok {
        color: var(--rt-faint);
    }

    .rt-ok :global(.icon) {
        color: var(--rt-ok);
    }

    .rt-bad {
        color: #fff;
        font-weight: 600;
    }

    .rt-bad :global(.icon) {
        color: var(--rt-bad);
    }

    /* The pictures */

    .rendertest-page .rt-legend {
        max-width: 56em;
        margin-block: 48px 40px;
        color: var(--rt-muted);
        font-size: 0.875rem;
        line-height: 1.7;
        text-wrap: pretty;
    }

    .rt-test {
        padding-block: 28px 40px;
        border-top: var(--rt-line);
    }

    .rt-test,
    .rt-capture {
        scroll-margin-top: calc(var(--nav-height) + var(--rt-controls-height) - 1px);
    }

    /* The bar with the filters lies over what is focused right below it. */
    .rt-overview a,
    .rt-picture {
        scroll-margin-top: calc(var(--nav-height) + var(--rt-controls-height) + 8px);
    }

    .rt-test h2 {
        margin: 0;
        font-size: 1.375rem;
        line-height: 1.35;
        overflow-wrap: anywhere;
    }

    .rt-capture {
        padding-top: 18px;
    }

    .rt-capture h3 {
        margin: 0 0 10px;
        color: var(--rt-muted);
        font-size: 1rem;
        font-weight: 600;
        line-height: 1.5;
        letter-spacing: -0.01em;
        overflow-wrap: anywhere;
    }

    /* Whoever follows a link to a capture does not see the name of its test above it. */
    .rt-capture:target h3::before {
        content: attr(data-test) " · ";
        color: #fff;
    }

    .rendertest-page .rt-note {
        margin-top: 8px;
        color: var(--rt-muted);
        font-size: 0.875rem;
        line-height: 1.6;
        overflow-wrap: anywhere;
    }

    .rt-note strong {
        color: var(--rt-bad);
    }

    figure {
        margin: 0;
    }

    figcaption {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0 12px;
        margin-bottom: 8px;
        font-size: 0.875rem;
        line-height: 1.5;
    }

    .rt-column {
        font-weight: 700;
    }

    .rt-picture {
        position: relative;
        display: block;
        aspect-ratio: 960 / 544;
        overflow: hidden;
        border-radius: 4px;
        background: #000;
        box-shadow: 0 0 0 1px rgb(255 255 255 / 0.14);
    }

    .rt-differs .rt-picture {
        box-shadow: 0 0 0 2px var(--rt-bad);
    }

    img {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        image-rendering: pixelated;
    }

    .rt-diff {
        opacity: 0;
        transition: opacity 0.4s;
    }

    .rt-diff--shown {
        opacity: 1;
    }

    .rt-open {
        position: absolute;
        right: 10px;
        bottom: 10px;
        display: grid;
        place-items: center;
        width: 36px;
        height: 36px;
        border-radius: 50%;
        background: #f05f40;
        color: #fff;
        opacity: 0;
        transform: scale(0.5);
        transition:
            opacity 0.2s,
            transform 0.35s var(--rt-ease);
    }

    .rt-open :global(.icon) {
        width: 16px;
        height: 16px;
    }

    .rt-picture:hover .rt-open,
    .rt-picture:focus-visible .rt-open {
        opacity: 1;
        transform: none;
    }

    .rt-missing {
        display: grid;
        place-items: center;
        color: var(--rt-muted);
        font-size: 0.875rem;
    }

    @keyframes rt-grow {
        from {
            transform: scaleY(0);
        }
    }

    @keyframes rt-rise {
        from {
            opacity: 0;
            transform: translateY(10px);
        }
    }

    @keyframes rt-breathe {
        to {
            opacity: 0.5;
        }
    }

    @media (max-width: 77.49875em) {
        .rt-message {
            grid-column: 1 / -1;
        }

        .rt-summary {
            grid-template-columns: repeat(var(--backends), minmax(0, 1fr));
            row-gap: 36px;
            padding-block: 32px 36px;
        }

        .rt-run {
            grid-column: 1 / -1;
            display: flex;
            flex-wrap: wrap;
            align-items: end;
            gap: 14px 32px;
        }

        .rt-run-select {
            flex: 0 1 22rem;
        }

        .rt-run .rt-run-meta {
            gap: 2px;
            margin: 0;
        }

        table {
            font-size: 0.875rem;
        }

        .rt-capture .rt-axes {
            --page-gutter: 14px;
        }

        .rt-controls {
            display: flex;
            gap: 32px;
        }
    }

    @media (max-width: 44.99875em) {
        .rt-run-select {
            flex-basis: 100%;
            max-width: none;
        }

        .rt-score-count {
            font-size: clamp(1.25rem, 6vw, 1.75rem);
        }

        .rt-score-bar {
            height: 20px;
        }

        /* A single row that scrolls sideways where it does not fit. */
        .rt-controls {
            gap: 8px;
            margin-inline: calc(var(--page-margin) * -1);
            padding-inline: var(--page-margin);
            overflow-x: auto;
            scrollbar-width: none;
        }

        .rt-view {
            margin-left: auto;
        }

        .rt-view-label {
            display: none;
        }

        .rt-chip,
        .rt-segmented button {
            padding-inline: 12px;
            font-size: 0.8125rem;
        }

        /* The name of the test gets a row of its own above its captures. */
        table,
        thead,
        tbody {
            display: block;
        }

        tr {
            display: grid;
            grid-template-columns: minmax(0, 0.85fr) repeat(var(--backends), minmax(0, 1fr));
        }

        th,
        td,
        thead th {
            padding: 7px 10px 7px 0;
        }

        thead th {
            padding-top: 16px;
        }

        thead th:first-child,
        th[scope="rowgroup"] {
            grid-column: 1 / -1;
            border-bottom: 0;
        }

        thead th:first-child {
            padding-bottom: 0;
        }

        thead th:nth-child(2) {
            padding-left: 14px;
        }

        th[scope="rowgroup"] {
            padding: 12px 0 0;
        }

        .rt-capture-name {
            padding-left: 14px;
        }

        .rt-share {
            right: 10px;
        }

        .rt-result {
            gap: 6px;
        }

        .rendertest-page .rt-legend {
            margin-block: 32px;
        }

        .rt-capture .rt-axes {
            grid-template-columns: minmax(0, 1fr);
            row-gap: 16px;
        }

        .rt-capture + .rt-capture {
            margin-top: 16px;
        }
    }

    /* 380px: no room for three columns, so the name of a capture stands above its results. */
    @media (max-width: 23.75em) {
        .rt-controls {
            gap: 6px;
        }

        .rt-chip,
        .rt-segmented button {
            padding-inline: 8px;
            font-size: 0.75rem;
        }

        tr {
            grid-template-columns: repeat(var(--backends), minmax(0, 1fr));
        }

        thead th:first-child {
            grid-column: auto;
        }

        thead th:nth-child(2) {
            grid-column: 2 / -1;
            padding: 16px 0 0;
            border-bottom: 0;
        }

        thead th:nth-child(n + 3) {
            padding-top: 4px;
        }

        .rt-capture-name {
            grid-column: 1 / -1;
            padding: 8px 0 0;
            border-bottom: 0;
        }

        td {
            padding-top: 2px;
        }
    }

    /* A finger is wider than a stroke. */
    @media (hover: none) {
        .rt-score-bar a {
            pointer-events: none;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .rendertest-page .rt-message,
        .rt-score-bar a,
        tbody {
            animation: none;
        }

        .rt-share,
        .rt-segmented::before,
        .rt-diff,
        .rt-open,
        .rendertest-page :global(.icon) {
            transition: none;
        }
    }
</style>
