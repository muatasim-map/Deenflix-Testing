import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

interface TitlePreviewContextValue {
  previewTitleId: string | null;
  openPreview: (contentId: string) => void;
  closePreview: () => void;
  /** Single active ambient preview slot key ('hero' | 'card:<contentId>') so at most one stream plays at a time */
  activeAmbientKey: string | null;
  claimAmbientPreview: (key: string) => void;
  releaseAmbientPreview: (key: string) => void;
}

const TitlePreviewContext = createContext<TitlePreviewContextValue | null>(null);

export function TitlePreviewProvider({ children }: { children: React.ReactNode }) {
  const [previewTitleId, setPreviewTitleId] = useState<string | null>(null);
  const [activeAmbientKey, setActiveAmbientKey] = useState<string | null>(null);

  const openPreview = useCallback((contentId: string) => {
    setActiveAmbientKey(null);
    setPreviewTitleId(contentId);
  }, []);

  const closePreview = useCallback(() => {
    setPreviewTitleId(null);
  }, []);

  const claimAmbientPreview = useCallback((key: string) => {
    setActiveAmbientKey(key);
  }, []);

  const releaseAmbientPreview = useCallback((key: string) => {
    setActiveAmbientKey((prev) => (prev === key ? null : prev));
  }, []);

  // Stop any background preview playback if the browser tab becomes hidden
  useEffect(() => {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        setActiveAmbientKey(null);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => document.removeEventListener('visibilitychange', onVisibilityChange);
  }, []);

  return (
    <TitlePreviewContext.Provider
      value={{
        previewTitleId,
        openPreview,
        closePreview,
        activeAmbientKey,
        claimAmbientPreview,
        releaseAmbientPreview,
      }}
    >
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
