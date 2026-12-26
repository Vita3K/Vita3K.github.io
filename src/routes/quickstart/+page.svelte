<script lang="ts">
    import { onMount, tick } from "svelte";
    import { afterNavigate } from "$app/navigation";
    import { asset, resolve } from "$app/paths";
    import type { AssetPath } from "$app/types";
    import { reveal } from "#lib/actions/reveal.js";
    import { m } from "#lib/paraglide/messages.js";
    import AccordionItem from "#lib/components/AccordionItem.svelte";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";
    import TranslatedHtml from "#lib/components/TranslatedHtml.svelte";

    // The tools the dumping guide links to. They are passed into the messages rather than
    // written inside them so that a translator can move the link through the sentence
    // without being able to change where it points.
    const GC_TOOL_KIT = "https://github.com/oestriot/GcToolKit";
    const VITASHELL = "https://github.com/TheOfficialFloW/VitaShell/releases";
    const FAGDEC =
        "https://github.com/CelesteBlue-dev/PSVita-RE-tools/tree/master/FAGDec/build";
    const VITA_ORGANIZER =
        "https://github.com/vitaorganizer/vitaorganizer/releases";
    const NONPDRM = "https://github.com/TheOfficialFloW/NoNpDrm/releases";

    const VC_REDIST = "https://aka.ms/vs/17/release/vc_redist.x64.exe";
    const DISCORD = "https://discord.gg/6aGwQzh";
    const COMPAT_REPO = "https://github.com/Vita3K/compatibility/issues";

    /**
     * The drawings beside the rows, on the grid of Icon.svelte. `moving` is the part that
     * comes into place when the row appears, and again when it is pointed at.
     */
    const GLYPHS = {
        package: {
            still: "M4 11v7.500A2.500 2.500 0 0 0 6.500 21h11a2.500 2.500 0 0 0 2.500-2.500V11M4 11l2-4M20 11l-2-4",
            moving: "M12 2.500V15M8 11l4 4 4-4",
        },
        archive: {
            still: "M5 9.500H3V21h18V9.500h-2",
            moving: "M8 3h5l3 3v10H8zM13 3v3h3",
        },
        folder: {
            still: "M3 18.500v-12A1.500 1.500 0 0 1 4.500 5h4.300l2.400 2.700h8.300A1.500 1.500 0 0 1 21 9.200v9.300a1.500 1.500 0 0 1-1.500 1.500h-15A1.500 1.500 0 0 1 3 18.500z",
            moving: "M12 10.500v6M9.500 14l2.500 2.500 2.500-2.500",
        },
        screen: {
            still: "M3 4h18v12.500H3zM8 20.500h8M12 16.500v4",
            moving: "m12 7 3.300 5.700H8.700z",
        },
        modules: {
            still: "M3.500 3.500h7v7h-7zM3.500 13.500h7v7h-7zM13.500 13.500h7v7h-7z",
            moving: "M13.500 3.500h7v7h-7z",
        },
        controls: {
            still: "M7 6.500h10a5.300 5.300 0 0 1 5.200 5.300c0 3.200-1 5.700-3.200 5.700-1.900 0-2.400-2.500-4-2.500H9c-1.600 0-2.100 2.500-4 2.500-2.200 0-3.200-2.500-3.200-5.700A5.300 5.300 0 0 1 7 6.500z",
            moving: "M7.700 9.200v3.200M6.100 10.800h3.200M16.300 10.800h.01",
        },
        list: {
            still: "M11 6h10M11 12h10M11 18h10",
            moving: "m3 6 1.500 1.500L7.500 4.500M3 12l1.500 1.500 3-3M3 18l1.500 1.500 3-3",
        },
        question: {
            still: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
            moving: "M9.500 9.500a2.500 2.500 0 1 1 3.700 2.200c-.8.4-1.200.9-1.200 1.800M12 16.700h.01",
        },
    };

    type GlyphName = keyof typeof GLYPHS;

    const STEPS = [
        {
            href: "#requirements",
            title: () => m.quickstart_step_requirements(),
            desc: () => m.quickstart_step_requirements_desc(),
        },
        {
            href: "#download",
            title: () => m.quickstart_step_download(),
            desc: () => m.quickstart_step_download_desc(),
        },
        {
            href: "#firmware",
            title: () => m.quickstart_step_firmware(),
            desc: () => m.quickstart_step_firmware_desc(),
        },
        {
            href: "#dumping",
            title: () => m.quickstart_step_dump(),
            desc: () => m.quickstart_step_dump_desc(),
        },
        {
            href: "#installing",
            title: () => m.quickstart_step_play(),
            desc: () => m.quickstart_step_play_desc(),
        },
    ];

    type Spec = { icon: AssetPath; text: () => string };

    const HARDWARE: Record<"minimum" | "recommended", Spec[]> = {
        minimum: [
            {
                icon: "img/icons/opengl.svg",
                text: () =>
                    m.quickstart_gpu_that_supports_opengl_version({
                        version: "4.4",
                    }),
            },
            {
                icon: "img/icons/cpu.svg",
                text: () => m.quickstart_any_x86_64_cpu(),
            },
            {
                icon: "img/icons/ram.svg",
                text: () => m.quickstart_minimum_of_Xgb_of_ram({ amount: "4" }),
            },
        ],
        recommended: [
            {
                icon: "img/icons/vulkan.svg",
                text: () => m.quickstart_gpu_that_supports_vulkan(),
            },
            {
                icon: "img/icons/gpu.svg",
                text: () => m.quickstart_gpu_that_supports_shader_interlock(),
            },
            {
                icon: "img/icons/cpu.svg",
                text: () => m.quickstart_x86_64_cpu_with_avx(),
            },
            {
                icon: "img/icons/ram.svg",
                text: () =>
                    m.quickstart_recommended_Xgb_of_ram({ amount: "8" }),
            },
        ],
    };

    type Row = { glyph: GlyphName; title: () => string; desc: () => string };

    const INSTALL_METHODS: Row[] = [
        {
            glyph: "package",
            title: () => m.quickstart_install_pkg_title(),
            desc: () => m.quickstart_install_pkg_desc(),
        },
        {
            glyph: "archive",
            title: () => m.quickstart_install_archive_title(),
            desc: () => m.quickstart_install_archive_desc(),
        },
        {
            glyph: "folder",
            title: () => m.quickstart_install_manual_title(),
            desc: () => m.quickstart_install_manual_desc(),
        },
    ];

    const TIPS: Row[] = [
        {
            glyph: "screen",
            title: () => m.quickstart_tip_backend_title(),
            desc: () => m.quickstart_tip_backend_desc(),
        },
        {
            glyph: "modules",
            title: () => m.quickstart_tip_modules_title(),
            desc: () => m.quickstart_tip_modules_desc(),
        },
        {
            glyph: "controls",
            title: () => m.quickstart_tip_controls_title(),
            desc: () => m.quickstart_tip_controls_desc(),
        },
        {
            glyph: "list",
            title: () => m.quickstart_tip_compat_title(),
            desc: () =>
                m.quickstart_tip_compat_desc({
                    link: resolve("/compatibility"),
                }),
        },
    ];

    const TROUBLES = [
        {
            title: () => m.quickstart_trouble_dll_title(),
            desc: () => m.quickstart_trouble_dll_desc({ link: VC_REDIST }),
        },
        {
            title: () => m.quickstart_trouble_boot_title(),
            desc: () => m.quickstart_trouble_boot_desc(),
        },
        {
            title: () => m.quickstart_trouble_text_title(),
            desc: () => m.quickstart_trouble_text_desc(),
        },
        {
            title: () => m.quickstart_trouble_report_title(),
            desc: () =>
                m.quickstart_trouble_report_desc({
                    faq: resolve("/faq"),
                    compat: COMPAT_REPO,
                }),
        },
    ];

    type NextLink = {
        href: string;
        title: () => string;
        desc: () => string;
        glyph?: GlyphName;
        external?: boolean;
    };

    const NEXT: NextLink[] = [
        {
            href: resolve("/faq"),
            glyph: "question",
            title: () => m.nav_faqs(),
            desc: () => m.quickstart_next_faq_desc(),
        },
        {
            href: resolve("/compatibility"),
            glyph: "list",
            title: () => m.nav_compatibility(),
            desc: () => m.quickstart_next_compat_desc(),
        },
        {
            href: DISCORD,
            title: () => "Discord",
            desc: () => m.quickstart_next_discord_desc(),
            external: true,
        },
    ];

    // Initial value is just a placeholder just in case the request fails, it will be updated on the onMount function
    let urlObtained = $state(false);

    let sysdataURL = $state("");

    let stepList: HTMLElement | null = $state(null);
    const stepNodes: HTMLElement[] = $state([]);

    /**
     * How far down the path the reader is: 2.4 is a little less than half way through the
     * third step. Stays below zero, with no step lit, for readers without scripts.
     */
    let progress = $state(-1);

    /** Set once the list has left the window, where a small bar takes over for it. */
    let listPassed = $state(false);

    const currentStep = $derived(Math.min(Math.floor(progress), STEPS.length - 1));

    /** How much of one step has been read, from 0 to 1. */
    function getRead(index: number) {
        return Math.min(Math.max(progress - index, 0), 1);
    }

    function updateProgress() {
        // Where the eyes are, rather than the top edge of the window. High enough for the short
        // second step to be the current one after a jump to it.
        const readingLine = Math.min(window.innerHeight * 0.42, 320);
        const tops = stepNodes.map((node) => node.getBoundingClientRect().top);
        const end = stepNodes[stepNodes.length - 1].getBoundingClientRect().bottom;
        const index = Math.max(tops.findLastIndex((top) => top <= readingLine), 0);
        const length = (tops[index + 1] ?? end) - tops[index];

        progress = index + Math.min(Math.max((readingLine - tops[index]) / length, 0), 1);
        listPassed = (stepList?.getBoundingClientRect().bottom ?? 0) < 64;
    }

    onMount(() => {
        let frame = 0;

        const schedule = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(updateProgress);
        };

        updateProgress();

        // An opened guide moves everything below it.
        const observer = new ResizeObserver(schedule);
        stepNodes.forEach((node) => observer.observe(node));
        window.addEventListener("scroll", schedule, { passive: true });
        window.addEventListener("resize", schedule);

        return () => {
            cancelAnimationFrame(frame);
            observer.disconnect();
            window.removeEventListener("scroll", schedule);
            window.removeEventListener("resize", schedule);
        };
    });

    /** Goes to what the address points at, and opens it if it is one of the guides. */
    async function showLinked() {
        await tick();

        const target = document.getElementById(window.location.hash.slice(1));

        if (target instanceof HTMLDetailsElement) {
            target.classList.add("accordion-item--linked");
            target.open = true;
        }

        target?.scrollIntoView({ behavior: "instant" });
        target?.classList.remove("accordion-item--linked");
    }

    afterNavigate(({ type }) => {
        if (type !== "popstate") {
            showLinked();
        }
    });

    /** The browser goes to a step by itself. Only a closed guide has to be opened first. */
    function handleHashChange() {
        const target = document.getElementById(window.location.hash.slice(1));

        if (target instanceof HTMLDetailsElement && !target.open) {
            showLinked();
        }
    }

    onMount(async () => {
        const request = await fetch("https://api.vita3k.org/firmware");

        if (!request.ok) {
            console.error("Failed to fetch the system data URL");
            return;
        }

        const contentType = request.headers.get("content-type");
        if (!contentType) {
            console.warn("firmware list has no content type");
            return;
        }

        if (contentType.startsWith("application/json")) {
            // Error can be ignored in this case
            const contents = await request.json();
            console.warn(contents);
        } else if (contentType.startsWith("application/xml")) {
            const response = await request.text();

            let parser = new DOMParser();

            const xmldoc = parser.parseFromString(response, "text/xml");

            sysdataURL =
                xmldoc.getElementsByTagName("recovery")[0].childNodes[1]
                    .childNodes[0].nodeValue ?? "";
        } else {
            console.warn(`Unknown content-type: ${contentType}`);
        }

        const target = document.getElementById(window.location.hash.slice(1));
        const before = target?.getBoundingClientRect().top ?? 0;

        urlObtained = sysdataURL !== ""; // If the URL is not empty, then we obtained it successfully
        await tick();

        // The sentence that says so is shorter. What a link led to would move up with it.
        if (target && window.scrollY > 0) {
            window.scrollBy({
                top: target.getBoundingClientRect().top - before,
                behavior: "instant",
            });
        }
    });
