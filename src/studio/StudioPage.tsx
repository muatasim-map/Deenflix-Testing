import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Compass,
  Edit3,
  Film,
  FolderArchive,
  Image as ImageIcon,
  LayoutTemplate,
  Plus,
  Search,
} from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { BrandLogo } from '../components/BrandLogo';
import { useCatalogue } from '../context/CatalogueContext';
import {
  buildTitleRouteSlug,
  createDefaultArtworkSlot,
  detectDuplicates,
  isTitlePubliclyEligible,
} from '../lib/catalogueAdapter';
import { usePageMeta } from '../lib/seo';
import type {
  EditorialStatus,
  ReferenceType,
  SourceRecord,
  TitleRecord,
} from '../types/catalogue';
import { StudioDiscoveryPanel } from './StudioDiscoveryPanel';
import { StudioHomepagePanel } from './StudioHomepagePanel';
import { StudioImportExportPanel } from './StudioImportExportPanel';
import { StudioTitleEditor } from './StudioTitleEditor';

export default function StudioPage() {
  usePageMeta('Deenflix Studio (Local Editor)');
  const {
    studioCatalogue,
    studioHomepage,
    studioSavedAt,
    getArtworkFallbackVideoId,
    getSecondaryArtworkVideoId,
    updateStudioState,
  } = useCatalogue();

  const [section, setSection] = useState<'catalogue' | 'homepage' | 'discovery' | 'import-export'>(
    'catalogue'
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [refFilter, setRefFilter] = useState<string>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [artworkFilter, setArtworkFilter] = useState<string>('all');
  const [editingTitle, setEditingTitle] = useState<TitleRecord | null>(null);
  const [editorInitialTab, setEditorInitialTab] = useState<'details' | 'sources' | 'artwork'>('details');
  const [showDuplicates, setShowDuplicates] = useState(false);

  const duplicates = useMemo(
    () => (studioCatalogue ? detectDuplicates(studioCatalogue) : []),
    [studioCatalogue]
  );

  const categories = useMemo(
    () =>
      studioCatalogue?.taxonomy.filter((t) => t.type === 'Browse category') ?? [],
    [studioCatalogue]
  );

  const filteredTitles = useMemo(() => {
    if (!studioCatalogue) return [];
    const q = search.trim().toLowerCase();
    return studioCatalogue.titles.filter((t) => {
      if (statusFilter !== 'all' && t.editorialStatus !== statusFilter) return false;
      if (refFilter !== 'all' && t.referenceType !== refFilter) return false;
      if (categoryFilter !== 'all' && t.browseCategory !== categoryFilter) return false;
      if (artworkFilter !== 'all') {
        const hasCustom =
          t.artwork.thumbnail.mode === 'uploaded' ||
          t.artwork.thumbnail.mode === 'external' ||
          t.artwork.poster.mode === 'uploaded' ||
          t.artwork.poster.mode === 'external' ||
          t.artwork.backdrop.mode === 'uploaded' ||
          t.artwork.backdrop.mode === 'external';
        const hasYoutube = Boolean(getArtworkFallbackVideoId(t));
        if (artworkFilter === 'custom' && !hasCustom) return false;
        if (artworkFilter === 'has-image' && !hasCustom && !hasYoutube) return false;
        if (artworkFilter === 'needs-art' && (hasCustom || hasYoutube)) return false;
      }
      if (q) {
        const hay = `${t.contentId} ${t.displayTitle} ${t.originalTitle} ${t.browseCategory} ${t.languageRecorded} ${t.genres.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [studioCatalogue, search, statusFilter, refFilter, categoryFilter, artworkFilter, getArtworkFallbackVideoId]);

  if (!studioCatalogue || !studioHomepage) {
    return (
      <div className="min-h-screen bg-[#080808] text-[#F5F5F7] flex items-center justify-center p-6">
        <p className="text-sm text-[#A1A1AA]">Loading Deenflix Studio workspace...</p>
      </div>
    );
  }

  const approvedCount = studioCatalogue.titles.filter((t) =>
    isTitlePubliclyEligible(t, studioCatalogue.sources)
  ).length;
  const directVideoCount = studioCatalogue.sources.filter(
    (s) => s.referenceType === 'Direct video'
  ).length;

  const createNewTitle = () => {
    const id = `CUSTOM-${String(studioCatalogue.titles.length + 1).padStart(3, '0')}`;
    const blank: TitleRecord = {
      contentId: id,
      displayTitle: 'New Title',
      originalTitle: 'New Title',
      slug: buildTitleRouteSlug('New Title', id),
      browseCategory: categories[0]?.label ?? 'Series',
      format: 'Feature film',
      productionStyle: 'Live action',
      isSeries: false,
      genreIds: [],
      genres: [],
      collectionIds: [],
      collections: [],
      sourcingCategories: 'Local Studio',
      languageRecorded: 'English',
      audioLanguages: ['English'],
      subtitleLanguages: [],
      sourceDetail: '',
      bestSourceReference: '',
      referenceType: 'Missing',
      sourceIds: [],
      providerName: '',
      synopsis: '',
      aliases: [],
      durationMinutes: null,
      editorialStatus: 'Review required',
      embeddingStatus: 'Not tested',
      rightsStatus: 'Not verified',
      episodeInventoryStatus: 'Pending',
      artworkStatus: 'Pending',
      subtitlesStatus: 'Pending',
      advisories: {
        music: 'Unknown',
        prophetDepiction: 'Unknown',
        sahabahDepiction: 'Unknown',
        contentMaturity: 'Unverified',
      },
      artwork: {
        thumbnail: createDefaultArtworkSlot(),
        poster: createDefaultArtworkSlot(),
        backdrop: createDefaultArtworkSlot(),
      },
      seasons: [],
      archived: false,
      provenance: {
        importedFromSchema: 2,
        originalEditorialStatus: 'Review required',
        originalReferenceType: 'Missing',
      },
    };
    setEditingTitle(blank);
  };

  const handleSaveTitle = async (
    updatedTitle: TitleRecord,
    updatedSources: SourceRecord[]
  ) => {
    const exists = studioCatalogue.titles.some(
      (t) => t.contentId === updatedTitle.contentId
    );
    const nextTitles = exists
      ? studioCatalogue.titles.map((t) =>
          t.contentId === updatedTitle.contentId ? updatedTitle : t
        )
      : [updatedTitle, ...studioCatalogue.titles];

    await updateStudioState({
      ...studioCatalogue,
      titles: nextTitles,
      sources: updatedSources,
      counts: {
        ...studioCatalogue.counts,
        titles: nextTitles.length,
        sources: updatedSources.length,
      },
    });
    setEditingTitle(updatedTitle);
  };

  const getArtworkSummary = (t: TitleRecord): string => {
    const customSlots: string[] = [];
    if (t.artwork.thumbnail.mode === 'uploaded' || t.artwork.thumbnail.mode === 'external')
      customSlots.push('Thumb');
    if (t.artwork.poster.mode === 'uploaded' || t.artwork.poster.mode === 'external')
      customSlots.push('Poster');
    if (t.artwork.backdrop.mode === 'uploaded' || t.artwork.backdrop.mode === 'external')
      customSlots.push('Backdrop');
    if (customSlots.length > 0) return `Custom (${customSlots.join(', ')})`;
    return t.referenceType === 'Direct video' ? 'YouTube default' : 'Placeholder';
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#F5F5F7]">
      {/* Studio Top Bar — practical dark-neutral workspace */}
      <header className="sticky top-0 z-30 bg-[#111111] border-b border-[#262626] px-4 sm:px-6 lg:px-10 py-3">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4">
            <Link to="/" aria-label="Return to Public Site">
              <BrandLogo />
            </Link>
            <span className="text-[#333333]" aria-hidden="true">/</span>
            <div>
              <h1 className="text-sm sm:text-base font-bold text-[#F5F5F7] leading-tight">
                Local Studio
              </h1>
              <p className="text-[11px] text-[#A1A1AA]">
                Edits save locally and update your Home page immediately · Export Deployment ZIP to publish
                {studioSavedAt ? ` · Saved ${new Date(studioSavedAt).toLocaleTimeString()}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/"
              className="min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-10 py-6 space-y-6">
        {/* Summary Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div className="rounded-lg bg-[#141414] border border-[#262626] p-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Catalogue Titles</p>
            <p className="text-xl font-bold font-mono-tabular">{studioCatalogue.titles.length}</p>
          </div>
          <div className="rounded-lg bg-[#141414] border border-[#262626] p-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Source Records</p>
            <p className="text-xl font-bold font-mono-tabular">{studioCatalogue.sources.length}</p>
          </div>
          <div className="rounded-lg bg-[#141414] border border-[#262626] p-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Direct Video Links</p>
            <p className="text-xl font-bold font-mono-tabular">{directVideoCount}</p>
          </div>
          <div className="rounded-lg bg-[#141414] border border-[#262626] p-3.5">
            <p className="text-[11px] text-[#A1A1AA]">Publicly Approved</p>
            <p className="text-xl font-bold font-mono-tabular text-emerald-400">
              {approvedCount}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowDuplicates((s) => !s)}
            className="rounded-lg bg-[#141414] hover:bg-[#1C1C1C] border border-[#262626] p-3.5 text-left"
          >
            <p className="text-[11px] text-[#A1A1AA]">Duplicate Warnings</p>
            <p className="text-xl font-bold font-mono-tabular text-amber-300">
              {duplicates.length}
            </p>
          </button>
        </div>

        {showDuplicates && duplicates.length > 0 && (
          <div className="rounded-xl bg-[#1A1610] border border-amber-500/40 p-4 space-y-2">
            <p className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4" />
              <span>Detected Duplicate & Relationship Notices</span>
            </p>
            <ul className="text-xs text-[#E4E4E7] space-y-1 list-disc list-inside">
              {duplicates.map((d, i) => (
                <li key={i}>{d.message}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Section Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-[#262626] pb-3">
          {(
            [
              { id: 'catalogue', label: 'Catalogue & Approvals', icon: Film },
              { id: 'homepage', label: 'Homepage & Ramadan', icon: LayoutTemplate },
              { id: 'discovery', label: 'YouTube Sources', icon: Compass },
              { id: 'import-export', label: 'Import, Backup & ZIP Export', icon: FolderArchive },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSection(id)}
              className={`min-h-[42px] px-4 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
                section === id
                  ? 'bg-[#F5F5F7] text-[#080808]'
                  : 'bg-[#141414] text-[#D4D4D8] hover:bg-[#222222] border border-[#262626]'
              }`}
            >
              <Icon className="w-4 h-4" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {section === 'catalogue' && (
          <div className="space-y-4">
            {/* Table Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="relative flex-1 min-w-[220px] max-w-md">
                  <Search
                    className="w-4 h-4 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter by ID, title, genre, language..."
                    className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#141414] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
                  />
                </div>

                <select
                  aria-label="Filter by editorial status"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#141414] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="all">All statuses</option>
                  {(['Review required', 'Approved', 'On hold', 'Archived'] as EditorialStatus[]).map(
                    (st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    )
                  )}
                </select>

                <select
                  aria-label="Filter by source reference type"
                  value={refFilter}
                  onChange={(e) => setRefFilter(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#141414] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="all">All source types</option>
                  {(['Direct video', 'Playlist', 'Channel', 'Search', 'Missing'] as ReferenceType[]).map(
                    (rt) => (
                      <option key={rt} value={rt}>
                        {rt}
                      </option>
                    )
                  )}
                </select>

                <select
                  aria-label="Filter by browse category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#141414] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="all">All categories</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.label}>
                      {c.label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by artwork status"
                  value={artworkFilter}
                  onChange={(e) => setArtworkFilter(e.target.value)}
                  className="min-h-[40px] px-3 rounded-lg bg-[#141414] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="all">All artwork</option>
                  <option value="has-image">Has thumbnail / image</option>
                  <option value="needs-art">Needs custom artwork</option>
                  <option value="custom">Custom uploaded / URL</option>
                </select>
              </div>

              <button
                type="button"
                onClick={createNewTitle}
                className="min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Title</span>
              </button>
            </div>

            <p className="text-xs text-[#A1A1AA] tabular-nums">
              Showing {filteredTitles.length} of {studioCatalogue.titles.length} catalogue titles
            </p>

            {/* High-density Editorial Table */}
            <div className="rounded-xl border border-[#262626] bg-[#141414] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#262626] text-[11px] uppercase tracking-wider text-[#A1A1AA] bg-[#101010]">
                    <th className="py-3 px-4 font-semibold">ID / Title</th>
                    <th className="py-3 px-3 font-semibold">Category</th>
                    <th className="py-3 px-3 font-semibold">Source Type</th>
                    <th className="py-3 px-3 font-semibold">Editorial Status</th>
                    <th className="py-3 px-3 font-semibold">Public Playable</th>
                    <th className="py-3 px-3 font-semibold">Artwork</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222222]">
                  {filteredTitles.map((t) => {
                    const playable = isTitlePubliclyEligible(t, studioCatalogue.sources);
                    const vid = getArtworkFallbackVideoId(t);
                    const secVid = getSecondaryArtworkVideoId(t);
                    return (
                      <tr key={t.contentId} className="hover:bg-[#1A1A1A] transition-colors">
                        <td className="py-2.5 px-4 max-w-[320px]">
                          <div className="flex items-center gap-3">
                            <div className="w-20 shrink-0 rounded overflow-hidden border border-[#262626] bg-[#080808]">
                              <ArtworkImage
                                slot="thumbnail"
                                title={t.displayTitle}
                                config={t.artwork.thumbnail}
                                fallbackVideoId={vid}
                                secondaryFallbackVideoId={secVid}
                                alt=""
                              />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[11px] font-mono-tabular text-[#71717A]">
                                {t.contentId}
                              </p>
                              <p dir="auto" className="font-semibold text-[#F5F5F7] truncate">
                                {t.displayTitle}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#D4D4D8] whitespace-nowrap">
                          {t.browseCategory}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#D4D4D8] whitespace-nowrap">
                          {t.referenceType}
                        </td>
                        <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                          <span
                            className={
                              t.editorialStatus === 'Approved'
                                ? 'text-emerald-400 font-semibold'
                                : t.editorialStatus === 'On hold'
                                ? 'text-[#E50914] font-semibold'
                                : 'text-amber-300 font-medium'
                            }
                          >
                            {t.editorialStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                          {playable ? (
                            <span className="text-emerald-400 font-semibold">Yes (Approved)</span>
                          ) : (
                            <span className="text-[#A1A1AA]">No</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-[#A1A1AA] whitespace-nowrap">
                          {getArtworkSummary(t)}
                        </td>
                        <td className="py-2.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditorInitialTab('artwork');
                                setEditingTitle(t);
                              }}
                              className="min-h-[36px] px-2.5 rounded-lg bg-[#1C1C1C] hover:bg-[#2A2A2A] border border-[#333333] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5"
                            >
                              <ImageIcon className="w-3.5 h-3.5 text-[#E50914]" aria-hidden="true" />
                              <span>Artwork</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditorInitialTab('details');
                                setEditingTitle(t);
                              }}
                              className="min-h-[36px] px-3 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {section === 'homepage' && (
          <StudioHomepagePanel
            catalogue={studioCatalogue}
            homepage={studioHomepage}
            onSave={async (nextHome) => updateStudioState(studioCatalogue, nextHome)}
          />
        )}

        {section === 'discovery' && <StudioDiscoveryPanel />}

        {section === 'import-export' && (
          <StudioImportExportPanel
            catalogue={studioCatalogue}
            homepage={studioHomepage}
            onCommitImport={async (nextCat) => updateStudioState(nextCat, studioHomepage)}
            onRestoreBackup={async (nextCat, nextHome) =>
              updateStudioState(nextCat, nextHome)
            }
          />
        )}
      </div>

      {editingTitle && (
        <StudioTitleEditor
          key={`${editingTitle.contentId}-${editorInitialTab}`}
          title={editingTitle}
          catalogue={studioCatalogue}
          initialTab={editorInitialTab}
          onSave={handleSaveTitle}
          onClose={() => setEditingTitle(null)}
        />
      )}
    </div>
  );
}
