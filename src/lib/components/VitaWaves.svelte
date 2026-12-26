<script lang="ts">
    /**
     * The bands of light that drift across the wallpaper of a PS Vita, in the colours of the site.
     * Every one is a finished picture, two periods long, that is only ever moved sideways.
     */
    const LIGHTS = [
        {
            name: "far",
            path: "M0 190C240 90 430 60 720 130S1200 270 1440 190S1870 60 2160 130S2640 270 2880 190",
        },
        {
            name: "near",
            path: "M0 110C260 190 470 250 720 190S1190 40 1440 110S1910 250 2160 190S2630 40 2880 110",
        },
    ];

    // Two of these can be on one page, for a moment, while one page replaces another.
    const id = $props.id();
</script>

<div class="lights" aria-hidden="true">
    {#each LIGHTS as light (light.name)}
        <svg class={`wave wave--${light.name}`} viewBox="0 0 2880 480" preserveAspectRatio="none">
            <clipPath id={`${id}-below-${light.name}`}><path d={`${light.path}V480H0z`} /></clipPath>
            <filter id={`${id}-soft-${light.name}`} filterUnits="userSpaceOnUse" x="0" y="-160" width="2880" height="800">
                <feGaussianBlur stdDeviation="0 26" />
            </filter>
            <g clip-path={`url(#${id}-below-${light.name})`}>
                <path class="glow" d={light.path} filter={`url(#${id}-soft-${light.name})`} />
                <path class="shine" d={light.path} filter={`url(#${id}-soft-${light.name})`} />
            </g>
            <path class="crest" d={light.path} />
        </svg>
    {/each}
</div>

<style>
    .lights {
        position: absolute;
        inset: 0;
        z-index: -1;
        overflow: hidden;
        /* Dimmer on the side of the text. */
        mask-image: linear-gradient(90deg, rgb(0 0 0 / 0.42) 12%, #000 62%);
        pointer-events: none;
    }

    .wave {
        position: absolute;
        left: 0;
        width: 200%;
        min-width: 2200px;
        animation: wave-pass var(--pace) linear infinite;
        pointer-events: none;
        will-change: transform;
    }

    .glow,
    .shine,
    .crest {
        fill: none;
    }

    .glow {
        stroke: var(--glow);
        stroke-width: 190;
    }

    .shine {
        stroke: var(--shine);
        stroke-width: 34;
    }

    .crest {
        stroke: var(--crest);
        stroke-width: 1.5;
        vector-effect: non-scaling-stroke;
    }

    .wave--far {
        --pace: 52s;
        --glow: rgb(176 34 72 / 0.55);
        --shine: rgb(240 95 64 / 0.55);
        --crest: rgb(255 170 140 / 0.5);

        top: 30%;
        height: 56%;
        animation-direction: reverse;
    }

    .wave--near {
        --pace: 36s;
        --glow: rgb(240 95 64 / 0.62);
        --shine: rgb(255 176 112 / 0.8);
        --crest: rgb(255 226 200 / 0.85);

        top: 46%;
        height: 54%;
    }

    @keyframes wave-pass {
        to {
            transform: translateX(-50%);
        }
    }

    @media (prefers-reduced-motion: reduce) {
        .wave {
            animation: none;
        }
    }
</style>