</script>

<svelte:window onhashchange={handleHashChange} />

<svelte:head>
    <title>Vita3K - {m.nav_quickstart()}</title>
</svelte:head>

<CompositeMeta key="title" content="Vita3K - {m.nav_quickstart()}" />
<CompositeMeta
    key="description"
    content={m.quickstart_meta_description()}
/>

{#snippet glyph(name: GlyphName)}
    <svg class={`qs-glyph qs-glyph--${name}`} viewBox="0 0 24 24" aria-hidden="true">
        <path d={GLYPHS[name].still} />
        <path class="qs-glyph__moving" d={GLYPHS[name].moving} />
    </svg>
{/snippet}

{#snippet stepHeading(index: number, title: string)}
    <h2 class="qs-heading qs-step__heading" class:is-reached={progress >= index}>
        <span class="qs-number" aria-hidden="true">{index + 1}</span>
        {title}
    </h2>
{/snippet}

{#snippet specs(title: string, list: Spec[], recommended = false)}
    <div class="qs-specs__list" class:qs-specs__list--recommended={recommended}>
        <h3>{title}</h3>
        <ul>
            {#each list as spec, index (spec.icon)}
                <li use:reveal={index * 90 + (recommended ? 120 : 0)}>
                    <img src={asset(spec.icon)} alt="" />
                    {spec.text()}
                </li>
            {/each}
        </ul>
    </div>
{/snippet}

{#snippet rows(list: Row[], heading: "h3" | "h4")}
    <ul class="qs-rows">
        {#each list as row, index (index)}
            <li use:reveal={index * 80}>
                {@render glyph(row.glyph)}
                <svelte:element this={heading} class="qs-rows__title">{row.title()}</svelte:element>
                <p><TranslatedHtml html={row.desc()} /></p>
            </li>
        {/each}
    </ul>
{/snippet}

<section class="page-route page qs-page">
    <div class="site-wrap">
        <PageHeader
            title={m.quickstart_quickstart()}
            description={m.quickstart_get_started()}
        />

        <div class="site-grid qs-path">
            <nav class="qs-steps" aria-labelledby="qs-steps-title" bind:this={stepList}>
                <h2 class="qs-heading" id="qs-steps-title">
                    {m.quickstart_steps_title()}
                </h2>
                <ol class="qs-steps__list">
                    {#each STEPS as step, index (step.href)}
                        <li
                            class="qs-steps__item"
                            class:is-current={index === currentStep}
                            class:is-reached={progress >= index}
                            style:--read={getRead(index)}
                        >
                            <a
                                href={step.href}
                                aria-current={index === currentStep ? "step" : undefined}
                            >
                                <span class="qs-number">{index + 1}</span>
                                <strong>{step.title()}</strong>
                                <span class="qs-steps__desc">{step.desc()}</span>
                            </a>
                        </li>
                    {/each}
                </ol>
            </nav>

            <!-- Where the list does not fit beside the text, this follows the reader instead -->
            <div class="qs-bar" class:is-shown={listPassed} aria-hidden="true">
                <div class="qs-bar__inner">
                    {#if currentStep >= 0}
                        <p>
                            <span class="qs-number">{currentStep + 1}</span>
                            {STEPS[currentStep].title()}
                        </p>
                    {/if}
                    <div class="qs-bar__track">
                        {#each STEPS as step, index (step.href)}
                            <span style:--read={getRead(index)}></span>
                        {/each}
                    </div>
                </div>
            </div>

            <div class="qs-body">
                <section class="qs-step" id="requirements" bind:this={stepNodes[0]}>
                    {@render stepHeading(0, m.quickstart_hardware_requirements())}
                    <p class="qs-lead">{m.quickstart_hardware_requirements_desc()}</p>

                    <div class="qs-specs">
                        {@render specs(m.quickstart_minimum_requirements(), HARDWARE.minimum)}
                        {@render specs(
                            m.quickstart_recommended_requirements(),
                            HARDWARE.recommended,
                            true,
                        )}
                    </div>

                    <h3 class="qs-subheading">{m.quickstart_software_requirements()}</h3>
                    <ul class="qs-rows">
                        <li use:reveal>
                            <i class="fab fa-windows" aria-hidden="true"></i>
                            <h4 class="qs-rows__title">{m.quickstart_microsoft_redistributable()}</h4>
                            <p>
                                <TranslatedHtml html={m.quickstart_microsoft_redistributable_desc({
                                    link: VC_REDIST,
                                })} />
                            </p>
                        </li>
                        <li use:reveal={80}>
                            {@render glyph("screen")}
                            <h4 class="qs-rows__title">{m.quickstart_operating_system()}</h4>
                            <p>{m.quickstart_operating_system_desc()}</p>
                        </li>
                    </ul>
                </section>

                <section class="qs-step" id="download" bind:this={stepNodes[1]}>
                    {@render stepHeading(1, m.quickstart_step_download())}
                    <p class="qs-lead">{m.quickstart_step_download_desc()}</p>
                    <div class="qs-download" use:reveal>
                        <a class="btn btn-primary btn-xl" href={resolve("/download")}>
                            <Icon name="download" />
                            {m.nav_download()}
                        </a>
                        <span class="qs-download__systems" aria-hidden="true">
                            <i class="fab fa-windows"></i>
                            <i class="fab fa-apple"></i>
                            <i class="fab fa-linux"></i>
                            <i class="fab fa-android"></i>
                        </span>
                    </div>
                </section>

                <section class="qs-step" id="firmware" bind:this={stepNodes[2]}>
                    {@render stepHeading(2, m.quickstart_installing_the_firmware())}
                    <p class="qs-lead">{m.quickstart_firmware_desc()}</p>

                    <ol class="qs-tasks">
                        <li use:reveal>
                            <p>
                                <TranslatedHtml html={m.quickstart_firmware_download({
                                    link: "https://www.playstation.com/en-us/support/hardware/psvita/system-software/",
                                })} />
                            </p>
                        </li>
                        <li use:reveal={80}>
                            <p>
                                {m.quickstart_font_firmware_desc()}
                                {#if urlObtained}
                                    <TranslatedHtml html={m.quickstart_you_can_download_it_here({
                                        link: sysdataURL,
                                    })} />
                                {:else}
                                    <TranslatedHtml html={m.quickstart_could_not_get_url()} />
                                {/if}
                            </p>
                        </li>
                        <li use:reveal={160}>
                            <p>
                                <TranslatedHtml html={m.quickstart_install_both_firmware_packages()} />
                            </p>
                        </li>
                    </ol>

                    <div class="qs-note" use:reveal>
                        {@render glyph("modules")}
                        <div>
                            <h3>{m.quickstart_managing_modules()}</h3>
                            <p><TranslatedHtml html={m.quickstart_managing_modules_desc()} /></p>
                        </div>
                    </div>
                </section>

                <section class="qs-step" id="dumping" bind:this={stepNodes[3]}>
                    {@render stepHeading(3, m.quickstart_dumping_games())}
                    <div class="qs-prose">
                        <p>
                            <TranslatedHtml html={m.quickstart_dumping_no_piracy()} />
                        </p>
                        <p>
                            <TranslatedHtml html={m.quickstart_dumping_supported_formats()} />
                        </p>
                        <p>
                            <TranslatedHtml html={m.quickstart_dumping_vita_fs_defaults()} />
                        </p>
                        <ul class="qs-paths">
                            <li><TranslatedHtml html={m.quickstart_dumping_vita_fs_windows()} /></li>
                            <li><TranslatedHtml html={m.quickstart_dumping_vita_fs_linux()} /></li>
                            <li><TranslatedHtml html={m.quickstart_dumping_vita_fs_macos()} /></li>
                        </ul>
                    </div>

                    <h3 class="qs-subheading">{m.quickstart_dumping_how_to()}</h3>
                    <p class="qs-lead">{m.quickstart_dumping_how_to_desc()}</p>

                    <div class="qs-guides">
                        <AccordionItem
                            id="vci"
                            title={m.quickstart_vci_title()}
                            initiallyOpen={false}
                        >
                            <div class="answer">
                                <h4>
                                    <TranslatedHtml html={m.quickstart_vci_using({ link: GC_TOOL_KIT })} />
                                </h4>
                                <p>
                                    <TranslatedHtml html={m.quickstart_vci_desc()} />
                                </p>
                                <ol>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vci_step_install({
                                            link: GC_TOOL_KIT,
                                        })} />
                                    </li>
                                    <li>{m.quickstart_vci_step_insert()}</li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vci_step_backup()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vci_step_wait()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vci_step_transfer()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vci_step_archive()} />
                                    </li>
                                </ol>
                            </div>
                        </AccordionItem>

                        <AccordionItem
                            id="fagdec"
                            title={m.quickstart_fagdec_title()}
                            initiallyOpen={false}
                        >
                            <div class="answer">
                                <h4>
                                    <TranslatedHtml html={m.quickstart_fagdec_using({
                                        vitashell: VITASHELL,
                                        fagdec: FAGDEC,
                                    })} />
                                </h4>

                                <ol>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_download({
                                            vitashell: VITASHELL,
                                            fagdec: FAGDEC,
                                        })} />
                                    </li>
                                    <li>
                                        <ol type="A">
                                            <li>
                                                {m.quickstart_fagdec_step_cartridge()}
                                                <p>
                                                    <TranslatedHtml html={m.quickstart_fagdec_step_cartridge_desc()} />
                                                </p>
                                            </li>
                                            <li>
                                                {m.quickstart_fagdec_step_digital()}
                                                <p>
                                                    <TranslatedHtml html={m.quickstart_fagdec_step_digital_desc()} />
                                                </p>
                                            </li>
                                        </ol>
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_open_decrypted()} />
                                    </li>
                                    <li>
                                        {m.quickstart_fagdec_step_copy()}
                                        <p>{m.quickstart_fagdec_note_selfs()}</p>
                                    </li>
                                    <li>{m.quickstart_fagdec_step_launch()}</li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_decrypt_all()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_start()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_start_decrypt()} />
                                    </li>
                                    <li>{m.quickstart_fagdec_step_wait()}</li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_fagdec_step_output()} />
                                        <p>{m.quickstart_fagdec_note_merge()}</p>
                                        <p>
                                            <TranslatedHtml html={m.quickstart_fagdec_note_title_id()} />
                                        </p>
                                    </li>
                                </ol>
                            </div>

                            <div class="answer">
                                <h4>{m.quickstart_vpk_title()}</h4>
                                <p>
                                    {m.quickstart_vpk_desc()}
                                </p>
                                <ol>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vpk_step_download({
                                            link: VITA_ORGANIZER,
                                        })} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vpk_step_create()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_vpk_step_select()} />
                                        <p>{m.quickstart_vpk_note_progress()}</p>
                                    </li>
                                </ol>
                            </div>
                        </AccordionItem>

                        <AccordionItem
                            id="nonprdm"
                            title={m.quickstart_nonpdrm_title()}
                            initiallyOpen={false}
                        >
                            <div class="answer">
                                <h4>
                                    <TranslatedHtml html={m.quickstart_nonpdrm_using({
                                        vitashell: VITASHELL,
                                        nonpdrm: NONPDRM,
                                    })} />
                                </h4>
                                <ol>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_download({
                                            link: VITASHELL,
                                        })} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_plugin({
                                            link: NONPDRM,
                                        })} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_license()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_transfer()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_zip()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_step_install()} />
                                    </li>
                                </ol>
                                <p class="answer__more">{m.quickstart_nonpdrm_dlc()}</p>
                                <ol start="7">
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_dlc_step_copy()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_dlc_step_zip()} />
                                    </li>
                                    <li>
                                        <TranslatedHtml html={m.quickstart_nonpdrm_dlc_step_install()} />
                                    </li>
                                </ol>
                            </div>
                        </AccordionItem>
                    </div>
                </section>

                <section class="qs-step" id="installing" bind:this={stepNodes[4]}>
                    {@render stepHeading(4, m.quickstart_installing_games())}
                    <p class="qs-lead">{m.quickstart_installing_games_desc()}</p>
                    {@render rows(INSTALL_METHODS, "h3")}

                    <div class="qs-first" id="first-steps">
                        <h3 class="qs-subheading">{m.quickstart_first_steps()}</h3>
                        <p class="qs-lead">{m.quickstart_first_steps_desc()}</p>
                        {@render rows(TIPS, "h4")}
                    </div>
                </section>
            </div>
        </div>

        <section class="site-grid qs-after" id="troubleshooting">
            <h2 class="qs-heading">{m.quickstart_troubleshooting()}</h2>

            <div class="qs-body">
                {#each TROUBLES as trouble, index (index)}
                    <details class="accordion-item accordion-item--small" use:reveal={index * 60}>
                        <summary class="accordion-link">
                            <span>{trouble.title()}</span>
                            <span class="accordion-chevron" aria-hidden="true"></span>
                        </summary>
                        <div class="accordion-body">
                            <p><TranslatedHtml html={trouble.desc()} /></p>
                        </div>
                    </details>
                {/each}
            </div>
        </section>

        <section class="site-grid qs-after">
            <h2 class="qs-heading">{m.quickstart_next_title()}</h2>

            <ul class="qs-body qs-next">
                {#each NEXT as link, index (link.href)}
                    <li use:reveal={index * 80}>
                        <a
                            href={link.href}
                            target={link.external ? "_blank" : undefined}
                            rel={link.external ? "noreferrer" : undefined}
                        >
                            {#if link.glyph}
                                {@render glyph(link.glyph)}
                            {:else}
                                <i class="fab fa-discord" aria-hidden="true"></i>
                            {/if}
                            <h3>{link.title()}</h3>
                            <p>{link.desc()}</p>
                            <Icon name={link.external ? "external" : "arrow-right"} />
                        </a>
                    </li>
                {/each}
            </ul>
        </section>
    </div>
</section>
