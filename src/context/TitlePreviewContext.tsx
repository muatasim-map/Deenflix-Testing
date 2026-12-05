import React, { createContext, useCallback, useContext, useState } from 'react';

interface TitlePreviewContextValue {
  previewTitleId: string | null;
  openPreview: (contentId: string) => void;
  closePreview: () => void;
}

const TitlePreviewContext = createContext<TitlePreviewContextValue | null>(null);

export function TitlePreviewProvider({ children }: { children: React.ReactNode }) {
  const [previewTitleId, setPreviewTitleId] = useState<string | null>(null);

  const openPreview = useCallback((contentId: string) => {
    setPreviewTitleId(contentId);
  }, []);

  const closePreview = useCallback(() => {
    setPreviewTitleId(null);
  }, []);

  return (
    <TitlePreviewContext.Provider value={{ previewTitleId, openPreview, closePreview }}>
      {children}
    </TitlePreviewContext.Provider>
  );
}

export function useTitlePreview(): TitlePreviewContextValue {
  const ctx = useContext(TitlePreviewContext);
  if (!ctx) {
    throw new Error('useTitlePreview must be used inside a TitlePreviewProvider.');
  }
  return ctx;
}
