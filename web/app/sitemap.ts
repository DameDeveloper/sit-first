import type { MetadataRoute } from 'next';
import { DATA } from '@/lib/data';
import { SITE } from '@/lib/meta';

export const dynamic = 'force-static';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['/', '/mattress', ...DATA.questions.map(({ slug }) => `/q/${slug}`)];
  return paths.map((path) => ({ url: SITE + path, lastModified: DATA.weekTo }));
}
