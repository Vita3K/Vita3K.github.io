<script lang="ts">
    import { onMount } from "svelte";
    import Icon from "#lib/components/Icon.svelte";
    import { m } from "#lib/paraglide/messages.js";
    import { getLocale } from "#lib/paraglide/runtime.js";
    import {
        BUILDS_PER_PAGE,
        BUILD_RELEASES_URL,
        fetchBuilds,
        type Build,
        type PlatformId,
    } from "#lib/builds.js";

    type PlatformOption = { platform: PlatformId; label: string };
    type PlatformGroup = { name: string; icon: string; options: PlatformOption[] };
    type BuildDownload = PlatformOption & { url: string };

    /** The same platform families the nightlies above offer, in the same order. */
    const PLATFORM_GROUPS: PlatformGroup[] = [
        {
            name: "Windows",
            icon: "fa-windows",
            options: [
                { platform: "windows-x64", label: "x64" },
                { platform: "windows-arm", label: "arm" },
            ],
        },
        {
            name: "macOS",
            icon: "fa-apple",
            options: [
                { platform: "macos-x64", label: "x64" },
                { platform: "macos-arm", label: "arm" },
            ],
        },
        {
            name: "AppImage",
            icon: "fa-linux",
            options: [
                { platform: "appimage-x64", label: "x64" },
                { platform: "appimage-arm", label: "arm" },
            ],
        },
        {
            name: "Linux",
            icon: "fa-linux",
            options: [
                { platform: "linux-x64", label: "x64" },
                { platform: "linux-arm", label: "arm" },
            ],
        },
        {
            name: "Android",
            icon: "fa-android",
            options: [{ platform: "android", label: "apk" }],
        },
    ];

    let builds: Build[] = $state([]);
    let loadedPages = $state(0);
    let hasMore = $state(false);
    let isLoading = $state(true);
    let isLoadingMore = $state(false);
    let loadError = $state("");
    let searchQuery = $state("");

    const query = $derived(searchQuery.trim().toLowerCase());
    const visibleBuilds = $derived(
        query === "" ? builds : builds.filter((build) => build.searchText.includes(query)),
    );

    /** Only the platforms a build actually shipped, so a row never offers a dead link. */
    function getDownloads(build: Build) {
        return PLATFORM_GROUPS.map((group) => ({
            ...group,
            options: group.options
                .map((option) => ({ ...option, url: build.downloads[option.platform] }))
                .filter((option): option is BuildDownload => option.url !== undefined),
        })).filter((group) => group.options.length > 0);
    }

    function formatDate(date: Date) {
        return date.toLocaleDateString(getLocale(), {
            year: "numeric",
            month: "short",
            day: "numeric",
        });
    }

    async function loadNextPage() {
        const page = loadedPages + 1;

        isLoading = page === 1;
        isLoadingMore = page > 1;
        loadError = "";

        try {
            const { builds: nextBuilds, hasMore: moreToCome } = await fetchBuilds(page);

            builds = [...builds, ...nextBuilds];
            hasMore = moreToCome;
            loadedPages = page;
        } catch (error) {
            console.error("Failed to fetch the build list", error);
            loadError = m.download_builds_failed();
        } finally {
            isLoading = false;
            isLoadingMore = false;
        }
    }

    onMount(loadNextPage);
</script>

<section class="site-grid builds" id="builds" aria-labelledby="builds-title">
    <div class="builds__side">
        <h2 id="builds-title">{m.download_older_versions()}</h2>
        <p>{m.download_older_versions_desc()}</p>

        {#if isLoading || builds.length > 0}
            <label class="builds__search">
                <span class="visually-hidden">{m.download_search_builds()}</span>
                <Icon name="search" />
                <input
                    id="build-search"
                    type="search"
                    placeholder={m.download_search_builds()}
                    disabled={isLoading}
                    bind:value={searchQuery}
                />
            </label>
        {/if}
    </div>

    <div class="builds__main" aria-busy={isLoading || isLoadingMore}>
        {#if isLoading}
            <p class="builds__message" role="status">{m.download_builds_loading()}</p>
            <div class="builds__waiting" aria-hidden="true">
                {#each { length: 5 }, index (index)}
                    <span style:--row={index}></span>
                {/each}
            </div>
        {:else if loadError && builds.length === 0}
            <div class="builds__message builds__message--error" role="alert">
                <span>{loadError}</span>
                <button type="button" class="builds__button" onclick={loadNextPage}>
                    {m.download_try_again()}
                </button>
            </div>
        {:else if visibleBuilds.length === 0}
            <p class="builds__message" role="status">
                {m.download_builds_no_results()}
                {#if hasMore}
                    {m.download_builds_search_more()}
                {/if}
            </p>
        {:else}
            <ol class="builds__list">
                {#each visibleBuilds as build, index (build.version)}
                    <li class="build" style:--row={index % BUILDS_PER_PAGE}>
                        <div class="build__when">
                            <a
                                class="build__version"
                                href={build.releaseUrl}
                                target="_blank"
                                rel="noreferrer"
                            >
                                #{build.version}
                            </a>
                            <time datetime={build.publishedAt.toISOString()}>
                                {formatDate(build.publishedAt)}
                            </time>
                        </div>

                        <div class="build__what">
                            <h3 lang="en">{build.title}</h3>
                            {#if build.author || build.revision}
                                <p>
                                    {#if build.author}
                                        <span>{build.author}</span>
                                    {/if}
                                    {#if build.revision}
                                        <a
                                            class="build__revision"
                                            href={build.commitUrl || build.releaseUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                        >
                                            {build.revision}
                                        </a>
                                    {/if}
                                </p>
                            {/if}
                        </div>

                        <ul class="build__downloads">
                            {#each getDownloads(build) as group (group.name)}
                                <li>
                                    <span class="build__platform">
                                        <i class={`fab ${group.icon}`} aria-hidden="true"></i>
                                        {group.name}
                                    </span>

                                    {#each group.options as option (option.platform)}
                                        <a
                                            download
                                            href={option.url}
                                            aria-label={`${m.download_build()} ${build.version} — ${group.name} ${option.label}`}
                                        >
                                            {option.label}
                                        </a>
                                    {/each}
                                </li>
                            {/each}
                        </ul>
                    </li>
                {/each}
            </ol>
        {/if}

        {#if loadError && builds.length > 0}
            <p class="builds__message builds__message--error" role="alert">{loadError}</p>
        {/if}

        <div class="builds__foot">
            {#if hasMore}
                <button
                    type="button"
                    class="btn btn-ghost btn-xl"
                    onclick={loadNextPage}
                    disabled={isLoadingMore}
                >
                    {isLoadingMore ? m.download_builds_loading() : m.download_load_more()}
                    <Icon name="arrow-down" />
                </button>
            {/if}

            <a href={BUILD_RELEASES_URL} target="_blank" rel="noreferrer">
                {m.download_all_builds()}
                <Icon name="external" />
            </a>
        </div>
    </div>
</section>
