<script lang="ts">
    import { onMount } from "svelte";
    import { resolve } from "$app/paths";
    import { m } from "#lib/paraglide/messages.js";

    /**
     * The way around the site as the home screen of a PS Vita: balls in staggered rows of
     * three, four and two, each opening one page. The console has glossy ones, these are matte.
     * All pictures on them are drawn for this site.
     *
     * x and y are the middle of a ball in hundredths of the width of the screen.
     */
    const APPS = [
        {
            href: resolve("/quickstart"),
            label: () => m.nav_quickstart(),
            color: "#38a5ff",
            glyph: "M17.5 13.2v21.6a1.8 1.8 0 0 0 2.8 1.5l16-10.8a1.8 1.8 0 0 0 0-3l-16-10.8a1.8 1.8 0 0 0-2.8 1.5z",
            place: "--x: 25; --y: 8; --size: 1.02",
        },
        {
            href: resolve("/download"),
            label: () => m.nav_download(),
            color: "#ff6a45",
            glyph: "M24 11v18M16 21.5l8 8 8-8M13 37h22",
            line: true,
            place: "--x: 50; --y: 7; --size: 1.06",
        },
        {
            href: resolve("/compatibility"),
            label: () => m.nav_compatibility(),
            color: "#4fc06a",
            glyph: "M16 14h16c8 0 12 8 12 15 0 8-7 9-11 4l-2-2.5H17L15 33c-4 5-11 4-11-4 0-7 4-15 12-15zM14 19v3h-3v3h3v3h3v-3h3v-3h-3v-3zM33 18.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM30 24a2 2 0 1 0 0 4 2 2 0 0 0 0-4z",
            place: "--x: 74.5; --y: 8.5; --size: 1",
        },
        {
            href: resolve("/blog"),
            label: () => m.nav_blog(),
            color: "#9a6bff",
            glyph: "M15 10.5h18a3.5 3.5 0 0 1 3.5 3.5v20a3.5 3.5 0 0 1-3.5 3.5H15a3.5 3.5 0 0 1-3.5-3.5V14a3.5 3.5 0 0 1 3.5-3.5zM18 18.5h12M18 24h12M18 29.5h6",
            line: true,
            place: "--x: 12.5; --y: 31.5; --size: 0.98",
        },
        {
            href: resolve("/faq"),
            label: () => m.nav_faqs(),
            color: "#ffc53d",
            glyph: "M17 18.5a7 7 0 1 1 10.7 6c-2.4 1.4-3.7 2.7-3.7 5.3M24 36.8v.1",
            line: true,
            place: "--x: 37.5; --y: 30.5; --size: 1.04",
        },
        {
            href: "https://discord.gg/6aGwQzh",
            label: () => "Discord",
            color: "#7b86ff",
            glyph: "M39.1 11.4A36 36 0 0 0 30.2 8.7l-1.1 2.2a33 33 0 0 0-10.1 0L17.8 8.7a36 36 0 0 0-8.9 2.7C3.3 19.8 1.8 28 2.5 36a36 36 0 0 0 10.9 5.5l2.3-3.8a23 23 0 0 1-3.7-1.8l.9-.7a26 26 0 0 0 22.2 0l.9.7a23 23 0 0 1-3.7 1.8l2.3 3.8A36 36 0 0 0 45.5 36c.9-9.3-1.5-17.4-6.4-24.6zM16.8 31.1c-2.1 0-3.9-2-3.9-4.4s1.7-4.4 3.9-4.4 3.9 2 3.9 4.4-1.7 4.4-3.9 4.4zm14.4 0c-2.1 0-3.9-2-3.9-4.4s1.7-4.4 3.9-4.4 3.9 2 3.9 4.4-1.7 4.4-3.9 4.4z",
            place: "--x: 62.5; --y: 32; --size: 0.98",
        },
        {
            href: "https://github.com/Vita3K",
            label: () => "GitHub",
            color: "#9aa3b5",
            glyph: "M24 4.5a20 20 0 0 0-6.3 39c1 .2 1.4-.4 1.4-1v-3.7c-5.6 1.2-6.8-2.4-6.8-2.4-.9-2.3-2.2-2.9-2.2-2.9-1.8-1.3.1-1.2.1-1.2 2 .1 3.1 2.1 3.1 2.1 1.8 3.1 4.7 2.2 5.8 1.7.2-1.3.7-2.2 1.3-2.7-4.4-.5-9.1-2.2-9.1-9.9 0-2.2.8-4 2.1-5.4-.2-.5-.9-2.5.2-5.3 0 0 1.7-.5 5.5 2.1a19 19 0 0 1 10 0c3.8-2.6 5.5-2.1 5.5-2.1 1.1 2.8.4 4.8.2 5.3a7.8 7.8 0 0 1 2.1 5.4c0 7.7-4.7 9.4-9.2 9.9.7.6 1.4 1.8 1.4 3.7v5.4c0 .6.4 1.2 1.4 1A20 20 0 0 0 24 4.5z",
            place: "--x: 87.5; --y: 31; --size: 1.02",
        },
        {
            href: "https://crowdin.vita3k.org",
            label: () => m.nav_translate(),
            color: "#35c7c0",
            glyph: "M24 10a14 14 0 1 0 0 28 14 14 0 0 0 0-28zM10.5 24h27M24 10c4 4 5.8 8.6 5.8 14S28 34 24 38c-4-4-5.8-8.6-5.8-14S20 14 24 10z",
            line: true,
            place: "--x: 25.5; --y: 54; --size: 1.03",
        },
        {
            href: "https://ko-fi.com/vita3k",
            label: () => m.nav_donate(),
            color: "#ff5d7d",
            glyph: "M24 41 8.3 25.3a9.9 9.9 0 0 1 0-14 9.9 9.9 0 0 1 14 0L24 13l1.7-1.7a9.9 9.9 0 0 1 14 0 9.9 9.9 0 0 1 0 14z",
            place: "--x: 74; --y: 53.5; --size: 1.06",
        },
    ];

    let root: HTMLUListElement | null = $state(null);

    /** One round of the sheet the balls lie on, in milliseconds, and the poses it is cut into. */
    const ROUND = 150_000;
    const POSES = 300;

    /**
     * How the sheet lies at a point of its round, from 0 to 1. It swings its right side to the
     * back and out again and nods a little. It turns about its middle, which always stays as far
     * from the reader. The round starts with the sheet flat, so the page that was drawn without
     * scripts goes over into it without a jump.
     */
    function getPose(round: number) {
        const turn = round * 2 * Math.PI;

        return {
            swing: 0.32 * Math.sin(3 * turn) + 0.06 * (1 - Math.cos(2 * turn)),
            nod: 0.13 * Math.sin(2 * turn) - 0.04 * Math.sin(5 * turn),
        };
    }

    /**
     * The way of one ball while the sheet moves. x and y are its place on the sheet, counted from
     * the middle in widths of the sheet. The balls face the reader all the time, so all it takes
     * is to move and scale them.
     */
    function getWay(x: number, y: number, width: number): Keyframe[] {
        // How far the eye is away, in widths of the sheet
        const eye = 1.15;

        return Array.from({ length: POSES + 1 }, (_, pose) => {
            const { swing, nod } = getPose(pose / POSES);
            const back = x * Math.sin(swing);
            const scale = eye / (eye + back * Math.cos(nod) + y * Math.sin(nod));
            const left = x * Math.cos(swing) * scale;
            const top = (y * Math.cos(nod) - back * Math.sin(nod)) * scale;

            return {
                transform: `translate(${((left - x) * width).toFixed(2)}px, ${((top - y) * width).toFixed(2)}px) scale(${scale.toFixed(4)})`,
            };
        });
    }

    // As on the console, all balls lie on one sheet, and it is the sheet that moves. On a phone they
    // stand still in a plain grid, see the styles.
    onMount(() => {
        if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
            return;
        }

        const phone = window.matchMedia(
            "(max-width: 44.99875em), (max-height: 31em) and (pointer: coarse)",
        );

        const sheet = root;
        let ways: Animation[] = [];

        const layOut = () => {
            const time = ways[0]?.currentTime ?? 0;
            const { clientWidth: width, clientHeight: height } = sheet;

            ways.forEach((way) => way.cancel());
            ways = [];

            if (phone.matches) {
                return;
            }

            ways = [...sheet.querySelectorAll<HTMLElement>("li")].map((item) => {
                // The place in the layout, without what is moving the ball right now. The styles
                // lift it by half its height.
                const x = item.offsetLeft + item.offsetWidth / 2 - width / 2;
                const y = item.offsetTop - height / 2;

                const way = item.querySelector("a")!.animate(getWay(x / width, y / width, width), {
                    duration: ROUND,
                    iterations: Infinity,
                });

                way.currentTime = time;

                return way;
            });
        };

        const resizing = new ResizeObserver(layOut);

        resizing.observe(sheet);

        return () => {
            resizing.disconnect();
            ways.forEach((way) => way.cancel());
        };
    });
