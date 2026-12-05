import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import {
  buildTitleRouteSlug,
  createDefaultArtworkSlot,
  getPrimaryKnownVideoId,
  isSourcePlayableInPublic,
} from '../lib/catalogueAdapter';
import { parseEditorEpisodeList } from '../lib/importExport';
import { parseYouTubeUrl } from '../lib/youtube';
import type {
  AdvisoryValue,
  EditorialStatus,
  EpisodeRecord,
  NormalizedCatalogue,
  RightsStatus,
  SeasonRecord,
  SourceRecord,
  TitleRecord,
  VerificationStatus,
} from '../types/catalogue';
import { StudioArtworkSlotEditor } from './StudioArtworkPanel';

interface StudioTitleEditorProps {
  title: TitleRecord;
  catalogue: NormalizedCatalogue;
  initialTab?: 'details' | 'sources' | 'artwork';
  onSave: (updatedTitle: TitleRecord, updatedSources: SourceRecord[]) => Promise<void>;
  onClose: () => void;
}

const EDITORIAL_STATUSES: EditorialStatus[] = [
  'Review required',
  'Approved',
  'On hold',
  'Archived',
];
const VERIFICATION_STATUSES: VerificationStatus[] = [
  'Not tested',
  'Verified',
  'Failed',
  'Restricted',
];
const RIGHTS_STATUSES: RightsStatus[] = [
  'Not verified',
  'Verified',
  'Restricted',
  'Rejected',
];
const ADVISORY_OPTIONS: AdvisoryValue[] = [
  'Unknown',
  'Unverified',
  'None',
  'Present',
  'Not applicable',
  'Reviewed — Permissible',
  'Reviewed — Caution',
];

