<script lang="ts">
    import { onMount, tick, untrack } from "svelte";
    import { snapshot } from "$app/navigation";
    import { Tween, prefersReducedMotion } from "svelte/motion";
    import { cubicOut } from "svelte/easing";
    import { asset } from "$app/paths";
    import { reveal } from "#lib/actions/reveal.js";
    import { m } from "#lib/paraglide/messages.js";
    import { getLocale } from "#lib/paraglide/runtime.js";
    import { nativeTitles } from "#lib/native-titles.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageSky from "#lib/components/PageSky.svelte";

    const FIELDS = {
        Nothing: "nothing",
        Bootable: "bootable",
        Intro: "intro",
        Menu: "menu",
        "Ingame -": "ingame-minus",
        "Ingame +": "ingame-plus",
        Playable: "playable",
        Unknown: "unknown",
    } as const;

    const STATUS_FIELDS: FIELDS[] = [
        "Nothing",
        "Bootable",
        "Intro",
        "Menu",
        "Ingame -",
        "Ingame +",
        "Playable",
    ];

    // Best first, so the bar and its legend read from what works to what does not.
    const LEGEND: FIELDS[] = [...STATUS_FIELDS].reverse();

    const STATUS_ORDER: FIELDS[] = [...STATUS_FIELDS, "Unknown"];
    const REGION_ORDER: REGION[] = ["USA", "EUR", "JPN", "ASIA", "INT"];

    type FIELDS = keyof typeof FIELDS;
    type ORDER_FIELDS = "titleId" | "name" | "status";
    type ORDER_TYPE = "asc" | "desc";
    type REGION = "JPN" | "USA" | "EUR" | "ASIA" | "INT";

    type ApiCompatibilityEntry = {
        name: string;
        titleId: string;
        labels: string;
        issueId: number;
    };

    type CompatibilityPayload = {
        date: number;
        list: ApiCompatibilityEntry[];
    };

    type CompatibilityEntry = ApiCompatibilityEntry & {
        colorClass: string;
        translatedStatus: string;
        nativeName: string;
        region: REGION;
        status: FIELDS;
        regionFlag: string;
        reportUrl: string;
        isOnlineOnly: boolean;
    };

    type CompatibilityGame = {
        name: string;
        nativeNames: string[];
        searchText: string;
        titleId: string;
        status: FIELDS;
        translatedStatus: string;
        colorClass: string;
        regions: CompatibilityEntry[];
        hasMixedStatus: boolean;
        isOnlineOnly: boolean;
    };

    type CompatibilityViews = Record<FIELDS, CompatibilityGame[]>;

    let views: CompatibilityViews = $state(createEmptyViews());
    let activeView: FIELDS = $state("Unknown");
    let currentField: ORDER_FIELDS = $state("name");
    let currentOrder: ORDER_TYPE = $state("asc");
    let searchQuery = $state("");
    let lastUpdatedAt = $state("");
    let lastUpdatedAgo = $state("");
    let isLoading = $state(true);
    let loadError = $state("");
    let selectedGame: CompatibilityGame | null = $state(null);
    let regionDialog: HTMLDialogElement | null = $state(null);
    let results: HTMLElement | null = $state(null);
    let resultsHeading: HTMLElement | null = $state(null);
    let selectedRegions: REGION[] = $state([]);

    /**
     * What the legend shows. It chases the real numbers rather than jumping to them,
     * so the bars and counts climb while the list is still streaming in.
     */
    const shownLegend = new Tween(
        {
            total: 0,
            counts: LEGEND.map(() => 0),
            shares: LEGEND.map(() => 0),
        },
        { duration: 700, easing: cubicOut },
    );

    $effect(() => {
        shownLegend.set(
            {
                total: countGames(views.Unknown),
                counts: LEGEND.map((field) => countGames(views[field])),
                shares: LEGEND.map(getCompletion),
            },
            { duration: prefersReducedMotion.current ? 0 : 700 },
        );
    });

    /** The status somebody points at, in the ring or in the legend beside it. */
    let pointedStatus: FIELDS | null = $state(null);

    /**
     * The ring of the shares, from the top on clockwise, in hundredths of its way around. Its
     * parts keep a gap between them, and one of a few games still leaves a line.
     */
    const ring = $derived.by(() => {
        const GAP = 0.5;
        let start = 0;

        return LEGEND.map((field, index) => {
            const share = shownLegend.current.shares[index];
            const part = {
                field,
                start: start + GAP / 2,
                length: share > 0 ? Math.max(share - GAP, 0.25) : 0,
            };

            start += share;

            return part;
        });
    });

    /** What the middle of the ring says: the status pointed at or filtered by, or all games. */
    const ringFocus = $derived(pointedStatus ?? (activeView === "Unknown" ? null : activeView));

    /** Nothing has arrived yet, so the legend can only show that it is waiting. */
    const isWaiting = $derived(isLoading && views.Unknown.length === 0);

    const normalizedQuery = $derived(normalizeForSearch(searchQuery.trim()));

    const filteredGames = $derived(
        sortGames(
            views[activeView]
                .filter(filterEntries)
                .map(restrictToSelectedRegions),
            currentField,
            currentOrder,
        ),
    );

    function createEmptyViews(): CompatibilityViews {
        return {
            Nothing: [],
            Bootable: [],
            Intro: [],
            Menu: [],
            "Ingame -": [],
            "Ingame +": [],
            Playable: [],
            Unknown: [],
        };
    }

    /** Largest unit first, so an age of two days reads as "2 days ago" and not "48 hours ago". */
    const AGE_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
        ["year", 31536000],
        ["month", 2592000],
        ["day", 86400],
        ["hour", 3600],
        ["minute", 60],
    ];

    /**
     * Intl already knows how every language words an age and how it pluralises the number,
     * so this asks it rather than sending one message per unit to be translated by hand.
     */
    function timeAgo(date: Date) {
        const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
        const relative = new Intl.RelativeTimeFormat(getLocale(), {
            numeric: "auto",
        });

        for (const [unit, size] of AGE_UNITS) {
            const amount = Math.floor(seconds / size);

            if (amount >= 1) {
                return relative.format(-amount, unit);
            }
        }

        return m.compatibility_just_now();
    }

    function getTranslatedStatus(status: FIELDS) {
        switch (status) {
            case "Nothing":
                return m.compatibility_nothing();
            case "Bootable":
                return m.compatibility_bootable();
            case "Intro":
                return m.compatibility_intro();
            case "Menu":
                return m.compatibility_menu();
            case "Ingame -":
                return m.compatibility_ingame_minus();
            case "Ingame +":
                return m.compatibility_ingame_plus();
            case "Playable":
                return m.compatibility_playable();
            default:
                return m.compatibility_unknown();
        }
    }

    function getStatusDescription(status: FIELDS) {
        switch (status) {
            case "Nothing":
                return m.compatibility_nothing_desc();
            case "Bootable":
                return m.compatibility_bootable_desc();
            case "Intro":
                return m.compatibility_intro_desc();
            case "Menu":
                return m.compatibility_menu_desc();
            case "Ingame -":
                return m.compatibility_ingame_minus_desc();
            case "Ingame +":
                return m.compatibility_ingame_plus_desc();
            case "Playable":
                return m.compatibility_playable_desc();
            default:
                return m.compatibility_region_variation();
        }
    }

    function getRegionFlag(region: REGION) {
        switch (region) {
            case "USA":
                return asset("img/flags/us.svg");
            case "EUR":
                return asset("img/flags/eu.svg");
            case "JPN":
                return asset("img/flags/jp.svg");
            case "ASIA":
                return asset("img/flags/asia.svg");
            default:
                return asset("img/flags/unk.svg");
        }
    }

    function getRegion(titleId: string): REGION {
        if (titleId.startsWith("PCSA") || titleId.startsWith("PCSE")) {
            return "USA";
        }

        if (titleId.startsWith("PCSB") || titleId.startsWith("PCSF")) {
            return "EUR";
        }

        if (titleId.startsWith("PCSC") || titleId.startsWith("PCSG")) {
            return "JPN";
        }

        if (titleId.startsWith("PCSD") || titleId.startsWith("PCSH")) {
            return "ASIA";
        }

        return "INT";
    }

    function getRegionMeta(titleId: string) {
        const region = getRegion(titleId);

        return { region, regionFlag: getRegionFlag(region) };
    }

    /** The title a release shipped with at home, when that is not the western one. */
    function getNativeName(titleId: string) {
        return nativeTitles[titleId] ?? "";
    }

    function getStatusRank(status: FIELDS) {
        return STATUS_ORDER.indexOf(status);
    }

    function compareEntries(
        left: CompatibilityEntry,
        right: CompatibilityEntry,
    ) {
        return (
            REGION_ORDER.indexOf(left.region) -
                REGION_ORDER.indexOf(right.region) ||
            left.titleId.localeCompare(right.titleId)
        );
    }

    function compareGames(
        left: CompatibilityGame,
        right: CompatibilityGame,
        field: ORDER_FIELDS,
        order: ORDER_TYPE,
    ) {
        const direction = order === "asc" ? 1 : -1;

        switch (field) {
            case "titleId":
                return left.titleId.localeCompare(right.titleId) * direction;
            case "status":
                return (
                    (getStatusRank(left.status) - getStatusRank(right.status)) *
                    direction
                );
            default:
                return left.name.localeCompare(right.name) * direction;
        }
    }

    function sortGames(
        entries: CompatibilityGame[],
        field: ORDER_FIELDS,
        order: ORDER_TYPE,
    ) {
        return [...entries].sort((left, right) =>
            compareGames(left, right, field, order),
        );
    }

    /** Summarises every release of a game into the single row the list shows. */
    function createGame(regions: CompatibilityEntry[]) {
        const sortedRegions = [...regions].sort(compareEntries);
        const representative = [...regions].sort(
            (left, right) =>
                getStatusRank(right.status) - getStatusRank(left.status) ||
                compareEntries(left, right),
        )[0];
        const titleId = [...sortedRegions]
            .map(({ titleId }) => titleId)
            .sort((left, right) => left.localeCompare(right))[0];
        const uniqueStatuses = new Set(
            sortedRegions.map(({ status }) => status),
        );
        const nativeNames = [
            ...new Set(
                sortedRegions
                    .map(({ nativeName }) => nativeName)
                    .filter(Boolean),
            ),
        ];

        return {
            name: sortedRegions[0].name,
            nativeNames,
            searchText: buildSearchText(sortedRegions),
            titleId,
            status: representative.status,
            translatedStatus: representative.translatedStatus,
            colorClass: representative.colorClass,
            regions: sortedRegions,
            hasMixedStatus: uniqueStatuses.size > 1,
            isOnlineOnly: sortedRegions.some(
                ({ isOnlineOnly }) => isOnlineOnly,
            ),
        } satisfies CompatibilityGame;
    }

    /**
     * Rebuilds a game out of the selected regions only, so a filtered list never
     * shows the title IDs, flags or status of a release the reader filtered out.
     */
    function restrictToSelectedRegions(game: CompatibilityGame) {
        if (selectedRegions.length === 0) {
            return game;
        }

        return createGame(
            game.regions.filter(({ region }) =>
                selectedRegions.includes(region),
            ),
        );
    }

    function changeView(field: FIELDS) {
        activeView = field;
    }

    /** The legend stands above the list, so picking a status there also goes down to it. */
    function showStatus(field: FIELDS) {
        changeView(activeView === field ? "Unknown" : field);
        results?.scrollIntoView();
        // The keyboard goes on from the list as well.
        resultsHeading?.focus({ preventScroll: true });
    }

    function formatNumber(value: number, fractionDigits = 0) {
        return new Intl.NumberFormat(getLocale(), {
            maximumFractionDigits: fractionDigits,
            minimumFractionDigits: fractionDigits,
        }).format(value);
    }

    function orderBy(field: ORDER_FIELDS) {
        if (currentField === field) {
            currentOrder = currentOrder === "asc" ? "desc" : "asc";
        } else {
            currentField = field;
            currentOrder = "asc";
        }
    }

    function toggleRegion(region: REGION) {
        selectedRegions = selectedRegions.includes(region)
            ? selectedRegions.filter((selected) => selected !== region)
            : [...selectedRegions, region];
    }

    function clearRegions() {
        selectedRegions = [];
    }

    /**
     * Online-only games cannot be played offline whatever the emulator does, so they
     * stay in the list but are left out of every count and percentage on the page.
     */
    function countGames(games: CompatibilityGame[]) {
        return games.filter(({ isOnlineOnly }) => !isOnlineOnly).length;
    }

    function getRegionCount(region: REGION) {
        return countGames(
            views[activeView].filter((game) =>
                game.regions.some((entry) => entry.region === region),
            ),
        );
    }

    /** Names the result set: the status view, narrowed by whichever regions are on. */
    function getResultsTitle() {
        if (selectedRegions.length === 0) {
            return activeView === "Unknown"
                ? m.compatibility_all()
                : getTranslatedStatus(activeView);
        }

        const regions = REGION_ORDER.filter((region) =>
            selectedRegions.includes(region),
        ).join(" + ");

        return activeView === "Unknown"
            ? regions
            : `${getTranslatedStatus(activeView)} · ${regions}`;
    }

    /**
     * Folds case, character width and kana, so a query finds a game however it was
     * typed: "ﾍﾟﾙｿﾅ", "ぺるそな" and "ペルソナ" all have to reach the same row.
     */
    function normalizeForSearch(value: string) {
        return value
            .normalize("NFKC")
            .toLowerCase()
            .replace(/[ぁ-ゖ]/g, (kana) =>
                String.fromCharCode(kana.charCodeAt(0) + 0x60),
            );
    }

    /** Everything a reader may type at a game: both its names, its IDs and its regions. */
    function buildSearchText(regions: CompatibilityEntry[]) {
        const terms = regions.flatMap(
            ({ name, nativeName, titleId, region }) => [
                name,
                nativeName,
                titleId,
                region,
            ],
        );

        return normalizeForSearch(terms.join(" "));
    }

    function matchesSearch(entry: CompatibilityGame) {
        if (!normalizedQuery) {
            return true;
        }

        return entry.searchText.includes(normalizedQuery);
    }

    function matchesRegions(entry: CompatibilityGame) {
        if (selectedRegions.length === 0) {
            return true;
        }

        return entry.regions.some(({ region }) =>
            selectedRegions.includes(region),
        );
    }

    function filterEntries(entry: CompatibilityGame) {
        return matchesSearch(entry) && matchesRegions(entry);
    }

    function getCompletion(field: FIELDS) {
        const total = countGames(views.Unknown);

        if (total === 0) {
            return 0;
        }

        return (countGames(views[field]) / total) * 100;
    }

    function getSortIndicator(field: ORDER_FIELDS) {
        if (currentField !== field) {
            return "";
        }

        return currentOrder === "asc" ? "↑" : "↓";
    }

    /**
     * Drawing all two thousand games at once held the page for about a second. So the list comes
     * in blocks: the first ones right away, the others in the frames after that, those in sight
     * before the rest. Until then each of them is an empty space as high as its rows, so the page
     * has its full length from the start and the scrollbar does not move under the hand.
     */
    const BLOCK_SIZE = 20;
    const FIRST_BLOCKS = 3;
    /** Rows that rise in one after the other. Those below them are simply there. */
    const FIRST_ROWS = 16;

    /** Frames that may come late before the blocks out of sight are left for later. */
    const PATIENCE = 6;

    let list: HTMLElement | null = $state(null);
    let drawnBlocks: boolean[] = $state([]);
    /** How high a row is, by the number of names it has besides its title. */
    let rowHeights: number[] = $state.raw([]);

    const blocks = $derived(
        Array.from({ length: Math.ceil(filteredGames.length / BLOCK_SIZE) }, (_, block) =>
            filteredGames.slice(block * BLOCK_SIZE, (block + 1) * BLOCK_SIZE),
        ),
    );

    function getBlockHeight(games: CompatibilityGame[]) {
        return games.reduce(
            (height, { nativeNames }) =>
                height + (rowHeights[nativeNames.length] ?? rowHeights.at(-1) ?? 0),
            0,
        );
    }

    // A new filter, search or sort starts again from the top of the list. This has to come before
    // the page is updated, or it would draw the whole new list first.
    $effect.pre(() => {
        void filteredGames;
        drawnBlocks = Array.from({ length: FIRST_BLOCKS }, () => true);
    });

    // Whoever is further down starts at the top of the new list, too.
    $effect(() => {
        void activeView;
        void normalizedQuery;
        void selectedRegions;
        void currentField;
        void currentOrder;

        untrack(() => {
            if (results && results.getBoundingClientRect().top < 0) {
                results.scrollIntoView({ behavior: "instant" });
            }
        });
    });

    /** Where the reader was before going to another page. The list has to be there first. */
    let placeToRestore: number | null = null;

    snapshot<{
        top: number;
        view: FIELDS;
        query: string;
        regions: REGION[];
        field: ORDER_FIELDS;
        order: ORDER_TYPE;
    }>({
        id: "compatibility-list",
        capture: () => ({
            top: window.scrollY,
            view: activeView,
            query: searchQuery,
            regions: [...selectedRegions],
            field: currentField,
            order: currentOrder,
        }),
        restore: ({ top, view, query, regions, field, order }) => {
            activeView = view;
            searchQuery = query;
            selectedRegions = regions;
            currentField = field;
            currentOrder = order;
            placeToRestore = top > 0 ? top : null;
        },
    });

    /** Whoever moves on their own while the list still loads stays where they are. */
    function forgetPlace() {
        placeToRestore = null;
    }

    /** Averages of the rows that are there, taken before the browser shows the page. */
    function measureRows(rows: Element[]) {
        const groups: number[][] = [];

        rows.forEach((row, index) => {
            (groups[filteredGames[index].nativeNames.length] ??= []).push(
                row.getBoundingClientRect().height,
            );
        });

        const heights: number[] = [];

        for (let names = 0; names < groups.length; names += 1) {
            const group = groups[names];

            heights[names] = group
                ? group.reduce((sum, height) => sum + height, 0) / group.length
                : (heights[names - 1] ?? 0);
        }

        return heights;
    }

    $effect(() => {
        const rows = list?.children;

        if (!rows) {
            return;
        }

        if (placeToRestore !== null) {
            const top = placeToRestore;

            placeToRestore = null;
            // The empty spaces get their height first.
            tick().then(() => window.scrollTo({ top, behavior: "instant" }));
        }

        if (blocks.length <= FIRST_BLOCKS) {
            return;
        }

        rowHeights = measureRows([...rows].slice(0, FIRST_BLOCKS * BLOCK_SIZE));

        let frame = 0;
        let last = performance.now();
        let lateFrames = 0;

        const draw = (now: number) => {
            const isLate = now - last > 34;

            lateFrames += Number(isLate);

            const waiting = [...rows]
                .filter((row): row is HTMLElement => row.classList.contains("compat-list__space"))
                .map((space) => {
                    const { top, bottom } = space.getBoundingClientRect();

                    return {
                        block: Number(space.dataset.block),
                        distance: Math.max(top - window.innerHeight, -bottom, 0),
                    };
                })
                .sort((left, right) => left.distance - right.distance);

            last = now;

            waiting.forEach(({ block, distance }, index) => {
                // Everything in sight, and the nearest one that is not. A slow device only prepares
                // what is about to come into sight.
                const isNext =
                    index === 0 && !isLate && (lateFrames < PATIENCE || distance < window.innerHeight);

                if (distance === 0 || isNext) {
                    drawnBlocks[block] = true;
                }
            });

            // Once it only waits for the reader to come closer it rests until the next scroll.
            const isBusy =
                waiting.length > 0 &&
                (lateFrames < PATIENCE || waiting[0].distance < window.innerHeight);

            frame = isBusy ? requestAnimationFrame(draw) : 0;
        };

        const wake = () => {
            if (!frame) {
                last = performance.now();
                frame = requestAnimationFrame(draw);
            }
        };

        // Another width gives the rows another height, and with it the spaces.
        let width = list?.clientWidth;
        const resizing = new ResizeObserver(() => {
            if (list && list.clientWidth !== width) {
                width = list.clientWidth;
                rowHeights = measureRows([...rows].slice(0, FIRST_BLOCKS * BLOCK_SIZE));
                wake();
            }
        });

        if (list) {
            resizing.observe(list);
        }

        wake();
        window.addEventListener("scroll", wake, { passive: true });
        window.addEventListener("resize", wake);

        return () => {
            cancelAnimationFrame(frame);
            resizing.disconnect();
            window.removeEventListener("scroll", wake);
            window.removeEventListener("resize", wake);
        };
    });

    async function openRegionPicker(game: CompatibilityGame) {
        selectedGame = game;
        // The dialog hands the focus to its first button, which has to be there by then.
        await tick();
        regionDialog?.showModal();
    }

    function closeRegionPicker() {
        regionDialog?.close();
    }

    function handleDialogClick(event: MouseEvent) {
        if (event.target === regionDialog) {
            closeRegionPicker();
        }
    }

    function groupEntries(entries: CompatibilityEntry[]) {
        const groupedEntries = new Map<string, CompatibilityEntry[]>();

        for (const entry of entries) {
            const key = entry.name.trim().toLowerCase();
            const list = groupedEntries.get(key) ?? [];

            list.push(entry);
            groupedEntries.set(key, list);
        }

        return Array.from(groupedEntries.values()).map(createGame);
    }

    function buildViews(games: CompatibilityGame[]) {
        const nextViews = createEmptyViews();

        nextViews.Unknown = games;

        for (const game of games) {
            if (game.status !== "Unknown") {
                nextViews[game.status].push(game);
            }
        }

        return nextViews;
    }

    function enrichEntry(entry: ApiCompatibilityEntry) {
        const regionMeta = getRegionMeta(entry.titleId);

        const labels: { name: string; color: string }[] = JSON.parse(
            entry.labels,
        );

        let status: FIELDS = "Unknown";

        if (labels.find((l) => l.name == "Playable")) status = "Playable";
        if (labels.find((l) => l.name == "Ingame +")) status = "Ingame +";
        if (labels.find((l) => l.name == "Ingame -")) status = "Ingame -";
        if (labels.find((l) => l.name == "Menu")) status = "Menu";
        if (labels.find((l) => l.name == "Intro")) status = "Intro";
        if (labels.find((l) => l.name == "Bootable")) status = "Bootable";
        if (labels.find((l) => l.name == "Nothing")) status = "Nothing";

        return {
            ...entry,
            ...regionMeta,
            status,
            colorClass: FIELDS[status],
            translatedStatus: getTranslatedStatus(status),
            nativeName: getNativeName(entry.titleId),
            reportUrl: `https://github.com/Vita3K/compatibility/issues/${entry.issueId}`,
            isOnlineOnly: labels.some((l) => l.name == "online-only"),
        } satisfies CompatibilityEntry;
    }

    // One complete game object of the minified feed. Labels are an escaped string,
    // so their own `{"name"` never matches, and `issueId` always closes an entry.
    const STREAMED_ENTRY = /\{"name":.*?"issueId":\d+\}/g;
    const STREAM_UPDATE_INTERVAL = 120;

    /**
     * Reads the feed as it downloads and hands over every game seen so far, so the
     * legend can fill up during the download. The finished body is still parsed as a
     * whole at the end, which stays correct even if the entry pattern ever stops matching.
     */
    async function readCompatibility(
        response: Response,
        onEntries: (entries: ApiCompatibilityEntry[]) => void,
    ) {
        if (!response.body) {
            return (await response.json()) as CompatibilityPayload;
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        const entries: ApiCompatibilityEntry[] = [];
        let text = "";
        let scannedUpTo = 0;
        let lastUpdate = 0;

        for (;;) {
            const { done, value } = await reader.read();

            if (done) {
                break;
            }

            text += decoder.decode(value, { stream: true });
            STREAMED_ENTRY.lastIndex = scannedUpTo;

            let match: RegExpExecArray | null;

            while ((match = STREAMED_ENTRY.exec(text))) {
                entries.push(JSON.parse(match[0]));
                scannedUpTo = STREAMED_ENTRY.lastIndex;
            }

            if (performance.now() - lastUpdate > STREAM_UPDATE_INTERVAL) {
                lastUpdate = performance.now();
                onEntries(entries);
            }
        }

        text += decoder.decode();

        return JSON.parse(text) as CompatibilityPayload;
    }

    async function loadCompatibility() {
        isLoading = true;
        loadError = "";

        try {
            const response = await fetch(
                "https://api.vita3k.org/list/commercial",
            );

            if (!response.ok) {
                throw new Error(
                    `Request failed with status ${response.status}`,
                );
            }

            // Only entries that arrived since the last update are enriched again.
            const streamed: CompatibilityEntry[] = [];

            const payload = await readCompatibility(response, (entries) => {
                for (let i = streamed.length; i < entries.length; i++) {
                    streamed.push(enrichEntry(entries[i]));
                }

                views = buildViews(groupEntries(streamed));
            });

            const updatedAt = new Date(payload.date * 1000);

            views = buildViews(groupEntries(payload.list.map(enrichEntry)));
            lastUpdatedAt = updatedAt.toLocaleString(getLocale());
            lastUpdatedAgo = timeAgo(updatedAt);
        } catch (error) {
            console.error("Failed to fetch compatibility data", error);
            loadError = m.compatibility_failed_to_load();
            views = createEmptyViews();
        } finally {
            isLoading = false;
        }
    }

    onMount(loadCompatibility);
</script>

<svelte:window
    onpointerdown={forgetPlace}
    onkeydown={forgetPlace}
    onwheel={forgetPlace}
    ontouchstart={forgetPlace}
/>

<svelte:head>
    <title>Vita3K - {m.nav_compatibility()}</title>
    <link rel="preconnect" href="https://api.vita3k.org" crossorigin="anonymous" />
</svelte:head>

<CompositeMeta key="title" content={`Vita3K - ${m.nav_compatibility()}`} />
<CompositeMeta
    key="description"
    content={m.compatibility_meta_description()}
/>

{#snippet globeIcon()}
    <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
    >
        <circle cx="12" cy="12" r="10" />
        <path d="M2 12h20" />
        <path
            d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"
        />
    </svg>
{/snippet}

{#snippet sortButton(field: ORDER_FIELDS, label: string)}
    <button
        type="button"
        class="compat-sort"
        class:active={currentField === field}
        aria-pressed={currentField === field}
        onclick={() => orderBy(field)}
    >
        {label}
        <span class="compat-sort__direction">{getSortIndicator(field)}</span>
    </button>
{/snippet}

{#snippet statusFilter(field: FIELDS, label: string)}
    <button
        type="button"
        class="compat-filter"
        class:active={activeView === field}
        aria-pressed={activeView === field}
        onclick={() => changeView(field)}
    >
        <span class={`compat-dot bg-${field === "Unknown" ? "all" : FIELDS[field]}`}></span>
        <span class="compat-filter__name">{label}</span>
        <span class="compat-filter__count">{formatNumber(countGames(views[field]))}</span>
    </button>
{/snippet}

<section class="page-route page compat-page" id="compatibility">
    <PageSky />
    <div class="site-wrap">
        <div class="site-grid">
            <header class="compat-intro">
                <h1 class="page-title">{m.compatibility_compatibility_list()}</h1>
                <p>{m.compatibility_emulator_undergoing_changes()}</p>
                {#if !isLoading && !loadError && lastUpdatedAt}
                    <p class="compat-intro__updated">
                        {m.compatibility_last_updated()}:
                        <strong>{lastUpdatedAt}</strong>
                        ({lastUpdatedAgo})
                    </p>
                {/if}
                {#if !loadError}
                    <!-- Says the same as the legend, which is there for the keyboard and for screen readers -->
                    <div class="compat-ring" aria-hidden="true">
                        <div class="compat-ring__chart">
                            <svg viewBox="0 0 200 200">
                                <circle class="compat-ring__track" cx="100" cy="100" r="84" />
                                {#each ring as { field, start, length } (field)}
                                    {#if length > 0}
                                        <circle
                                            class={`compat-ring__part compat-ring__part--${FIELDS[field]}`}
                                            class:compat-ring__part--aside={ringFocus !== null && ringFocus !== field}
                                            class:compat-ring__part--focus={ringFocus === field}
                                            cx="100"
                                            cy="100"
                                            r="84"
                                            pathLength="100"
                                            stroke-dasharray={`${length} ${100 - length}`}
                                            stroke-dashoffset={-start}
                                            role="presentation"
                                            onpointerenter={() => (pointedStatus = field)}
                                            onpointerleave={() => (pointedStatus = null)}
                                            onclick={() => !isLoading && showStatus(field)}
                                        />
                                    {/if}
                                {/each}
                            </svg>
                            <p class="compat-ring__middle">
                                {#if ringFocus !== null}
                                    {@const index = LEGEND.indexOf(ringFocus)}
                                    <strong>{formatNumber(shownLegend.current.shares[index], 1)}%</strong>
                                    <span>{getTranslatedStatus(ringFocus)}</span>
                                    <span>{formatNumber(shownLegend.current.counts[index])} {m.compatibility_games()}</span>
                                {:else}
                                    <strong>{formatNumber(shownLegend.current.total)}</strong>
                                    <span>{m.compatibility_games()}</span>
                                {/if}
                            </p>
                        </div>
                    </div>
                {/if}
            </header>

            {#if loadError}
                <p class="compat-main compat-message compat-message--error" role="alert">
                    {loadError}
                </p>
            {:else}
                <div
                    class="compat-main compat-summary"
                    class:compat-summary--waiting={isWaiting}
                    aria-busy={isLoading}
                >
                    <div class="compat-summary__top">
                        <span class="compat-summary__label">
                            <span class="compat-dot bg-playable"></span>
                            {m.compatibility_playable()}
                        </span>
                        <span class="compat-summary__total">
                            {formatNumber(shownLegend.current.total)}
                            {m.compatibility_games()}
                        </span>
                    </div>

                    <p class="compat-summary__figure">
                        {formatNumber(shownLegend.current.shares[0], 1)}<small>%</small>
                    </p>

                    <div class="compat-summary__bar" role="presentation">
                        {#each LEGEND as field, index (field)}
                            <span
                                class={`bg-${FIELDS[field]}`}
                                style={`width: ${shownLegend.current.shares[index]}%`}
                            ></span>
                        {/each}
                    </div>

                    <ul class="compat-legend" class:compat-legend--filtered={activeView !== "Unknown"}>
                        {#each LEGEND as field, index (field)}
                            <li style={`--row-index: ${index}`}>
                                <button
                                    type="button"
                                    class="compat-legend__row"
                                    class:active={activeView === field}
                                    aria-pressed={activeView === field}
                                    disabled={isLoading}
                                    onclick={() => showStatus(field)}
                                    onpointerenter={() => (pointedStatus = field)}
                                    onpointerleave={() => (pointedStatus = null)}
                                >
                                    <span class={`compat-dot bg-${FIELDS[field]}`}></span>
                                    <strong>{getTranslatedStatus(field)}</strong>
                                    <span class="compat-legend__desc">{getStatusDescription(field)}</span>
                                    <span class="compat-legend__count"
                                        >{formatNumber(shownLegend.current.counts[index])}</span
                                    >
                                    <span class="compat-legend__share"
                                        >{formatNumber(shownLegend.current.shares[index], 1)}%</span
                                    >
                                    <span
                                        class={`compat-legend__line bg-${FIELDS[field]}`}
                                        style={`transform: scaleX(${shownLegend.current.shares[index] / 100})`}
                                    ></span>
                                </button>
                            </li>
                        {/each}
                    </ul>
                </div>
            {/if}
        </div>

        {#if isLoading}
            <p class="compat-message compat-message--loading" role="status">
                {m.compatibility_loading()}
            </p>
        {:else if !loadError}
            <div class="site-grid compat-browse" bind:this={results}>
                <div class="compat-filters" role="search" use:reveal>
                    <label class="compat-search">
                        <Icon name="search" />
                        <input
                            type="search"
                            placeholder={m.compatibility_search()}
                            aria-label={m.compatibility_search()}
                            bind:value={searchQuery}
                        />
                    </label>

                    <div class="compat-filters__group" role="group" aria-labelledby="compat-by-status">
                        <h2 id="compat-by-status">{m.compatibility_status()}</h2>
                        <div class="compat-filters__statuses">
                            {@render statusFilter("Unknown", m.compatibility_all())}
                            {#each LEGEND as field (field)}
                                {@render statusFilter(field, getTranslatedStatus(field))}
                            {/each}
                        </div>
                    </div>

                    <div class="compat-filters__group" role="group" aria-labelledby="compat-by-region">
                        <h2 id="compat-by-region">{m.compatibility_regions()}</h2>
                        <div class="compat-filters__regions">
                            <button
                                type="button"
                                class="compat-chip"
                                class:active={selectedRegions.length === 0}
                                aria-pressed={selectedRegions.length === 0}
                                onclick={clearRegions}
                            >
                                {m.compatibility_all_regions()}
                            </button>
                            {#each REGION_ORDER as region (region)}
                                <button
                                    type="button"
                                    class="compat-chip"
                                    class:active={selectedRegions.includes(region)}
                                    aria-pressed={selectedRegions.includes(region)}
                                    onclick={() => toggleRegion(region)}
                                >
                                    <img class="region-flag" src={getRegionFlag(region)} alt="" />
                                    {region}
                                    <span class="compat-chip__count"
                                        >{formatNumber(getRegionCount(region))}</span
                                    >
                                </button>
                            {/each}
                        </div>
                    </div>
                </div>

                <section class="compat-main" aria-labelledby="compatibility-results-heading">
                    <div class="compat-results__head">
                        <h2 id="compatibility-results-heading" tabindex="-1" bind:this={resultsHeading}>{getResultsTitle()}</h2>
                        <p aria-live="polite">
                            {formatNumber(countGames(filteredGames))}
                            {m.compatibility_games()}
                            {#if filteredGames.length > countGames(filteredGames)}
                                <span class="online-only-count" title={m.compatibility_online_only()}>
                                    ·
                                    <span class="online-only-icon">
                                        {@render globeIcon()}
                                    </span>
                                    {formatNumber(filteredGames.length - countGames(filteredGames))}
                                </span>
                            {/if}
                        </p>
                    </div>

                    <div class="compat-sorts" role="group" aria-label={m.compatibility_sort_by()}>
                        {@render sortButton("name", m.compatibility_name())}
                        {@render sortButton("titleId", m.compatibility_title_id())}
                        {@render sortButton("status", m.compatibility_status())}
                    </div>

                    {#if filteredGames.length === 0}
                        <p class="compat-message">{m.compatibility_no_results()}</p>
                    {:else}
                        {#key `${activeView} ${selectedRegions} ${currentField} ${currentOrder}`}
                            <ul class="compat-list" bind:this={list}>
                                {#each blocks as games, block (block)}
                                    {#if drawnBlocks[block]}
                                        {#each games as game, index (game.name)}
                                            <li
                                                class="compat-game"
                                                class:compat-game--first={block === 0 && index < FIRST_ROWS}
                                                style={block === 0 && index < FIRST_ROWS ? `--card-index: ${index}` : undefined}
                                            >
                                                <div class="compat-game__main">
                                                    <h3>
                                                        {game.name}
                                                        {#if game.isOnlineOnly}
                                                            <span
                                                                class="online-only-icon"
                                                                title={m.compatibility_online_only()}
                                                                aria-label={m.compatibility_online_only()}
                                                                role="img"
                                                            >
                                                                {@render globeIcon()}
                                                            </span>
                                                        {/if}
                                                    </h3>
                                                    {#each game.nativeNames as nativeName (nativeName)}
                                                        <p class="compat-game__native">{nativeName}</p>
                                                    {/each}
                                                    <ul class="compat-game__releases" aria-label={m.compatibility_regions()}>
                                                        {#each game.regions as region (region.titleId)}
                                                            <li>
                                                                <img
                                                                    class="region-flag"
                                                                    src={region.regionFlag}
                                                                    alt={region.region}
                                                                    title={region.region}
                                                                />
                                                                {region.titleId}
                                                            </li>
                                                        {/each}
                                                    </ul>
                                                </div>

                                                <p class="compat-game__status">
                                                    <span class={`compat-dot bg-${game.colorClass}`}></span>
                                                    <span>
                                                        {game.translatedStatus}
                                                        {#if game.hasMixedStatus}
                                                            <small>{m.compatibility_region_variation()}</small>
                                                        {/if}
                                                    </span>
                                                </p>

                                                {#if game.regions.length === 1}
                                                    <a
                                                        class="compat-report"
                                                        href={game.regions[0].reportUrl}
                                                        target="_blank"
                                                        rel="noreferrer"
                                                    >
                                                        {m.compatibility_view_report()}
                                                        <Icon name="external" />
                                                    </a>
                                                {:else}
                                                    <button
                                                        type="button"
                                                        class="compat-report"
                                                        onclick={() => openRegionPicker(game)}
                                                    >
                                                        {m.compatibility_view_report()}
                                                        <Icon name="external" />
                                                    </button>
                                                {/if}
                                            </li>
                                        {/each}
                                    {:else}
                                        <li
                                            class="compat-list__space"
                                            style={`height: ${getBlockHeight(games)}px`}
                                            data-block={block}
                                            aria-hidden="true"
                                        ></li>
                                    {/if}
                                {/each}
                            </ul>
                        {/key}
                    {/if}
                </section>
            </div>
        {/if}
    </div>
</section>

<dialog
    class="compat-dialog"
    bind:this={regionDialog}
    onclick={handleDialogClick}
    onclose={() => (selectedGame = null)}
    aria-labelledby="region-picker-title"
>
    {#if selectedGame}
        <div class="compat-dialog__body">
            <div class="compat-dialog__head">
                <h2 id="region-picker-title">{selectedGame.name}</h2>
                <button
                    type="button"
                    class="compat-dialog__close"
                    aria-label={m.compatibility_close()}
                    onclick={closeRegionPicker}
                >
                    <Icon name="close" />
                </button>
            </div>
            <p>{m.compatibility_choose_region_help()}</p>

            <ul class="compat-dialog__regions">
                {#each selectedGame.regions as region (region.titleId)}
                    <li>
                        <a
                            href={region.reportUrl}
                            target="_blank"
                            rel="noreferrer"
                            onclick={closeRegionPicker}
                        >
                            <img class="region-flag" src={region.regionFlag} alt="" />
                            <strong>{region.region}</strong>
                            <span class="compat-dialog__id">
                                {region.titleId}
                                {#if region.nativeName}
                                    <small>{region.nativeName}</small>
                                {/if}
                            </span>
                            <span class="compat-game__status">
                                <span class={`compat-dot bg-${region.colorClass}`}></span>
                                {region.translatedStatus}
                            </span>
                            <Icon name="external" />
                        </a>
                    </li>
                {/each}
            </ul>
        </div>
    {/if}
</dialog>
