import { getAllPosts } from '#lib/posts.js';

/** How many posts the home page lists before it hands over to the blog. */
const LATEST_POSTS = 2;

export async function load() {
    const posts = await getAllPosts();

    return {
        // Only what the list shows: the posts' bodies would travel with the page otherwise.
        posts: posts.slice(0, LATEST_POSTS).map(({ slug, meta, publishedLabel }) => ({
            slug,
            title: meta.title,
            author: meta.author,
            date: slug.slice(0, 10),
            publishedLabel,
        })),
    };
}
