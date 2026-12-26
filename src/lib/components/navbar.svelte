<script lang="ts">
    import { resolve } from "$app/paths";
    import { m } from "#lib/paraglide/messages.js";
    import { setLocale, getLocale, locales } from "#lib/paraglide/runtime.js";
    import { page } from "$app/state";
    import Icon from "#lib/components/Icon.svelte";
    import { onMount } from "svelte";

    import logo from "#lib/assets/logo.svg";

    // Locales that exist only as a joke, and so say nothing about whether a visitor
    // can read the site in their own language.
    const JOKE_LOCALES = ["pirate"];

    // Real spoken languages the site itself is translated into. Derived from the locales
    // inlang knows about, so a language imported from Crowdin counts as supported without
    // anyone having to remember this list.
    const SUPPORTED_LOCALES = locales
        .filter((locale) => !JOKE_LOCALES.includes(locale))
        .map((locale) => locale.split("-")[0].toLowerCase());
    const GOOGLE_TRANSLATE_VALUE = "google-translate";
    const GOOGLE_TRANSLATE_COOKIE = "googtrans";

    let currentSelectValue: string = $state(getLocale());
    let showGoogleTranslateOption = $state(false);
    let googleTranslateLabel = $state("");
    let googleTranslateLangCode = $state("en");
    let translated = $state(false);

    function readCookie(name: string): string | null {
        const match = document.cookie.match(
            new RegExp("(?:^|; )" + name + "=([^;]*)"),
        );
        return match ? decodeURIComponent(match[1]) : null;
    }

    function writeCookie(name: string, value: string) {
        document.cookie = `${name}=${value};path=/`;
    }

    function clearCookie(name: string) {
        // Google's widget writes `googtrans` with a domain attribute (e.g.
        // `.vita3k.org`), and a cookie carrying a domain can only be deleted by
        // a delete that names the same domain. Clear every scope it may live
        // under, otherwise the cookie survives the reload and the page just
        // gets translated again.
        const { hostname } = location;
        const domains: (string | null)[] = [null, hostname, `.${hostname}`];

        const parts = hostname.split(".");
        for (let i = 1; i < parts.length - 1; i++) {
            const parent = parts.slice(i).join(".");
            domains.push(parent, `.${parent}`);
        }

        for (const domain of domains) {
            document.cookie =
                `${name}=;path=/;max-age=0` +
                (domain ? `;domain=${domain}` : "");
        }
    }

    function ensureGoogleTranslateWidgetLoaded() {
        if (document.getElementById("google-translate-script")) return;

        (window as any).googleTranslateElementInit = () => {
            new (window as any).google.translate.TranslateElement(
                { pageLanguage: "en", autoDisplay: false },
                "google_translate_element",
            );
        };

        const script = document.createElement("script");
        script.id = "google-translate-script";
        script.src =
            "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
        document.head.appendChild(script);
    }

    // Google's own script re-applies inline `!important` styles to show its
    // banner and push the page down, which beats our stylesheet rules. Keep
    // forcing it back off whenever it tries.
    function suppressGoogleBanner() {
        const hideBanner = () => {
            // The banner's class name is obfuscated and differs between widget
            // versions, so match every top-level `skiptranslate` iframe.
            document
                .querySelectorAll<HTMLElement>("iframe.skiptranslate")
                .forEach((frame) =>
                    frame.style.setProperty("display", "none", "important"),
                );
            document.body.style.setProperty("top", "0px", "important");
        };

        hideBanner();

        const observer = new MutationObserver(hideBanner);
        observer.observe(document.body, {
            childList: true,
            attributes: true,
            attributeFilter: ["style"],
        });
    }

    onMount(() => {
        suppressGoogleBanner();

        const browserLang = navigator.language.split("-")[0].toLowerCase();
        googleTranslateLangCode = browserLang;

        try {
            googleTranslateLabel = new Intl.DisplayNames([browserLang], {
                type: "language",
            }).of(browserLang) as string;
        } catch {
            googleTranslateLabel = browserLang;
        }

        showGoogleTranslateOption = !SUPPORTED_LOCALES.includes(browserLang);
        translated = !!readCookie(GOOGLE_TRANSLATE_COOKIE);

        if (translated) {
            ensureGoogleTranslateWidgetLoaded();
            currentSelectValue = GOOGLE_TRANSLATE_VALUE;
        }
    });

    function handleLocaleSelect(event: Event) {
        const value = (event.currentTarget as HTMLSelectElement).value;

        if (value === GOOGLE_TRANSLATE_VALUE) {
            if (!translated) {
                writeCookie(
                    GOOGLE_TRANSLATE_COOKIE,
                    `/en/${googleTranslateLangCode}`,
                );
                ensureGoogleTranslateWidgetLoaded();
                location.reload();
            }
            return;
        }

        currentSelectValue = value;

        if (translated) {
            clearCookie(GOOGLE_TRANSLATE_COOKIE);
            // `setLocale` skips its reload when the locale is unchanged, and the
            // site locale doesn't change while Google translates on top of it.
            // Reload explicitly so the translated DOM is actually reverted,
            // otherwise there is no way back once Google's banner is hidden.
            setLocale(value as (typeof locales)[number], { reload: false });

            // Google also re-applies the translation from a `#googtrans(..)`
            // hash, so drop it instead of doing a plain reload.
            if (location.hash.includes("googtrans")) {
                location.href = location.pathname + location.search;
            } else {
                location.reload();
            }
            return;
        }

        setLocale(value as (typeof locales)[number]);
    }

    const siteLinks = [
        { href: resolve("/quickstart"), label: () => m.nav_quickstart() },
        { href: resolve("/blog"), label: () => m.nav_blog() },
        { href: resolve("/faq"), label: () => m.nav_faqs() },
        { href: resolve("/download"), label: () => m.nav_download() },
        { href: resolve("/compatibility"), label: () => m.nav_compatibility() },
    ];

    const externalLinks = [
        { href: "https://discord.gg/6aGwQzh", label: () => "Discord" },
        { href: "https://github.com/Vita3K", label: () => "GitHub" },
        { href: "https://crowdin.vita3k.org", label: () => m.nav_translate() },
        { href: "https://ko-fi.com/vita3k", label: () => m.nav_donate() },
    ];

    /** A blog post still counts as being in the blog. */
    function isCurrent(href: string) {
        const { pathname } = page.url;

        return pathname === href || pathname.startsWith(`${href}/`);
    }

    let navCollapsed = $state(true);
    function toggleNavbar() {
        navCollapsed = !navCollapsed;
    }

    function collapseNavbar() {
        navCollapsed = true;
    }

    let header: HTMLElement | null = $state(null);
    let toggleButton: HTMLButtonElement | null = $state(null);

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === "Escape" && !navCollapsed) {
            collapseNavbar();
            toggleButton?.focus();
        }
    }

    /** The open menu lies on top of the page, so it closes once the focus moves on to the page. */
    function handleFocusOut(event: FocusEvent) {
        const next = event.relatedTarget;

        if (next instanceof Node && !header?.contains(next)) {
            collapseNavbar();
        }
    }