export function StudioTitleEditor({
  title,
  catalogue,
  initialTab = 'details',
  onSave,
  onClose,
}: StudioTitleEditorProps) {
  const { getArtworkFallbackVideoId } = useCatalogue();
  const [tab, setTab] = useState<'details' | 'sources' | 'artwork'>(initialTab);
  const [draft, setDraft] = useState<TitleRecord>(() => structuredClone(title));
  const [sources, setSources] = useState<SourceRecord[]>(() =>
    structuredClone(catalogue.sources.filter((s) => s.contentId === title.contentId))
  );
  const [aliasesText, setAliasesText] = useState(title.aliases.join(', '));
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);

  // Add source helper
  const [newSourceUrl, setNewSourceUrl] = useState('');
  const [newSourceLang, setNewSourceLang] = useState('English');
  const [newSourceError, setNewSourceError] = useState<string | null>(null);

  // Episode bulk CSV/JSON import helper
  const [epImportSeason, setEpImportSeason] = useState<number>(1);
  const [epImportText, setEpImportText] = useState('');
  const [epImportErrors, setEpImportErrors] = useState<string[]>([]);

  const categories = useMemo(
    () => catalogue.taxonomy.filter((t) => t.type === 'Browse category'),
    [catalogue.taxonomy]
  );
  const genres = useMemo(
    () => catalogue.taxonomy.filter((t) => t.type === 'Genre'),
    [catalogue.taxonomy]
  );
  const collections = useMemo(
    () => catalogue.taxonomy.filter((t) => t.type === 'Collection'),
    [catalogue.taxonomy]
  );

  const fallbackVideoId = useMemo(
    () => getPrimaryKnownVideoId(draft, sources) || getArtworkFallbackVideoId(draft),
    [draft, sources, getArtworkFallbackVideoId]
  );

  const handleSave = async () => {
    setSaving(true);
    setSaveMessage(null);
    try {
      const cleanedAliases = aliasesText
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean);

      const finalTitle: TitleRecord = {
        ...draft,
        slug: buildTitleRouteSlug(draft.displayTitle, draft.contentId),
        aliases: cleanedAliases,
        sourceIds: sources.map((s) => s.sourceId),
      };

      const otherSources = catalogue.sources.filter(
        (s) => s.contentId !== draft.contentId
      );
      await onSave(finalTitle, [...otherSources, ...sources]);
      setSaveMessage('Saved to local browser draft (not published live).');
    } finally {
      setSaving(false);
    }
  };

  const handleAddSource = () => {
    setNewSourceError(null);
    const parsed = parseYouTubeUrl(newSourceUrl);
    if (!parsed.valid) {
      setNewSourceError(parsed.error ?? 'Invalid YouTube URL.');
      return;
    }

    // Warn if video ID already exists in another title
    if (parsed.videoId) {
      const dupOther = catalogue.sources.find(
        (s) => s.videoId === parsed.videoId && s.contentId !== draft.contentId
      );
      if (dupOther) {
        setNewSourceError(
          `Warning: Video ID "${parsed.videoId}" is already linked to ${dupOther.contentId}. Added anyway — verify whether intentional.`
        );
      }
    }

    const nextIdx = sources.length + 1;
    const newRec: SourceRecord = {
      sourceId: `${draft.contentId}-SRC-${nextIdx}`,
      contentId: draft.contentId,
      originalCategory: draft.browseCategory,
      creatorTitle: draft.displayTitle,
      sourceDetail: newSourceLang,
      languageRecorded: newSourceLang,
      audioLanguage: newSourceLang,
      subtitleLanguages: [],
      youtubeUrl: parsed.normalizedUrl,
      referenceType: parsed.referenceType,
      videoId: parsed.videoId,
      playlistId: parsed.playlistId,
      linkOrigin: 'Studio editor',
      fileLine: '',
      earlierDuplicateLine: '',
      originalNotes: 'Added manually in Local Studio',
      approvalStatus: 'Review required',
      embeddingStatus: 'Not tested',
      rightsStatus: 'Not verified',
      availabilityStatus: parsed.referenceType === 'Direct video' ? 'Unknown' : 'Unavailable',
      durationMinutes: null,
      variantLabel: newSourceLang,
    };

    setSources((prev) => [...prev, newRec]);
    setNewSourceUrl('');
  };

  const updateSource = (sourceId: string, patch: Partial<SourceRecord>) => {
    setSources((prev) =>
      prev.map((s) => {
        if (s.sourceId !== sourceId) return s;
        const merged = { ...s, ...patch };
        if (patch.youtubeUrl !== undefined) {
          const parsed = parseYouTubeUrl(patch.youtubeUrl);
          if (parsed.valid) {
            merged.referenceType = parsed.referenceType;
            merged.videoId = parsed.videoId;
            merged.playlistId = parsed.playlistId;
          }
        }
        return merged;
      })
    );
  };

  const addSeason = () => {
    const nextNum =
      draft.seasons.reduce((max, s) => Math.max(max, s.seasonNumber), 0) + 1;
    const nextSeason: SeasonRecord = {
      seasonNumber: nextNum,
      label: `Season ${nextNum}`,
      episodes: [],
    };
    setDraft((prev) => ({
      ...prev,
      isSeries: true,
      seasons: [...prev.seasons, nextSeason],
    }));
  };

  const addEpisodeToSeason = (seasonNumber: number) => {
    setDraft((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) => {
        if (s.seasonNumber !== seasonNumber) return s;
        const nextEpNum = s.episodes.length + 1;
        const newEp: EpisodeRecord = {
          episodeId: `S${seasonNumber}E${nextEpNum}-${Date.now().toString(36)}`,
          seasonNumber,
          episodeNumber: nextEpNum,
          title: `Episode ${nextEpNum}`,
          youtubeUrl: '',
          videoId: '',
          audioLanguage: prev.audioLanguages[0] || 'Unknown',
          subtitleLanguages: [],
          durationMinutes: null,
          approvalStatus: 'Review required',
          embeddingStatus: 'Not tested',
          rightsStatus: 'Not verified',
          availabilityStatus: 'Unknown',
          artwork: createDefaultArtworkSlot(),
        };
        return { ...s, episodes: [...s.episodes, newEp] };
      }),
    }));
  };

  const updateEpisode = (
    seasonNumber: number,
    episodeId: string,
    patch: Partial<EpisodeRecord>
  ) => {
    setDraft((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) => {
        if (s.seasonNumber !== seasonNumber) return s;
        return {
          ...s,
          episodes: s.episodes.map((ep) => {
            if (ep.episodeId !== episodeId) return ep;
            const merged = { ...ep, ...patch };
            if (patch.youtubeUrl !== undefined) {
              const parsed = parseYouTubeUrl(patch.youtubeUrl);
              if (parsed.valid && parsed.referenceType === 'Direct video') {
                merged.videoId = parsed.videoId;
              }
            }
            return merged;
          }),
        };
      }),
    }));
  };

  const moveEpisode = (seasonNumber: number, index: number, dir: -1 | 1) => {
    setDraft((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) => {
        if (s.seasonNumber !== seasonNumber) return s;
        const nextIndex = index + dir;
        if (nextIndex < 0 || nextIndex >= s.episodes.length) return s;
        const arr = [...s.episodes];
        const [item] = arr.splice(index, 1);
        arr.splice(nextIndex, 0, item);
        return {
          ...s,
          episodes: arr.map((e, i) => ({ ...e, episodeNumber: i + 1 })),
        };
      }),
    }));
  };

  const removeEpisode = (seasonNumber: number, episodeId: string) => {
    setDraft((prev) => ({
      ...prev,
      seasons: prev.seasons.map((s) => {
        if (s.seasonNumber !== seasonNumber) return s;
        return {
          ...s,
          episodes: s.episodes
            .filter((e) => e.episodeId !== episodeId)
            .map((e, i) => ({ ...e, episodeNumber: i + 1 })),
        };
      }),
    }));
  };

  const handleBulkEpisodeImport = () => {
    const { episodes, errors } = parseEditorEpisodeList(
      epImportText,
      epImportSeason,
      draft.audioLanguages[0] || 'Unknown'
    );
    setEpImportErrors(errors);
    if (episodes.length === 0) return;

    setDraft((prev) => {
      const hasSeason = prev.seasons.some((s) => s.seasonNumber === epImportSeason);
      const nextSeasons = hasSeason
        ? prev.seasons.map((s) =>
            s.seasonNumber === epImportSeason
              ? {
                  ...s,
                  episodes: [...s.episodes, ...episodes].map((e, idx) => ({
                    ...e,
                    episodeNumber: idx + 1,
                  })),
                }
              : s
          )
        : [
            ...prev.seasons,
            {
              seasonNumber: epImportSeason,
              label: `Season ${epImportSeason}`,
              episodes,
            },
          ];
      return { ...prev, isSeries: true, seasons: nextSeasons };
    });
    setEpImportText('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="studio-editor-title"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-6 overflow-y-auto"
    >
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#141414] border border-[#333333] rounded-xl flex flex-col overflow-hidden shadow-2xl">
        {/* Top Bar */}
        <div className="px-5 py-4 border-b border-[#262626] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono-tabular text-[#A1A1AA]">
              {draft.contentId} · {draft.editorialStatus}
            </p>
            <h2
              id="studio-editor-title"
              dir="auto"
              className="text-lg font-bold text-[#F5F5F7] truncate"
            >
              {draft.displayTitle || 'Untitled Record'}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Save className="w-4 h-4" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Save Draft'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close title editor"
              className="min-h-[40px] min-w-[40px] rounded-lg bg-[#262626] hover:bg-[#333333] text-[#F5F5F7] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {saveMessage && (
          <div className="px-5 py-2 bg-[#162218] border-b border-emerald-700/40 text-xs text-emerald-300 flex items-center gap-2 shrink-0">
            <Check className="w-4 h-4 shrink-0" />
            <span>{saveMessage}</span>
          </div>
        )}

        {/* Tabs */}
        <div className="px-5 border-b border-[#262626] flex items-center gap-2 shrink-0">
          {(
            [
              { id: 'details', label: 'Details, Advisories & Approval' },
              { id: 'sources', label: `Sources & Episodes (${sources.length})` },
              { id: 'artwork', label: 'Artwork (4 Slots)' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[44px] px-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#E50914] text-[#F5F5F7]'
                  : 'border-transparent text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {tab === 'details' && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Editorial Display Title
                  </span>
                  <input
                    type="text"
                    dir="auto"
                    value={draft.displayTitle}
                    onChange={(e) =>
                      setDraft({ ...draft, displayTitle: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Original / Creator Title
                  </span>
                  <input
                    type="text"
                    dir="auto"
                    value={draft.originalTitle}
                    onChange={(e) =>
                      setDraft({ ...draft, originalTitle: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Browse Category
                  </span>
                  <select
                    value={draft.browseCategory}
                    onChange={(e) =>
                      setDraft({ ...draft, browseCategory: e.target.value })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.label}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Provider / Speaker / Channel Name
                  </span>
                  <input
                    type="text"
                    value={draft.providerName}
                    onChange={(e) =>
                      setDraft({ ...draft, providerName: e.target.value })
                    }
                    placeholder="Optional factual attribution"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Recorded Language
                  </span>
                  <input
                    type="text"
                    value={draft.languageRecorded}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        languageRecorded: e.target.value,
                        audioLanguages: [e.target.value || 'Unknown'],
                      })
                    }
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Duration in Minutes (leave blank if unknown)
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={draft.durationMinutes ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.trim();
                      setDraft({
                        ...draft,
                        durationMinutes: val ? Math.max(1, Number(val)) : null,
                      });
                    }}
                    placeholder="Unknown"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Explicit Search Aliases / Transliterations (comma-separated)
                  </span>
                  <input
                    type="text"
                    dir="auto"
                    value={aliasesText}
                    onChange={(e) => setAliasesText(e.target.value)}
                    placeholder="e.g., Yousuf, Joseph, يوسف"
                    className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>

                <label className="block md:col-span-2">
                  <span className="text-xs font-medium text-[#A1A1AA] block mb-1">
                    Factual Synopsis (optional — leave blank rather than inventing details)
                  </span>
                  <textarea
                    rows={3}
                    dir="auto"
                    value={draft.synopsis}
                    onChange={(e) => setDraft({ ...draft, synopsis: e.target.value })}
                    className="w-full p-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                  />
                </label>
              </div>

              {/* Editorial Status & Publication Gate */}
              <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#F5F5F7]">
                  Editorial Approval (Title-Level)
                </h3>
                <p className="text-xs text-[#A1A1AA]">
                  Approving a title does NOT automatically approve its sources or episodes. Each playable video must also be individually approved with Verified embedding and rights in the Sources tab.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block">
                    <span className="text-xs text-[#A1A1AA] block mb-1">Editorial Status</span>
                    <select
                      value={draft.editorialStatus}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          editorialStatus: e.target.value as EditorialStatus,
                          archived: e.target.value === 'Archived',
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                    >
                      {EDITORIAL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs text-[#A1A1AA] block mb-1">Embedding Check</span>
                    <select
                      value={draft.embeddingStatus}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          embeddingStatus: e.target.value as VerificationStatus,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                    >
                      {VERIFICATION_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block">
                    <span className="text-xs text-[#A1A1AA] block mb-1">Rights Verification</span>
                    <select
                      value={draft.rightsStatus}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          rightsStatus: e.target.value as RightsStatus,
                        })
                      }
                      className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
                    >
                      {RIGHTS_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>

              {/* Religious Advisories */}
              <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-3">
                <h3 className="text-sm font-bold text-[#F5F5F7]">
                  Religious Content Advisories
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    [
                      ['music', 'Music / Instruments'],
                      ['prophetDepiction', 'Prophet Depiction'],
                      ['sahabahDepiction', 'Sahabah Depiction'],
                      ['contentMaturity', 'Content Maturity'],
                    ] as const
                  ).map(([field, label]) => (
                    <label key={field} className="block">
                      <span className="text-xs text-[#A1A1AA] block mb-1">{label}</span>
                      <select
                        value={draft.advisories[field]}
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            advisories: {
                              ...draft.advisories,
                              [field]: e.target.value as AdvisoryValue,
                            },
                          })
                        }
                        className="w-full min-h-[40px] px-2.5 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                      >
                        {ADVISORY_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              {/* Genres & Collections */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#F5F5F7]">Genres</h3>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {genres.map((g) => {
                      const checked = draft.genres.includes(g.label);
                      return (
                        <label
                          key={g.id}
                          className="flex items-center gap-2 text-xs text-[#D4D4D8] cursor-pointer py-0.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const nextLabels = checked
                                ? draft.genres.filter((x) => x !== g.label)
                                : [...draft.genres, g.label];
                              const nextIds = checked
                                ? draft.genreIds.filter((x) => x !== g.id)
                                : [...draft.genreIds, g.id];
                              setDraft({ ...draft, genres: nextLabels, genreIds: nextIds });
                            }}
                            className="accent-[#E50914]"
                          />
                          <span>{g.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-2.5">
                  <h3 className="text-sm font-bold text-[#F5F5F7]">Collections</h3>
                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {collections.map((c) => {
                      const checked = draft.collections.includes(c.label);
                      return (
                        <label
                          key={c.id}
                          className="flex items-center gap-2 text-xs text-[#D4D4D8] cursor-pointer py-0.5"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const nextLabels = checked
                                ? draft.collections.filter((x) => x !== c.label)
                                : [...draft.collections, c.label];
                              const nextIds = checked
                                ? draft.collectionIds.filter((x) => x !== c.id)
                                : [...draft.collectionIds, c.id];
                              setDraft({
                                ...draft,
                                collections: nextLabels,
                                collectionIds: nextIds,
                              });
                            }}
                            className="accent-[#E50914]"
                          />
                          <span>{c.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Archive / Unarchive */}
              <div className="pt-2 border-t border-[#262626] flex items-center justify-between gap-3">
                <p className="text-xs text-[#A1A1AA]">
                  Archived titles are hidden from public exports while preserving original provenance.
                </p>
                {!confirmArchive ? (
                  <button
                    type="button"
                    onClick={() => setConfirmArchive(true)}
                    className="min-h-[40px] px-3.5 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-xs font-semibold text-[#F5F5F7]"
                  >
                    {draft.archived ? 'Restore from Archive' : 'Archive Title'}
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setDraft({
                          ...draft,
                          archived: !draft.archived,
                          editorialStatus: !draft.archived ? 'Archived' : 'Review required',
                        });
                        setConfirmArchive(false);
                      }}
                      className="min-h-[36px] px-3 rounded-lg bg-[#E50914] text-white text-xs font-semibold"
                    >
                      Confirm {draft.archived ? 'Restore' : 'Archive'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmArchive(false)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#262626] text-[#F5F5F7] text-xs"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </>
          )}

          {tab === 'sources' && (
            <div className="space-y-6">
              {/* Linked YouTube Sources */}
              <section className="space-y-3">
                <h3 className="text-sm font-bold text-[#F5F5F7]">
                  YouTube Source Records & Language Variants
                </h3>

                {sources.map((src) => {
                  const publiclyPlayable = isSourcePlayableInPublic(draft, src);
                  return (
                    <div
                      key={src.sourceId}
                      className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono-tabular text-[#A1A1AA]">
                            {src.sourceId}
                          </span>
                          <span className="font-semibold text-[#F5F5F7]">
                            {src.referenceType}
                          </span>
                          {src.videoId && (
                            <span className="font-mono-tabular text-[#A1A1AA]">
                              ID: {src.videoId}
                            </span>
                          )}
                          {publiclyPlayable ? (
                            <span className="text-emerald-400 font-semibold">
                              · Publicly playable
                            </span>
                          ) : (
                            <span className="text-amber-300 font-medium">
                              · Not publicly playable
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSources((prev) =>
                              prev.filter((x) => x.sourceId !== src.sourceId)
                            )
                          }
                          aria-label={`Remove source ${src.sourceId}`}
                          className="text-xs text-[#A1A1AA] hover:text-[#E50914] inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block">
                          <span className="text-[11px] text-[#A1A1AA] block mb-1">
                            YouTube URL (Direct video, Playlist, Channel, or Search)
                          </span>
                          <input
                            type="url"
                            value={src.youtubeUrl}
                            onChange={(e) =>
                              updateSource(src.sourceId, { youtubeUrl: e.target.value })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                          />
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-[#A1A1AA] block mb-1">
                            Variant / Audio Language Label
                          </span>
                          <input
                            type="text"
                            value={src.variantLabel ?? src.audioLanguage}
                            onChange={(e) =>
                              updateSource(src.sourceId, {
                                variantLabel: e.target.value,
                                audioLanguage: e.target.value,
                              })
                            }
                            className="w-full min-h-[38px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                          />
                        </label>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="block">
                          <span className="text-[11px] text-[#A1A1AA] block mb-1">
                            Per-Video Approval
                          </span>
                          <select
                            value={src.approvalStatus}
                            onChange={(e) =>
                              updateSource(src.sourceId, {
                                approvalStatus: e.target.value as EditorialStatus,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                          >
                            {EDITORIAL_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-[#A1A1AA] block mb-1">
                            Embedding Status
                          </span>
                          <select
                            value={src.embeddingStatus}
                            onChange={(e) =>
                              updateSource(src.sourceId, {
                                embeddingStatus: e.target.value as VerificationStatus,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                          >
                            {VERIFICATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="block">
                          <span className="text-[11px] text-[#A1A1AA] block mb-1">
                            Rights Status
                          </span>
                          <select
                            value={src.rightsStatus}
                            onChange={(e) =>
                              updateSource(src.sourceId, {
                                rightsStatus: e.target.value as RightsStatus,
                              })
                            }
                            className="w-full min-h-[38px] px-2.5 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                          >
                            {RIGHTS_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {st}
                              </option>
                            ))}
                          </select>
                        </label>
                      </div>
                    </div>
                  );
                })}

                {/* Add New Source */}
                <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-3">
                  <p className="text-xs font-semibold text-[#F5F5F7]">
                    Add YouTube Video or Playlist Reference
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="url"
                      value={newSourceUrl}
                      onChange={(e) => setNewSourceUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... or playlist URL"
                      className="sm:col-span-7 min-h-[40px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                    />
                    <input
                      type="text"
                      value={newSourceLang}
                      onChange={(e) => setNewSourceLang(e.target.value)}
                      placeholder="Language / Variant"
                      className="sm:col-span-3 min-h-[40px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                    />
                    <button
                      type="button"
                      onClick={handleAddSource}
                      className="sm:col-span-2 min-h-[40px] px-3 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center justify-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                  {newSourceError && (
                    <p className="text-xs text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{newSourceError}</span>
                    </p>
                  )}
                </div>
              </section>

              {/* Seasons & Episodes (Manual Playlist Expansion) */}
              <section className="space-y-4 pt-4 border-t border-[#262626]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[#F5F5F7]">
                      Seasons & Ordered Episodes
                    </h3>
                    <p className="text-xs text-[#A1A1AA]">
                      Automatic playlist scraping is deliberately disabled in this frontend-only build. Add verified episodes manually or paste an editor-supplied CSV/JSON episode list below.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={addSeason}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Season
                  </button>
                </div>

                {draft.seasons.map((season) => (
                  <div
                    key={season.seasonNumber}
                    className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        type="text"
                        value={season.label}
                        onChange={(e) =>
                          setDraft((prev) => ({
                            ...prev,
                            seasons: prev.seasons.map((s) =>
                              s.seasonNumber === season.seasonNumber
                                ? { ...s, label: e.target.value }
                                : s
                            ),
                          }))
                        }
                        aria-label={`Season ${season.seasonNumber} label`}
                        className="min-h-[36px] px-2.5 rounded-md bg-[#080808] border border-[#333333] text-sm font-semibold text-[#F5F5F7]"
                      />
                      <button
                        type="button"
                        onClick={() => addEpisodeToSeason(season.seasonNumber)}
                        className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add Episode
                      </button>
                    </div>

                    <div className="space-y-2.5">
                      {season.episodes.map((ep, idx) => (
                        <div
                          key={ep.episodeId}
                          className="rounded-lg bg-[#141414] border border-[#262626] p-3 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-mono-tabular text-[#A1A1AA]">
                              Episode {ep.episodeNumber}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveEpisode(season.seasonNumber, idx, -1)}
                                aria-label="Move episode up"
                                className="min-h-[32px] min-w-[32px] rounded bg-[#262626] disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === season.episodes.length - 1}
                                onClick={() => moveEpisode(season.seasonNumber, idx, 1)}
                                aria-label="Move episode down"
                                className="min-h-[32px] min-w-[32px] rounded bg-[#262626] disabled:opacity-30 flex items-center justify-center"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  removeEpisode(season.seasonNumber, ep.episodeId)
                                }
                                aria-label="Remove episode"
                                className="min-h-[32px] min-w-[32px] rounded bg-[#262626] hover:text-[#E50914] flex items-center justify-center"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <input
                              type="text"
                              dir="auto"
                              value={ep.title}
                              onChange={(e) =>
                                updateEpisode(season.seasonNumber, ep.episodeId, {
                                  title: e.target.value,
                                })
                              }
                              placeholder="Episode display title"
                              className="min-h-[36px] px-2.5 rounded bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                            />
                            <input
                              type="url"
                              value={ep.youtubeUrl}
                              onChange={(e) =>
                                updateEpisode(season.seasonNumber, ep.episodeId, {
                                  youtubeUrl: e.target.value,
                                })
                              }
                              placeholder="https://www.youtube.com/watch?v=..."
                              className="min-h-[36px] px-2.5 rounded bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                            />
                            <div className="grid grid-cols-3 gap-1.5">
                              <select
                                value={ep.approvalStatus}
                                aria-label="Episode approval"
                                onChange={(e) =>
                                  updateEpisode(season.seasonNumber, ep.episodeId, {
                                    approvalStatus: e.target.value as EditorialStatus,
                                  })
                                }
                                className="min-h-[36px] px-1.5 rounded bg-[#080808] border border-[#333333] text-[11px] text-[#F5F5F7]"
                              >
                                {EDITORIAL_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={ep.embeddingStatus}
                                aria-label="Episode embedding"
                                onChange={(e) =>
                                  updateEpisode(season.seasonNumber, ep.episodeId, {
                                    embeddingStatus: e.target.value as VerificationStatus,
                                  })
                                }
                                className="min-h-[36px] px-1.5 rounded bg-[#080808] border border-[#333333] text-[11px] text-[#F5F5F7]"
                              >
                                {VERIFICATION_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={ep.rightsStatus}
                                aria-label="Episode rights"
                                onChange={(e) =>
                                  updateEpisode(season.seasonNumber, ep.episodeId, {
                                    rightsStatus: e.target.value as RightsStatus,
                                  })
                                }
                                className="min-h-[36px] px-1.5 rounded bg-[#080808] border border-[#333333] text-[11px] text-[#F5F5F7]"
                              >
                                {RIGHTS_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}

                {/* Bulk CSV/JSON Episode List Importer */}
                <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-[#F5F5F7]">
                      Import Editor-Supplied Episode List (CSV or JSON)
                    </p>
                    <label className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA]">
                      <span>Season #</span>
                      <input
                        type="number"
                        min={1}
                        value={epImportSeason}
                        onChange={(e) => setEpImportSeason(Math.max(1, Number(e.target.value)))}
                        className="w-16 min-h-[32px] px-2 rounded bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                      />
                    </label>
                  </div>
                  <textarea
                    rows={3}
                    value={epImportText}
                    onChange={(e) => setEpImportText(e.target.value)}
                    placeholder="1, Episode One, https://www.youtube.com/watch?v=Ue029tcgC6M, 42"
                    className="w-full p-2.5 rounded-lg bg-[#080808] border border-[#333333] text-xs font-mono-tabular text-[#F5F5F7]"
                  />
                  {epImportErrors.length > 0 && (
                    <ul className="text-xs text-[#E50914] space-y-0.5">
                      {epImportErrors.map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  )}
                  <button
                    type="button"
                    onClick={handleBulkEpisodeImport}
                    className="min-h-[38px] px-4 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7]"
                  >
                    Parse & Add Episodes (as Review required)
                  </button>
                </div>
              </section>
            </div>
          )}

          {tab === 'artwork' && (
            <div className="space-y-5">
              <StudioArtworkSlotEditor
                contentId={draft.contentId}
                titleLabel={draft.displayTitle}
                slot="thumbnail"
                slotLabel="Landscape Thumbnail (16:9)"
                recommendedSize="1280×720"
                value={draft.artwork.thumbnail}
                fallbackVideoId={fallbackVideoId}
                onChange={(next) =>
                  setDraft({ ...draft, artwork: { ...draft.artwork, thumbnail: next } })
                }
              />

              <StudioArtworkSlotEditor
                contentId={draft.contentId}
                titleLabel={draft.displayTitle}
                slot="poster"
                slotLabel="Portrait Poster (2:3)"
                recommendedSize="600×900"
                value={draft.artwork.poster}
                fallbackVideoId={fallbackVideoId}
                onChange={(next) =>
                  setDraft({ ...draft, artwork: { ...draft.artwork, poster: next } })
                }
              />

              <StudioArtworkSlotEditor
                contentId={draft.contentId}
                titleLabel={draft.displayTitle}
                slot="backdrop"
                slotLabel="Hero Backdrop (16:9)"
                recommendedSize="1920×1080"
                value={draft.artwork.backdrop}
                fallbackVideoId={fallbackVideoId}
                onChange={(next) =>
                  setDraft({ ...draft, artwork: { ...draft.artwork, backdrop: next } })
                }
              />

              {draft.seasons.flatMap((s) => s.episodes).length > 0 && (
                <div className="space-y-4 pt-3 border-t border-[#262626]">
                  <h3 className="text-sm font-bold text-[#F5F5F7]">
                    Episode Thumbnails (16:9)
                  </h3>
                  {draft.seasons.map((season) =>
                    season.episodes.map((ep) => (
                      <StudioArtworkSlotEditor
                        key={ep.episodeId}
                        contentId={draft.contentId}
                        titleLabel={`${draft.displayTitle} — S${season.seasonNumber}E${ep.episodeNumber}: ${ep.title}`}
                        slot="episode"
                        episodeId={ep.episodeId}
                        slotLabel={`S${season.seasonNumber} E${ep.episodeNumber} Thumbnail`}
                        recommendedSize="640×360"
                        value={ep.artwork}
                        fallbackVideoId={ep.videoId || null}
                        onChange={(next) =>
                          updateEpisode(season.seasonNumber, ep.episodeId, {
                            artwork: next,
                          })
                        }
                      />
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
