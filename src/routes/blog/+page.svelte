<script lang="ts">
    import { resolve } from "$app/paths";
    import { reveal } from "#lib/actions/reveal.js";
    import CompositeMeta from "#lib/components/CompositeMeta.svelte";
    import Icon from "#lib/components/Icon.svelte";
    import PageHeader from "#lib/components/PageHeader.svelte";
    import TranslatedHtml from "#lib/components/TranslatedHtml.svelte";
    import { m } from "#lib/paraglide/messages.js";

    let { data } = $props();

    const picture = $derived(data.posts.length ? findPicture(data.posts[0].html.body) : undefined);

    /** The "after" of the first before and after pair in a post, or else its first picture. */
    function findPicture(body: string) {
        const [, comparison = ""] = body.split('class="image-compare"');
        const sources = (html: string) =>
            Array.from(html.matchAll(/<img\b[^>]*?\ssrc="([^"]+)"/g), ([, src]) => src);

        return sources(comparison)[1] ?? sources(body)[0];
    }
</script>

<svelte:head>
    <title>Vita3K - {m.nav_blog()}</title>
</svelte:head>

<CompositeMeta key="title" content="Vita3K - {m.nav_blog()}" />
<CompositeMeta
    key="description"
    content={`Vita3K blog - ${data.posts.length} posts`}
/>

<section class="page-route page blog-page">
    <div class="site-wrap">
        <PageHeader
            title={m.nav_blog()}
            description="Our infrequent progress reports on the state of the emulator."
            descriptionLang="en"
        />

        <ol class="blog-list">
            {#each data.posts as post, index (post.slug)}
                <li use:reveal={index === 0 ? 200 : 0}>
                    <article
                        class="blog-row site-grid"
                        class:blog-row--newest={index === 0}
                        class:blog-row--pictured={index === 0 && picture}
                    >
                        {#if index === 0 && picture}
                            <div class="blog-row__picture">
                                <img src={picture} alt="" />
                            </div>
                        {/if}

                        <div class="blog-row__meta">
                            {#if post.publishedLabel}
                                <time datetime={post.slug.slice(0, 10)} lang="en">{post.publishedLabel}</time>
                            {/if}
                            <span>
                                <TranslatedHtml html={m.blog_written_by({
                                    author: post.meta.author,
                                })} />
                            </span>
                        </div>

                        <div class="blog-row__body">
                            <h2 lang="en">
                                <a href={resolve("/blog/[slug]", { slug: post.slug })}>{post.meta.title}</a>
                            </h2>
                            <p class="blog-row__excerpt" lang="en">{post.excerptText}</p>
                            <p class="blog-row__more" aria-hidden="true">
                                {m.blog_read_more()}
                                <Icon name="arrow-right" />
                            </p>
                        </div>
                    </article>
                </li>
            {/each}
        </ol>
    </div>
</section>
