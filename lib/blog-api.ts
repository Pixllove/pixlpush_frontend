import { callBackend } from '@/lib/auth/server';

export type BlogContentBlock =
  | { type: 'text'; text: string }
  | { type: 'image'; url: string; alt?: string; caption?: string };

export type BlogTranslation = {
  title: string;
  description: string;
  content: BlogContentBlock[];
};

export type PublishedBlog = {
  id: string;
  slug: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  category?: string | null;
  readTime?: string | null;
  content: BlogContentBlock[];
  translations?: { de?: BlogTranslation };
  publishedAt?: string | null;
};

type BlogListResponse = { items?: unknown } | unknown[];

/** null means the API failed; [] means it responded successfully with no published posts. */
export async function getPublishedBlogs(): Promise<PublishedBlog[] | null> {
  const response = await callBackend<BlogListResponse>('/blogs');
  if (!response.ok) return null;
  const data = unwrapData<BlogListResponse>(response.body);
  const items = Array.isArray(data) ? data : data && typeof data === 'object' ? data.items : undefined;
  if (!Array.isArray(items)) return null;
  return items.filter(isPublishedBlog).map((blog) => ({
    ...blog,
    description: blog.description || blog.content.find((block) => block.type === 'text')?.text.slice(0, 180) || '',
  }));
}

/** undefined means the slug is not published; null means the API could not be reached. */
export async function getPublishedBlog(slug: string): Promise<PublishedBlog | null | undefined> {
  const response = await callBackend<PublishedBlog>(`/blogs/${encodeURIComponent(slug)}`);
  if (response.status === 404) return undefined;
  if (!response.ok) return null;
  const blog = unwrapData<PublishedBlog>(response.body);
  return isPublishedBlog(blog) ? blog : null;
}

function unwrapData<T>(body: unknown): T | undefined {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return undefined;
  return 'data' in body ? (body as { data?: T }).data : body as T;
}

function isPublishedBlog(value: unknown): value is PublishedBlog {
  if (!value || typeof value !== 'object') return false;
  const blog = value as Partial<PublishedBlog>;
  return typeof blog.id === 'string'
    && typeof blog.slug === 'string'
    && typeof blog.title === 'string'
    && typeof blog.description === 'string'
    && typeof blog.thumbnailUrl === 'string'
    && Array.isArray(blog.content)
    && blog.content.every((block) => isBlogContentBlock(block))
    && (blog.translations === undefined || isBlogTranslations(blog.translations));
}

function isBlogTranslations(value: unknown): value is NonNullable<PublishedBlog['translations']> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const german = (value as { de?: unknown }).de;
  if (german === undefined) return true;
  if (!german || typeof german !== 'object' || Array.isArray(german)) return false;
  const translation = german as Partial<BlogTranslation>;
  return typeof translation.title === 'string'
    && typeof translation.description === 'string'
    && Array.isArray(translation.content)
    && translation.content.every(isBlogContentBlock);
}

function isBlogContentBlock(value: unknown): value is BlogContentBlock {
  if (!value || typeof value !== 'object') return false;
  const block = value as Partial<BlogContentBlock>;
  if (block.type === 'text') return typeof block.text === 'string';
  if (block.type === 'image') return typeof block.url === 'string'
    && (block.alt === undefined || typeof block.alt === 'string')
    && (block.caption === undefined || typeof block.caption === 'string');
  return false;
}
