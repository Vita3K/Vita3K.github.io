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
    type Release = { tag_name: string; body: string | null; assets: { name: string; browser_download_url: string }[] };

    const BACKEND_NAMES: Record<string, string> = { vulkan: "Vulkan", opengl: "OpenGL" };

    let runs: Run[] = $state([]);
    let selected = $state("");
    let loading = $state(true);
    let failed = $state(false);
    let onlyDiffering = $state(true);
    // The image the reader looks at in place of each backend's, the pixels that differ from the Vita's
    let showDiff = $state(false);

    let run = $derived(runs.find((entry) => entry.tag === selected));

    const referenceUrl = (shown: Run, test: string, capture: string) =>
        `https://raw.githubusercontent.com/${REPOSITORY}/${shown.autotests}/tests/render/${test}.${capture}.png`;

    /** What a backend drew for a capture: its image, and the image of the pixels that differ if it differs. */
    function result(shown: Run, backend: string, test: string, capture: string) {
        const image = shown.assets[`${backend}.${test}.${capture}.png`];
        const diff = shown.assets[`${backend}.${test}.${capture}.diff.png`];

        return { image, diff, match: image !== undefined && diff === undefined };
    }

    /** A test with a capture that doesn't match, or that doesn't end as the Vita's does. */
    function differs(shown: Run, test: string): boolean {
        return shown.backends.some(
            (backend) =>
                !["PASS", "SKIP"].includes(shown.status[backend]?.[test]?.status ?? "FAIL") ||
                shown.captures[test].some((capture) => !result(shown, backend, test, capture).match),
        );
    }

    function matched(shown: Run, backend: string): [number, number] {
        const all = Object.entries(shown.captures).flatMap(([test, names]) => names.map((name) => [test, name]));

        return [all.filter(([test, name]) => result(shown, backend, test, name).match).length, all.length];
    }

    let shownTests = $derived.by(() => {
        const shown: Run | undefined = run;

        return shown
            ? Object.keys(shown.captures)
                  .sort()
                  .filter((test) => !onlyDiffering || differs(shown, test))
            : [];
    });

    function toRun(release: Release): Run | null {
        const meta = release.body?.match(META)?.[1];

        if (!release.tag_name.startsWith("rendertest-") || !meta) {
            return null;
        }

        try {
            const parsed = JSON.parse(meta) as Meta;
            const assets = Object.fromEntries(release.assets.map((asset) => [asset.name, asset.browser_download_url]));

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

<section class="page-route bg-dark text-dark">
    <div class="container">
        <PageHeader title={m.nav_rendertest()} description={m.rendertest_description()} />
    </div>

    <div class="container">
        {#if failed}
            <p>{m.rendertest_error()}</p>
        {:else if !loading && runs.length === 0}
            <p>{m.rendertest_no_runs()}</p>
        {:else if run}
            <div class="controls">
                <label>
                    {m.rendertest_run()}
                    <select class="form-select" bind:value={selected}>
                        {#each runs as entry (entry.tag)}
                            <option value={entry.tag}>{entry.date}, {m.rendertest_build({ build: entry.build })}</option>
                        {/each}
                    </select>
                </label>
                <label class="form-check">
                    <input class="form-check-input" type="checkbox" bind:checked={onlyDiffering} />
                    {m.rendertest_only_differing()}
                </label>
                <label class="form-check">
                    <input class="form-check-input" type="checkbox" bind:checked={showDiff} />
                    {m.rendertest_show_diff()}
                </label>
            </div>

            <p class="about">
                <a href="https://github.com/Vita3K/Vita3K/commit/{run.commit}" target="_blank" rel="noopener"
                    >{m.rendertest_build({ build: run.build })}</a
                >
                ·
                <a
                    href="https://github.com/{REPOSITORY}/commit/{run.autotests}"
                    target="_blank"
                    rel="noopener">VitaAutotests {run.autotests.slice(0, 8)}</a
                >
                {#each run.backends as backend (backend)}
                    {@const [passing, total] = matched(run, backend)}
                    · {BACKEND_NAMES[backend] ?? backend}: {passing}/{total}
                {/each}
            </p>

            {#each shownTests as test (test)}
                <div class="test">
                    <h2>
                        {test}
                        {#each run.backends as backend (backend)}
                            {@const status = run.status[backend]?.[test]}
                            <span
                                class="badge {status?.status === 'PASS' ? 'text-bg-success' : 'text-bg-danger'}"
                                title={status?.reason}>{BACKEND_NAMES[backend] ?? backend}: {status?.status ?? "-"}</span
                            >
                        {/each}
                    </h2>
                    <div class="captures">
                        {#each run.captures[test] as capture (capture)}
                            <div class="capture-name">{capture}</div>
                            <div class="row-images">
                                <figure>
                                    <a href={referenceUrl(run, test, capture)} target="_blank" rel="noopener">
                                        <img src={referenceUrl(run, test, capture)} alt="Vita" loading="lazy" />
                                    </a>
                                    <figcaption>Vita</figcaption>
                                </figure>
                                {#each run.backends as backend (backend)}
                                    {@const drawn = result(run, backend, test, capture)}
                                    {@const url = showDiff ? (drawn.diff ?? drawn.image) : drawn.image}
                                    <figure class:differs={!drawn.match}>
                                        {#if url}
                                            <a href={url} target="_blank" rel="noopener">
                                                <img src={url} alt={backend} loading="lazy" />
                                            </a>
                                        {:else}
                                            <div class="missing">{m.rendertest_missing()}</div>
                                        {/if}
                                        <figcaption>{BACKEND_NAMES[backend] ?? backend}</figcaption>
                                    </figure>
                                {/each}
                            </div>
                        {/each}
                    </div>
                </div>
            {/each}
        {:else}
            <p>{m.rendertest_loading()}</p>
        {/if}
    </div>
</section>

<style>
    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 1.5rem;
        align-items: end;
        margin-bottom: 1rem;
    }

    .about {
        opacity: 0.8;
    }

    .test {
        margin: 2rem 0;
    }

    h2 {
        font-size: 1.25rem;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
    }

    .capture-name {
        margin-top: 1rem;
        font-weight: bold;
    }

    .row-images {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
        gap: 0.75rem;
    }

    figure {
        margin: 0;
        border: 2px solid transparent;
    }

    figure.differs {
        border-color: var(--bs-danger);
    }

    img {
        width: 100%;
        height: auto;
        image-rendering: pixelated;
        background: #000;
    }

    figcaption,
    .missing {
        font-size: 0.85rem;
        opacity: 0.8;
    }
</style>
