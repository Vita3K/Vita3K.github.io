<script lang="ts">
    import { onMount } from "svelte";
    import { m } from "#lib/paraglide/messages.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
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

    let run = $derived(runs.find((entry) => entry.tag === selected));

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

    function matched(shown: Run, backend: string): [number, number] {
        const all = Object.entries(shown.captures).flatMap(([test, names]) => names.map((name) => [test, name]));

        return [all.filter(([test, name]) => drawn(shown, backend, test, name).match).length, all.length];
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
    });
</script>

<svelte:head>
    <title>Vita3K - {m.nav_rendertest()}</title>
</svelte:head>

<CompositeMeta key="title" content="Vita3K - {m.nav_rendertest()}" />
<CompositeMeta key="description" content={m.rendertest_meta_description()} />

<section class="page-route rendertest-page">
    <div class="container">
        <PageHeader title={m.nav_rendertest()} description={m.rendertest_description()} />
    </div>

    <div class="container rt-shell">
        {#if failed}
            <p class="rt-feedback">{m.rendertest_error()}</p>
        {:else if !loading && runs.length === 0}
            <p class="rt-feedback">{m.rendertest_no_runs()}</p>
        {:else if run}
            <div class="rt-run">
                <label class="rt-run-select">
                    <span>{m.rendertest_run()}</span>
                    <select bind:value={selected}>
                        {#each runs as entry (entry.tag)}
                            <option value={entry.tag}>{entry.date} · {m.rendertest_build({ build: entry.build })}</option>
                        {/each}
                    </select>
                </label>
                <p class="rt-run-meta">
                    <a href="https://github.com/Vita3K/Vita3K/commit/{run.commit}" target="_blank" rel="noopener"
                        >{m.rendertest_tested({ build: run.build, date: run.date })}</a
                    >
                    ·
                    <a href="https://github.com/{REPOSITORY}/commit/{run.autotests}" target="_blank" rel="noopener"
                        >VitaAutotests {run.autotests.slice(0, 8)}</a
                    >
                </p>
            </div>

            <div class="rt-scores">
                {#each run.backends as backend (backend)}
                    {@const [passing, total] = matched(run, backend)}
                    <div class="rt-score">
                        <span class="rt-score-name">{backendName(backend)}</span>
                        <span class="rt-score-count"><strong>{passing}</strong> / {total}</span>
                        <span class="rt-score-label">{m.rendertest_captures_match()}</span>
                        <span class="rt-score-track"
                            ><span class="rt-score-bar" style="width: {total ? (passing / total) * 100 : 0}%"></span></span
                        >
                    </div>
                {/each}
            </div>

            <div class="rt-controls">
                <button
                    type="button"
                    class="rt-chip"
                    class:active={onlyDiffering}
                    aria-pressed={onlyDiffering}
                    onclick={() => (onlyDiffering = !onlyDiffering)}>{m.rendertest_only_differing()}</button
                >
                <div class="rt-segmented" role="group" aria-label={m.rendertest_view()}>
                    <span>{m.rendertest_view()}</span>
                    <button
                        type="button"
                        class:active={!showDifferences}
                        aria-pressed={!showDifferences}
                        onclick={() => (showDifferences = false)}>{m.rendertest_view_captures()}</button
                    >
                    <button
                        type="button"
                        class:active={showDifferences}
                        aria-pressed={showDifferences}
                        onclick={() => (showDifferences = true)}>{m.rendertest_view_differences()}</button
                    >
                </div>
            </div>

            {#if shown.length === 0}
                <p class="rt-feedback">{m.rendertest_all_match()}</p>
            {:else}
                <table class="rt-overview">
                    <thead>
                        <tr>
                            <th>{m.rendertest_test()}</th>
                            <th>{m.rendertest_capture()}</th>
                            {#each run.backends as backend (backend)}
                                <th>{backendName(backend)}</th>
                            {/each}
                        </tr>
                    </thead>
                    <tbody>
                        {#each shown as entry (entry.test)}
                            {#each entry.captures as capture, index (capture)}
                                <tr>
                                    {#if index === 0}
                                        <th scope="row" rowspan={entry.captures.length}
                                            ><a href="#test-{entry.test}">{entry.test}</a></th
                                        >
                                    {/if}
                                    <td>{capture}</td>
                                    {#each run.backends as backend (backend)}
                                        {@const result = drawn(run, backend, entry.test, capture)}
                                        <td class={result.match ? "rt-ok" : "rt-bad"}>
                                            {#if result.match}
                                                ✓ {m.rendertest_matches()}
                                            {:else if !result.image}
                                                ✗ {m.rendertest_missing()}
                                            {:else if result.pixels !== undefined}
                                                ✗ {m.rendertest_differs({ percent: percent(result.pixels) })}
                                            {:else}
                                                ✗
                                            {/if}
                                        </td>
                                    {/each}
                                </tr>
                            {/each}
                        {/each}
                    </tbody>
                </table>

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
                            <h3>{capture}</h3>
                            <div class="rt-images" style="--columns: {run.backends.length + 1}">
                                <figure>
                                    <figcaption><span class="rt-column">{m.rendertest_reference()}</span></figcaption>
                                    <a href={referenceUrl(run, entry.test, capture)} target="_blank" rel="noopener">
                                        <img
                                            src={referenceUrl(run, entry.test, capture)}
                                            alt="{m.rendertest_reference()}: {entry.test} {capture}"
                                            loading="lazy"
                                        />
                                    </a>
                                </figure>
                                {#each run.backends as backend (backend)}
                                    {@const result = drawn(run, backend, entry.test, capture)}
                                    {@const url = showDifferences ? (result.diff ?? result.image) : result.image}
                                    <figure class:rt-differs={!result.match}>
                                        <figcaption>
                                            <span class="rt-column">{backendName(backend)}</span>
                                            {#if result.match}
                                                <span class="rt-ok">✓ {m.rendertest_matches()}</span>
                                            {:else if !result.image}
                                                <span class="rt-bad">✗ {m.rendertest_missing()}</span>
                                            {:else if result.pixels !== undefined}
                                                <span
                                                    class="rt-bad"
                                                    title={m.rendertest_differs_pixels({
                                                        pixels: result.pixels.toLocaleString(),
                                                    })}>✗ {m.rendertest_differs({ percent: percent(result.pixels) })}</span
                                                >
                                            {:else}
                                                <span class="rt-bad">✗</span>
                                            {/if}
                                        </figcaption>
                                        {#if url}
                                            <a href={url} target="_blank" rel="noopener">
                                                <img
                                                    src={url}
                                                    alt="{backendName(backend)}: {entry.test} {capture}"
                                                    loading="lazy"
                                                />
                                            </a>
                                        {:else}
                                            <div class="rt-missing">{m.rendertest_missing()}</div>
                                        {/if}
                                    </figure>
                                {/each}
                            </div>
                        {/each}
                    </article>
                {/each}
            {/if}
        {:else}
            <p class="rt-feedback">{m.rendertest_loading()}</p>
        {/if}
    </div>
</section>

<style>
    .rendertest-page {
        --rt-text: #fff;
        --rt-muted: rgba(255, 255, 255, 0.68);
        --rt-border: rgba(255, 255, 255, 0.1);
        --rt-panel: rgba(255, 255, 255, 0.04);
        --rt-ok: #3fb950;
        --rt-bad: #f85149;

        padding-bottom: 5rem;
        background: #191919;
        color: var(--rt-text);
    }

    .rt-shell {
        display: grid;
        gap: 1.5rem;
    }

    .rt-shell a {
        color: #f05f40;
    }

    .rt-feedback {
        margin: 0;
        padding: 0.9rem 1rem;
        border: 1px solid var(--rt-border);
        border-radius: 0.375rem;
        background: var(--rt-panel);
        color: var(--rt-muted);
    }

    .rt-run {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem 1.5rem;
    }

    .rt-run-select {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        color: var(--rt-muted);
    }

    select {
        min-height: 2.5rem;
        padding: 0.4rem 0.75rem;
        border: 1px solid var(--rt-border);
        border-radius: 0.375rem;
        background: #222;
        color: var(--rt-text);
    }

    .rt-run-meta {
        margin: 0;
        color: var(--rt-muted);
    }

    .rt-scores {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
        gap: 1rem;
    }

    .rt-score {
        display: grid;
        gap: 0.35rem;
        padding: 1rem 1.2rem;
        border: 1px solid var(--rt-border);
        border-radius: 0.5rem;
        background: var(--rt-panel);
    }

    .rt-score-name {
        font-size: 1.1rem;
        font-weight: 700;
    }

    .rt-score-count {
        color: var(--rt-muted);
        font-size: 1.6rem;
    }

    .rt-score-count strong {
        color: var(--rt-text);
    }

    .rt-score-label {
        color: var(--rt-muted);
        font-size: 0.9rem;
    }

    .rt-score-track {
        height: 0.5rem;
        overflow: hidden;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.08);
    }

    .rt-score-bar {
        display: block;
        height: 100%;
        background: var(--rt-ok);
    }

    .rt-controls {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 0.75rem 1.25rem;
    }

    .rt-chip,
    .rt-segmented button {
        min-height: 2.35rem;
        padding: 0.4rem 0.8rem;
        border: 1px solid var(--rt-border);
        border-radius: 0.375rem;
        background: var(--rt-panel);
        color: var(--rt-text);
        cursor: pointer;
    }

    .rt-chip:hover,
    .rt-segmented button:hover {
        background: rgba(255, 255, 255, 0.08);
    }

    .rt-chip.active,
    .rt-segmented button.active {
        border-color: rgba(240, 95, 64, 0.7);
        background: rgba(240, 95, 64, 0.18);
    }

    .rt-segmented {
        display: flex;
        align-items: center;
        gap: 0.4rem;
    }

    .rt-segmented span {
        margin-right: 0.2rem;
        color: var(--rt-muted);
    }

    .rt-overview {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.95rem;
    }

    .rt-overview th,
    .rt-overview td {
        padding: 0.45rem 0.75rem;
        border-bottom: 1px solid var(--rt-border);
        text-align: left;
        vertical-align: top;
    }

    .rt-overview thead th {
        color: var(--rt-muted);
        font-weight: 600;
    }

    .rt-overview tbody th {
        font-weight: 600;
    }

    .rt-ok {
        color: var(--rt-ok);
    }

    .rt-bad {
        color: var(--rt-bad);
    }

    .rt-legend {
        margin: 0;
        color: var(--rt-muted);
        font-size: 0.9rem;
    }

    .rt-test {
        padding-top: 1.5rem;
        border-top: 1px solid var(--rt-border);
        scroll-margin-top: 5rem;
    }

    .rt-test h2 {
        margin: 0 0 0.5rem;
        font-size: 1.35rem;
    }

    .rt-test h3 {
        margin: 1rem 0 0.5rem;
        color: var(--rt-muted);
        font-size: 1rem;
        font-weight: 600;
    }

    .rt-note {
        margin: 0 0 0.35rem;
        color: var(--rt-bad);
        font-size: 0.9rem;
    }

    .rt-images {
        display: grid;
        grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
        gap: 0.75rem;
    }

    @media (max-width: 768px) {
        .rt-images {
            grid-template-columns: 1fr;
        }
    }

    figure {
        margin: 0;
        padding: 0.5rem;
        border: 2px solid var(--rt-border);
        border-radius: 0.375rem;
        background: var(--rt-panel);
    }

    figure.rt-differs {
        border-color: var(--rt-bad);
    }

    figcaption {
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        margin-bottom: 0.4rem;
        font-size: 0.9rem;
    }

    .rt-column {
        font-weight: 700;
    }

    img {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 960 / 544;
        background: #000;
        image-rendering: pixelated;
    }

    .rt-missing {
        display: grid;
        place-items: center;
        aspect-ratio: 960 / 544;
        background: #000;
        color: var(--rt-muted);
    }
</style>
