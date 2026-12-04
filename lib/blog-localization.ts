import type { PublishedBlog } from '@/lib/blog-api';

/** Return the saved German version when it exists; otherwise keep the English source. */
export function localizeBlog(blog: PublishedBlog, language: string): PublishedBlog {
  const german = language === 'de' ? blog.translations?.de : undefined;
  return german ? { ...blog, ...german } : blog;
}