</script>

<ul class="home-screen" bind:this={root}>
    {#each APPS as app, index (app.href)}
        <li style={`${app.place}; --turn: ${index}; --color: ${app.color}`}>
            <a
                href={app.href}
                target={app.href.startsWith("http") ? "_blank" : undefined}
                rel={app.href.startsWith("http") ? "noreferrer" : undefined}
            >
                <span class="ball glass-ball" aria-hidden="true">
                    <svg viewBox="0 0 48 48" fill-rule="evenodd" class:line={app.line}>
                        <path d={app.glyph} />
                    </svg>
                </span>
                <span class="label">{app.label()}</span>
            </a>
        </li>
    {/each}
</ul>

<style>
    .home-screen {
        position: relative;
        aspect-ratio: 100 / 67;
        margin: 0;
        padding: 0;
        container-type: inline-size;
        list-style: none;
    }

    li {
        --ball: calc(14.6cqw * var(--size));

        position: absolute;
        top: calc(var(--y) * 1cqw);
        left: calc(var(--x) * 1%);
        width: 27cqw;
        margin-left: -13.5cqw;
        translate: 0 calc(var(--ball) / -2);
        animation: app-arrive 0.9s cubic-bezier(0.22, 1, 0.36, 1) calc(0.35s + var(--turn) * 55ms)
            backwards;
    }

    a {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 8px;
        border-radius: 16px;
        color: #fff;
        text-decoration: none;
        outline: none;
        /* The middle of the ball is what lies on the sheet, the name hangs below it. */
        transform-origin: 50% calc(var(--ball) / 2);
    }

    /* The glass itself comes from _ball.scss. */
    .ball {
        width: var(--ball);
        height: var(--ball);
        box-shadow: 0 14px 34px -10px rgb(0 0 0 / 0.45);
        transition:
            scale 0.45s cubic-bezier(0.22, 1, 0.36, 1),
            box-shadow 0.25s;
    }

    svg {
        width: 58%;
        height: 58%;
        fill: #fff;
    }

    .line {
        width: 64%;
        height: 64%;
        fill: none;
        stroke: #fff;
        stroke-width: 3.4;
        stroke-linecap: round;
        stroke-linejoin: round;
    }

    .label {
        position: relative;
        z-index: 1;
        display: -webkit-box;
        overflow: hidden;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        font-size: clamp(0.8125rem, 2.15cqw, 1rem);
        font-weight: 600;
        line-height: 1.2;
        text-align: center;
        /* Not a text-shadow, which the limit to two lines cuts off at the edges */
        filter: drop-shadow(0 0 2px rgb(0 0 0 / 0.5)) drop-shadow(0 1px 6px rgb(0 0 0 / 0.65));
        text-wrap: balance;
    }

    a:hover .ball,
    a:focus-visible .ball {
        scale: 1.06;
        box-shadow:
            0 14px 34px -10px rgb(0 0 0 / 0.45),
            0 0 0 1.5px #c9f8ff,
            0 0 34px 2px rgb(80 220 245 / 0.55);
    }

    a:active .ball {
        scale: 0.97;
    }

    @keyframes app-arrive {
        from {
            opacity: 0;
            transform: scale(1.7);
        }
    }

    /* 720px, or a phone held sideways: three by three, all of one size and at rest */
    @media (max-width: 44.99875em), (max-height: 31em) and (pointer: coarse) {
        .home-screen {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 26px 8px;
            aspect-ratio: auto;
        }

        li {
            --ball: min(22cqw, 120px);

            position: static;
            width: auto;
            margin: 0;
            translate: none;
            animation: none;
        }

        .label {
            -webkit-line-clamp: 3;
            line-clamp: 3;
        }
    }

    @media (prefers-reduced-motion: reduce) {
        li {
            animation: none;
        }

        .ball {
            transition: none;
        }
    }
</style>
