<script lang="ts" module>
    /** Line icons on a 24px grid, drawn with the same round strokes as the face buttons. */
    const PATHS = {
        download: "M12 3v12M6.6 9.8 12 15.2l5.4-5.4M3 16.2v2.4A2.4 2.4 0 0 0 5.4 21h13.2a2.4 2.4 0 0 0 2.4-2.4v-2.4",
        "arrow-right": "M3.5 12h17M13.5 5l7 7-7 7",
        "arrow-down": "M12 3v18M4.5 13.5 12 21l7.5-7.5",
        chevron: "m5 9 7 7 7-7",
        menu: "M3 7h18M3 12h18M3 17h18",
        close: "m5 5 14 14M19 5 5 19",
        search: "M10.5 3.5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM15.8 15.8 21 21",
        external: "M7 17 17.5 6.5M8.5 6h9.5v9.5",
        plus: "M12 4v16M4 12h16",
        check: "m4.5 12.5 5 5 10-11",
        copy: "M9 9h11v11H9zM15 5V4H4v11h1",
        link: "M10 13.5a4.6 4.6 0 0 0 7 .5l3-3a4.7 4.7 0 0 0-6.6-6.6l-1.2 1.2M14 10.5a4.6 4.6 0 0 0-7-.5l-3 3A4.7 4.7 0 0 0 10.6 19.6l1.2-1.2",
        "arrow-left": "M20.5 12h-17M10.5 5l-7 7 7 7",
    };

    export type IconName = keyof typeof PATHS;
</script>

<script lang="ts">
    const { name }: { name: IconName } = $props();
</script>

<svg
    class="icon"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2.2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
>
    <path d={PATHS[name]} />
</svg>
