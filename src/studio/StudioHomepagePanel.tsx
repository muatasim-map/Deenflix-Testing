import { useState } from 'react';
import { ArrowDown, ArrowUp, Check, RotateCcw, Save } from 'lucide-react';
import { createDefaultHomepageConfig } from '../lib/catalogueAdapter';
import type { HomepageConfig, NormalizedCatalogue, RailLayout } from '../types/catalogue';

interface StudioHomepagePanelProps {
  catalogue: NormalizedCatalogue;
  homepage: HomepageConfig;
  onSave: (nextHomepage: HomepageConfig) => Promise<void>;
}

export function StudioHomepagePanel({
  catalogue,
  homepage,
  onSave,
}: StudioHomepagePanelProps) {
  const [draft, setDraft] = useState<HomepageConfig>(() => structuredClone(homepage));
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const nonArchivedTitles = catalogue.titles.filter((t) => !t.archived);

  const handleSave = async () => {
    await onSave(draft);
    setSavedMsg('Homepage & Ramadan configuration saved to local browser draft.');
    window.setTimeout(() => setSavedMsg(null), 3500);
  };

  const handleReset = () => {
    setDraft(createDefaultHomepageConfig(catalogue));
  };

  const moveCollection = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.collections.length) return;
    const arr = [...draft.collections];
    const [item] = arr.splice(idx, 1);
    arr.splice(nextIdx, 0, item);
    setDraft({ ...draft, collections: arr });
  };

  const toggleCollectionEnabled = (idx: number) => {
    setDraft({
      ...draft,
      collections: draft.collections.map((c, i) =>
        i === idx ? { ...c, enabled: !c.enabled } : c
      ),
    });
  };

  const changeCollectionLayout = (idx: number, layout: RailLayout) => {
    setDraft({
      ...draft,
      collections: draft.collections.map((c, i) => (i === idx ? { ...c, layout } : c)),
    });
  };

  const updateRamadanDay = (day: number, contentId: string) => {
    setDraft({
      ...draft,
      ramadan: {
        ...draft.ramadan,
        thirtyDaySlots: draft.ramadan.thirtyDaySlots.map((slot) =>
          slot.day === day ? { ...slot, contentId: contentId || null } : slot
        ),
      },
    });
  };

  const toggleRamadanListMember = (
    field: 'lastTenNightsTitleIds' | 'eidTitleIds',
    contentId: string
  ) => {
    const current = draft.ramadan[field];
    const next = current.includes(contentId)
      ? current.filter((id) => id !== contentId)
      : [...current, contentId];
    setDraft({
      ...draft,
      ramadan: { ...draft.ramadan, [field]: next },
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#F5F5F7]">
            Homepage Hero, Collections & Ramadan Curation
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Empty collections are automatically hidden in Public mode. Local changes only affect live visitors after export and redeploy.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="min-h-[40px] px-3.5 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Default Order
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            className="min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            Save Homepage Draft
          </button>
        </div>
      </div>

      {savedMsg && (
        <div className="rounded-lg bg-[#162218] border border-emerald-700/40 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}

      {/* Featured Static Hero */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#F5F5F7]">
            Static Featured Hero (No Autoplay)
          </h3>
          <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F7] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.hero.enabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, enabled: e.target.checked },
                })
              }
              className="accent-[#E50914]"
            />
            <span>Hero enabled</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="block">
            <span className="text-xs text-[#A1A1AA] block mb-1">Featured Title</span>
            <select
              value={draft.hero.featuredContentId ?? ''}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: {
                    ...draft.hero,
                    featuredContentId: e.target.value || null,
                  },
                })
              }
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
            >
              <option value="">Auto-select first eligible title</option>
              {nonArchivedTitles.map((t) => (
                <option key={t.contentId} value={t.contentId}>
                  {t.contentId} — {t.displayTitle} ({t.editorialStatus})
                </option>
              ))}
            </select>
          </label>

          <label className="block">
            <span className="text-xs text-[#A1A1AA] block mb-1">
              Optional Custom Hero Headline
            </span>
            <input
              type="text"
              dir="auto"
              value={draft.hero.customHeadline}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, customHeadline: e.target.value },
                })
              }
              placeholder="Leave blank to use title display name"
              className="w-full min-h-[42px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
            />
          </label>

          <label className="block md:col-span-2">
            <span className="text-xs text-[#A1A1AA] block mb-1">
              Optional Custom Hero Synopsis
            </span>
            <textarea
              rows={2}
              dir="auto"
              value={draft.hero.customSynopsis}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  hero: { ...draft.hero, customSynopsis: e.target.value },
                })
              }
              placeholder="Short factual editorial line for the featured banner"
              className="w-full p-3 rounded-lg bg-[#080808] border border-[#333333] text-sm text-[#F5F5F7]"
            />
          </label>
        </div>
      </section>

      {/* Ordered 20 Core Collections */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-3">
        <h3 className="text-sm font-bold text-[#F5F5F7]">
          Curated Collection Rails ({draft.collections.length})
        </h3>
        <div className="divide-y divide-[#222222] border-y border-[#222222]">
          {draft.collections.map((col, idx) => (
            <div
              key={col.collectionId}
              className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono-tabular text-xs text-[#71717A] w-6">
                  {idx + 1}.
                </span>
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={col.enabled}
                    onChange={() => toggleCollectionEnabled(idx)}
                    className="accent-[#E50914]"
                  />
                  <span
                    className={`font-medium ${
                      col.enabled ? 'text-[#F5F5F7]' : 'text-[#71717A] line-through'
                    }`}
                  >
                    {col.label}
                  </span>
                </label>
                <span className="text-xs text-[#71717A] tabular-nums">
                  ({col.titleIds.length} mapped)
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <select
                  aria-label={`${col.label} card layout`}
                  value={col.layout}
                  onChange={(e) =>
                    changeCollectionLayout(idx, e.target.value as RailLayout)
                  }
                  className="min-h-[34px] px-2.5 rounded bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="landscape">Landscape (16:9)</option>
                  <option value="portrait">Portrait (2:3)</option>
                </select>

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveCollection(idx, -1)}
                  aria-label={`Move ${col.label} up`}
                  className="min-h-[34px] min-w-[34px] rounded bg-[#262626] hover:bg-[#333333] disabled:opacity-30 flex items-center justify-center"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === draft.collections.length - 1}
                  onClick={() => moveCollection(idx, 1)}
                  aria-label={`Move ${col.label} down`}
                  className="min-h-[34px] min-w-[34px] rounded bg-[#262626] hover:bg-[#333333] disabled:opacity-30 flex items-center justify-center"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Ramadan Editorial Collections (MP-08) */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#F5F5F7]">
              Ramadan Seasonal Collections (Optional Editorial Config)
            </h3>
            <p className="text-xs text-[#A1A1AA]">
              Manually assign existing titles to the 30-Day Watchlist, Last Ten Nights, and Eid rows. No lunar calendar dates or prayer-time APIs are guessed.
            </p>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-[#F5F5F7] cursor-pointer">
            <input
              type="checkbox"
              checked={draft.ramadan.enabled}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  ramadan: { ...draft.ramadan, enabled: e.target.checked },
                })
              }
              className="accent-[#E50914]"
            />
            <span>Seasonal rows enabled</span>
          </label>
        </div>

        {/* 30-Day Watchlist */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#D4D4D8]">
              30-Day Ramadan Watchlist
            </h4>
            <label className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA]">
              <input
                type="checkbox"
                checked={draft.ramadan.thirtyDayEnabled}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    ramadan: { ...draft.ramadan, thirtyDayEnabled: e.target.checked },
                  })
                }
                className="accent-[#E50914]"
              />
              <span>Show when populated</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
            {draft.ramadan.thirtyDaySlots.map((slot) => (
              <label
                key={slot.day}
                className="flex items-center gap-2 bg-[#0F0F0F] border border-[#262626] rounded-lg px-2.5 py-2"
              >
                <span className="text-xs font-mono-tabular text-[#A1A1AA] w-12 shrink-0">
                  Day {slot.day}
                </span>
                <select
                  value={slot.contentId ?? ''}
                  onChange={(e) => updateRamadanDay(slot.day, e.target.value)}
                  className="flex-1 min-w-0 min-h-[34px] px-2 rounded bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
                >
                  <option value="">Unassigned</option>
                  {nonArchivedTitles.map((t) => (
                    <option key={t.contentId} value={t.contentId}>
                      {t.displayTitle} ({t.contentId})
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </div>
        </div>

        {/* Last Ten Nights & Eid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#262626]">
          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#D4D4D8]">
              Last Ten Nights ({draft.ramadan.lastTenNightsTitleIds.length} selected)
            </h4>
            <div className="max-h-48 overflow-y-auto rounded-lg bg-[#0F0F0F] border border-[#262626] p-3 space-y-1.5">
              {nonArchivedTitles.map((t) => (
                <label
                  key={t.contentId}
                  className="flex items-center gap-2 text-xs text-[#D4D4D8] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={draft.ramadan.lastTenNightsTitleIds.includes(t.contentId)}
                    onChange={() =>
                      toggleRamadanListMember('lastTenNightsTitleIds', t.contentId)
                    }
                    className="accent-[#E50914]"
                  />
                  <span className="truncate">
                    {t.displayTitle}{' '}
                    <span className="text-[#71717A] font-mono-tabular">
                      ({t.contentId})
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#D4D4D8]">
              Eid Selections ({draft.ramadan.eidTitleIds.length} selected)
            </h4>
            <div className="max-h-48 overflow-y-auto rounded-lg bg-[#0F0F0F] border border-[#262626] p-3 space-y-1.5">
              {nonArchivedTitles.map((t) => (
                <label
                  key={t.contentId}
                  className="flex items-center gap-2 text-xs text-[#D4D4D8] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={draft.ramadan.eidTitleIds.includes(t.contentId)}
                    onChange={() => toggleRamadanListMember('eidTitleIds', t.contentId)}
                    className="accent-[#E50914]"
                  />
                  <span className="truncate">
                    {t.displayTitle}{' '}
                    <span className="text-[#71717A] font-mono-tabular">
                      ({t.contentId})
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
