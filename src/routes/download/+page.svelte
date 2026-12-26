<script lang="ts">
    import { onMount } from "svelte";
    import { m } from "#lib/paraglide/messages.js";

    import BuildHistory from "#lib/components/BuildHistory.svelte";
    import DownloadBox from "#lib/components/DownloadBox.svelte";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";

    type Platform = "windows" | "macos" | "linux-appimage" | "linux" | "android";

    type System = {
        platform: Platform;
        name: () => string;
        icon: string;
        color: string;
        primaryText: () => string;
        link: string;
        secondaryText?: string;
        secondaryLink?: string;
    };

    const SYSTEMS: System[] = [
        {
            platform: "windows",
            name: () => m.download_nightlies({ platform: "Windows" }),
            icon: "fa-windows",
            color: "#1d9bf0",
            primaryText: () => "x64",
            link: "windows-latest.zip",
            secondaryText: "arm",
            secondaryLink: "windows-arm64-latest.zip",
        },
        {
            platform: "macos",
            name: () => m.download_nightlies({ platform: "macOS" }),
            icon: "fa-apple",
            color: "#8b93a5",
            primaryText: () => "x64",
            link: "macos-latest.dmg",
            secondaryText: "arm",
            secondaryLink: "macos-arm64-latest.dmg",
        },
        {
            platform: "linux-appimage",
            name: () => m.download_nightlies({ platform: "Linux AppImage" }),
            icon: "fa-linux",
            color: "#e9b10a",
            primaryText: () => "x64",
            link: "Vita3K-x86_64.AppImage",
            secondaryText: "arm",
            secondaryLink: "Vita3K-aarch64.AppImage",
        },
        {
            platform: "linux",
            name: () => m.download_nightlies({ platform: "Linux" }),
            icon: "fa-linux",
            color: "#e9b10a",
            primaryText: () => "x64",
            link: "ubuntu-latest.zip",
            secondaryText: "arm",
            secondaryLink: "ubuntu-aarch64-latest.zip",
        },
        {
            platform: "android",
            name: () => m.download_nightlies({ platform: "Android" }),
            icon: "fa-android",
            color: "#3f9a2f",
            primaryText: () => m.download_download(),
            link: "android-latest.apk",
        },
    ];

    // Most visitors have this one, so that the page rarely has to move once it is known.
    let detectedPlatform: Platform | null = $state("windows");
    let isKnown = $state(false);

    const ownSystem = $derived(SYSTEMS.find(({ platform }) => platform === detectedPlatform));
    const otherSystems = $derived(SYSTEMS.filter((system) => system !== ownSystem));

    /** A best guess only, so it only comes first and never hides the others. */
    function detectPlatform(): Platform | null {
        const agent = navigator.userAgent;

        if (/Android/i.test(agent)) {
            return "android";
        }

        if (/Windows/i.test(agent)) {
            return "windows";
        }

        if (/Macintosh|Mac OS X/i.test(agent) && !/iPhone|iPad/i.test(agent)) {
            return "macos";
        }

        if (/Linux|X11/i.test(agent)) {
            return "linux-appimage";
        }

        return null;
    }

    onMount(() => {
        detectedPlatform = detectPlatform();
        isKnown = true;
    });
</script>

<svelte:head>
    <title>Vita3K - {m.nav_download()}</title>
</svelte:head>

<CompositeMeta key="title" content="Vita3K - {m.nav_download()}" />
<CompositeMeta key="description" content={m.download_meta_description()} />

{#snippet box(system: System, recommended = false)}
    <DownloadBox
        name={system.name()}
        icon={system.icon}
        color={system.color}
        primaryText={system.primaryText()}
        link={system.link}
        secondaryText={system.secondaryText}
        secondaryLink={system.secondaryLink}
        {recommended}
    />
{/snippet}

<section class="page-route page download-page">
    <div class="site-wrap">
        <PageHeader title={m.download_pick_up_your_build()} />

        <div
            class="site-grid download-systems"
            class:download-systems--own={ownSystem}
            class:download-systems--known={isKnown}
        >
            {#if ownSystem}
                {@render box(ownSystem, true)}
            {/if}

            <ul class="download-list">
                {#each otherSystems as system (system.platform)}
                    <li>{@render box(system)}</li>
                {/each}
            </ul>
        </div>

        <BuildHistory />
    </div>
</section>