</script>

<svelte:window onkeydown={handleKeydown} />

<header
    class="site-nav"
    class:site-nav--open={!navCollapsed}
    bind:this={header}
    onfocusout={handleFocusOut}
>
    <nav class="site-wrap site-nav__row">
        <a class="site-nav__logo" href={resolve("/")} onclick={collapseNavbar}>
            <img
                src={logo}
                width="36"
                height="36"
                title={m.footer_logo_by({ name: "Gordon Mackay" })}
                alt={m.nav_home()}
            />
        </a>
        <button
            class="site-nav__toggle"
            type="button"
            aria-controls="navbarResponsive"
            aria-expanded={!navCollapsed}
            aria-label={m.nav_toggle_navigation()}
            bind:this={toggleButton}
            onclick={toggleNavbar}
        >
            <Icon name={navCollapsed ? "menu" : "close"} />
        </button>
        <div class="site-nav__menu" id="navbarResponsive">
            <!-- eslint-disable svelte/no-navigation-without-resolve -->
            <ul class="site-nav__links">
                {#each siteLinks as link (link.href)}
                    <li>
                        <a
                            href={link.href}
                            aria-current={isCurrent(link.href) ? "page" : undefined}
                            onclick={collapseNavbar}>{link.label()}</a
                        >
                    </li>
                {/each}
            </ul>
            <ul class="site-nav__links site-nav__links--out">
                {#each externalLinks as link (link.href)}
                    <li>
                        <a
                            href={link.href}
                            target="_blank"
                            rel="noreferrer"
                            onclick={collapseNavbar}>{link.label()}</a
                        >
                    </li>
                {/each}
            </ul>
            <!-- eslint-enable svelte/no-navigation-without-resolve -->
            <div class="site-nav__lang">
                <select value={currentSelectValue} onchange={handleLocaleSelect}>
                    {#each locales as locale (locale)}
                        <option value={locale}>
                            {m.nav_lang({}, { locale: locale })}
                        </option>
                    {/each}
                    {#if showGoogleTranslateOption}
                        <option value={GOOGLE_TRANSLATE_VALUE}>
                            🌐 {googleTranslateLabel}
                        </option>
                    {/if}
                </select>
                <Icon name="chevron" />
            </div>
            <div id="google_translate_element" class="d-none"></div>
        </div>
    </nav>
</header>
