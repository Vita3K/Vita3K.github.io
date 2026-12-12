<script lang="ts">
    import { onMount } from "svelte";
    import { m } from "#lib/paraglide/messages.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";

    /**
     * The results of the render tests of VitaAutotests on the latest build of Vita3K, which
     * .github/workflows/rendertest.yml adds to this branch once a month. Read in the browser, since a
     * deploy of the site would otherwise pin the page to the results of the day.
     */
    // `?repo=<owner>/<name>` reads the results of a fork, to try the workflow there
    const REPOSITORY =
        (typeof location !== "undefined" &&
            new URLSearchParams(location.search).get("repo")?.match(/^[\w.-]+\/[\w.-]+$/)?.[0]) ||
        "Vita3K/Vita3K.github.io";
    const RESULTS_URL = `https://raw.githubusercontent.com/${REPOSITORY}/rendertest-results`;

    type BackendSummary = { matched: number; total: number };
    type RunSummary = {
        id: string;
        date: string;
        build: string;
        commit: string;
        autotests: string;
        summary: Record<string, BackendSummary>;
    };
    type CaptureResult = { image?: string; diff?: string; match: boolean };
    type Capture = { name: string; reference: string | null; results: Record<string, CaptureResult> };
    type TestResult = { name: string; status: Record<string, { status: string; reason: string }>; captures: Capture[] };
    type Run = RunSummary & { backends: string[]; tests: TestResult[] };

    const BACKEND_NAMES: Record<string, string> = { vulkan: "Vulkan", opengl: "OpenGL" };

    let runs: RunSummary[] = $state([]);
    let selected = $state("");
    let run: Run | null = $state(null);
    let loading = $state(true);
    let failed = $state(false);
    let onlyDiffering = $state(true);
    // The image the reader looks at in place of each backend's, the pixels that differ from the Vita's
    let showDiff = $state(false);

    let current = $derived(runs.find((entry) => entry.id === selected));

    const imageUrl = (hash: string) => `${RESULTS_URL}/images/${hash}.png`;

    /** A test with a capture that doesn't match, or that doesn't end as the Vita's does. */
    function differs(test: TestResult, backends: string[]): boolean {
        return backends.some(
            (backend) =>
                !["PASS", "SKIP"].includes(test.status[backend]?.status ?? "FAIL") ||
                test.captures.some((capture) => !capture.results[backend]?.match),
        );
    }

    let shownTests = $derived.by(() => {
        const shown: Run | null = run;

        return shown ? shown.tests.filter((test) => !onlyDiffering || differs(test, shown.backends)) : [];
    });

    async function load<T>(path: string): Promise<T> {
        const response = await fetch(`${RESULTS_URL}/${path}`);

        if (!response.ok) {
            throw new Error(`${path}: HTTP ${response.status}`);
        }

        return (await response.json()) as T;
    }

    async function selectRun(id: string) {
        selected = id;
        loading = true;

        try {
            run = await load<Run>(`runs/${id}.json`);
            failed = false;
        } catch {
            failed = true;
        } finally {
            loading = false;
        }
    }

    onMount(async () => {
        try {
            runs = (await load<{ runs: RunSummary[] }>("index.json")).runs;
        } catch {
            failed = true;
            loading = false;
            return;
        }

        if (runs.length > 0) {
            await selectRun(runs[0].id);
        } else {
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
                    <select
                        class="form-select"
                        value={selected}
                        onchange={(event) => selectRun(event.currentTarget.value)}
                    >
                        {#each runs as entry (entry.id)}
                            <option value={entry.id}>{entry.date}, {m.rendertest_build({ build: entry.build })}</option>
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
                    href="https://github.com/Vita3K/VitaAutotests/commit/{run.autotests}"
                    target="_blank"
                    rel="noopener">VitaAutotests {run.autotests.slice(0, 8)}</a
                >
                {#each run.backends as backend (backend)}
                    {@const counts = current?.summary[backend]}
                    · {BACKEND_NAMES[backend] ?? backend}: {counts?.matched}/{counts?.total}
                {/each}
            </p>

            {#each shownTests as test (test.name)}
                <div class="test">
                    <h2>
                        {test.name}
                        {#each run.backends as backend (backend)}
                            {@const status = test.status[backend]}
                            <span
                                class="badge {status?.status === 'PASS' ? 'text-bg-success' : 'text-bg-danger'}"
                                title={status?.reason}>{BACKEND_NAMES[backend] ?? backend}: {status?.status ?? "-"}</span
                            >
                        {/each}
                    </h2>
                    <div class="captures">
                        {#each test.captures as capture (capture.name)}
                            <div class="capture-name">{capture.name}</div>
                            <div class="row-images">
                                <figure>
                                    {#if capture.reference}
                                        <a href={imageUrl(capture.reference)} target="_blank" rel="noopener">
                                            <img src={imageUrl(capture.reference)} alt="Vita" loading="lazy" />
                                        </a>
                                    {/if}
                                    <figcaption>Vita</figcaption>
                                </figure>
                                {#each run.backends as backend (backend)}
                                    {@const result = capture.results[backend]}
                                    {@const hash = showDiff ? (result?.diff ?? result?.image) : result?.image}
                                    <figure class:differs={!result?.match}>
                                        {#if hash}
                                            <a href={imageUrl(hash)} target="_blank" rel="noopener">
                                                <img src={imageUrl(hash)} alt={backend} loading="lazy" />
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
