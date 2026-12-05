import { useEffect } from 'react';

const DEFAULT_TITLE = 'Deenflix — Meaningful Islamic Streaming';
const DEFAULT_DESCRIPTION =
  'Meaningful Islamic entertainment, documentaries, seerah, history, and educational streaming curated for calm, purposeful viewing.';

export function usePageMeta(title?: string, description?: string) {
  useEffect(() => {
    const resolvedTitle = title ? `${title} · Deenflix` : DEFAULT_TITLE;
    const resolvedDesc = description?.trim() || DEFAULT_DESCRIPTION;
    document.title = resolvedTitle;

    const metaDesc = document.querySelector<HTMLMetaElement>('meta[name="description"]');
    if (metaDesc) {
      metaDesc.content = resolvedDesc;
    }
    const ogTitle = document.querySelector<HTMLMetaElement>('meta[property="og:title"]');
    if (ogTitle) {
      ogTitle.content = resolvedTitle;
    }
    const ogDesc = document.querySelector<HTMLMetaElement>('meta[property="og:description"]');
    if (ogDesc) {
      ogDesc.content = resolvedDesc;
    }
  }, [title, description]);
}
