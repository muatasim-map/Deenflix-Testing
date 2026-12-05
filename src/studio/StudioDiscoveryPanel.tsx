import { useRef, useState } from 'react';
import {
  Ban,
  Download,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import {
  COMMON_LANGUAGE_OPTIONS,
  COMMON_REGION_OPTIONS,
  DISCOVERY_MODE_META,
  exportDiscoverySettingsJson,
  isValidYouTubeChannelId,
  parseChannelInput,
  parseDiscoverySettingsImport,
} from '../lib/discoveryConfig';
import { resolveYouTubeChannelHandle } from '../lib/youtubeDiscoveryClient';
import type { DiscoveryMode } from '../types/catalogue';

const MODES: DiscoveryMode[] = [
  'curated-only',
  'trusted-channels',
  'extended-filtered',
];

export function StudioDiscoveryPanel() {
  const {
    discoverySettings,
    updateDiscoverySettings,
    resetDiscoverySettings,
  } = useCatalogue();

  const [channelInput, setChannelInput] = useState('');
  const [channelLabelInput, setChannelLabelInput] = useState('');
  const [channelNotesInput, setChannelNotesInput] = useState('');
  const [resolvingHandle, setResolvingHandle] = useState(false);

  const [blockedInput, setBlockedInput] = useState('');
  const [keywordInput, setKeywordInput] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement>(null);

  const showFeedback = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4000);
  };

  const handleAddTrustedChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseChannelInput(channelInput);
    if (parsed.kind === 'invalid') {
      showFeedback(
        'err',
        'Enter a valid YouTube Channel ID (starting with UC...), a channel URL, or a @handle.'
      );
      return;
    }

    let channelId = parsed.value;
    let resolvedLabel = channelLabelInput.trim();

    if (parsed.kind === 'handle') {
      setResolvingHandle(true);
      const res = await resolveYouTubeChannelHandle(parsed.value);
      setResolvingHandle(false);
      if (!res.ok || !res.channelId) {
        showFeedback(
          'err',
          res.message || 'Could not resolve @handle; paste the UC... channel ID directly.'
        );
        return;
      }
      channelId = res.channelId;
      if (!resolvedLabel) {
        resolvedLabel = res.label || parsed.value;
      }
    }

    if (discoverySettings.trustedChannels.some((c) => c.channelId === channelId)) {
      showFeedback('err', `Channel ${channelId} is already in your trusted allowlist.`);
      return;
    }

    const next = {
      ...discoverySettings,
      trustedChannels: [
        {
          channelId,
          label: resolvedLabel || channelId,
          enabled: true,
          notes: channelNotesInput.trim() || undefined,
        },
        ...discoverySettings.trustedChannels,
      ],
    };
    updateDiscoverySettings(next);
    setChannelInput('');
    setChannelLabelInput('');
    setChannelNotesInput('');
    showFeedback('ok', `Added ${resolvedLabel || channelId} to Trusted Channels.`);
  };

  const toggleTrustedChannel = (channelId: string) => {
    updateDiscoverySettings({
      ...discoverySettings,
      trustedChannels: discoverySettings.trustedChannels.map((c) =>
        c.channelId === channelId ? { ...c, enabled: !c.enabled } : c
      ),
    });
  };

  const removeTrustedChannel = (channelId: string) => {
    updateDiscoverySettings({
      ...discoverySettings,
      trustedChannels: discoverySettings.trustedChannels.filter(
        (c) => c.channelId !== channelId
      ),
    });
  };

  const handleAddBlockedChannel = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseChannelInput(blockedInput);
    if (parsed.kind !== 'id' || !isValidYouTubeChannelId(parsed.value)) {
      showFeedback(
        'err',
        'Blocked channels require a YouTube Channel ID starting with UC... (or /channel/UC... URL).'
      );
      return;
    }
    if (discoverySettings.blockedChannelIds.includes(parsed.value)) {
      showFeedback('err', `${parsed.value} is already blocked.`);
      return;
    }
    updateDiscoverySettings({
      ...discoverySettings,
      blockedChannelIds: [parsed.value, ...discoverySettings.blockedChannelIds],
    });
    setBlockedInput('');
    showFeedback('ok', `Blocked channel ${parsed.value}.`);
  };

  const removeBlockedChannel = (id: string) => {
    updateDiscoverySettings({
      ...discoverySettings,
      blockedChannelIds: discoverySettings.blockedChannelIds.filter((x) => x !== id),
    });
  };

  const handleAddKeywords = (e: React.FormEvent) => {
    e.preventDefault();
    const terms = keywordInput
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s.length >= 2);
    if (terms.length === 0) {
      showFeedback('err', 'Enter one or more keywords (at least 2 characters each).');
      return;
    }
    const existing = new Set(discoverySettings.excludedKeywords);
    const added = terms.filter((t) => !existing.has(t));
    if (added.length === 0) {
      showFeedback('err', 'Those keywords are already in your excluded list.');
      return;
    }
    updateDiscoverySettings({
      ...discoverySettings,
      excludedKeywords: [...added, ...discoverySettings.excludedKeywords],
    });
    setKeywordInput('');
    showFeedback('ok', `Added ${added.length} excluded keyword(s).`);
  };

  const removeKeyword = (kw: string) => {
    updateDiscoverySettings({
      ...discoverySettings,
      excludedKeywords: discoverySettings.excludedKeywords.filter((k) => k !== kw),
    });
  };

  const handleExportJson = () => {
    const json = exportDiscoverySettingsJson(discoverySettings);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'deenflix-discovery-config.json';
    a.click();
    URL.revokeObjectURL(url);
    showFeedback('ok', 'Exported deenflix-discovery-config.json.');
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseDiscoverySettingsImport(text);
      if (!parsed.valid || !parsed.settings) {
        showFeedback('err', parsed.error || 'Could not import discovery config.');
        return;
      }
      updateDiscoverySettings(parsed.settings);
      showFeedback(
        'ok',
        `Imported ${parsed.settings.trustedChannels.length} trusted channel(s) and ${parsed.settings.excludedKeywords.length} excluded keywords.`
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Export/Import */}
      <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-bold text-[#F5F5F7]">
            YouTube Sources Manager
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA] max-w-2xl">
            Configure trusted Islamic channels, blocked channels, excluded keywords, regional defaults, and discovery search modes. External videos require manual editorial review before entering the curated catalogue.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#2A2A32] border border-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#1F1F24] hover:bg-[#2A2A32] border border-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import JSON</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => {
              resetDiscoverySettings();
              showFeedback('ok', 'Restored starter trusted channels and default discovery rules.');
            }}
            className="min-h-[38px] px-3.5 rounded-lg bg-[#141414] hover:bg-[#222222] border border-[#333333] text-xs font-medium text-[#A1A1AA] hover:text-white inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-lg px-4 py-2.5 text-xs sm:text-sm border ${
            feedback.type === 'ok'
              ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
              : 'bg-[#1D1214] border-[#E50914]/50 text-[#F5F5F7]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Discovery Mode & Regional Defaults */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 space-y-3">
          <h3 className="text-sm font-bold text-[#F5F5F7]">Default Discovery Mode</h3>
          <div className="space-y-2">
            {MODES.map((modeKey) => {
              const active = discoverySettings.defaultMode === modeKey;
              return (
                <button
                  key={modeKey}
                  type="button"
                  aria-pressed={active}
                  onClick={() =>
                    updateDiscoverySettings({
                      ...discoverySettings,
                      defaultMode: modeKey,
                    })
                  }
                  className={`w-full text-left rounded-lg p-3 border transition-colors ${
                    active
                      ? 'bg-white/[0.09] border-white/45 text-white'
                      : 'bg-[#101012] border-[#262626] text-[#D4D4D8] hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold">
                      {DISCOVERY_MODE_META[modeKey].label}
                    </span>
                    {active && (
                      <span className="text-[11px] font-bold text-emerald-400">Active</span>
                    )}
                  </div>
                  <p className="text-xs text-[#A1A1AA] mt-0.5">
                    {DISCOVERY_MODE_META[modeKey].description}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 space-y-4">
          <h3 className="text-sm font-bold text-[#F5F5F7]">
            Regional, Language & Quota Preferences
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="block text-xs text-[#A1A1AA]">Preferred Region</span>
              <select
                value={discoverySettings.regionCode}
                onChange={(e) =>
                  updateDiscoverySettings({
                    ...discoverySettings,
                    regionCode: e.target.value,
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
              >
                {COMMON_REGION_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="block text-xs text-[#A1A1AA]">Relevance Language</span>
              <select
                value={discoverySettings.relevanceLanguage}
                onChange={(e) =>
                  updateDiscoverySettings({
                    ...discoverySettings,
                    relevanceLanguage: e.target.value,
                  })
                }
                className="w-full min-h-[40px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
              >
                {COMMON_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-xs text-[#A1A1AA]">
              Max Results Per Discovery Search ({discoverySettings.maxResults})
            </span>
            <input
              type="range"
              min={6}
              max={24}
              step={2}
              value={discoverySettings.maxResults}
              onChange={(e) =>
                updateDiscoverySettings({
                  ...discoverySettings,
                  maxResults: Number(e.target.value),
                })
              }
              className="w-full accent-[#E50914]"
            />
          </label>
          <p className="text-[11px] text-[#71717A]">
            YouTube Data API calls run strictly server-side with SafeSearch Strict, videoEmbeddable=true, videoSyndicated=true, 15-minute caching, and rate limiting.
          </p>
        </div>
      </div>

      {/* Trusted Channel Allowlist */}
      <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7]">
              Trusted Channel Allowlist ({discoverySettings.trustedChannels.length})
            </h3>
          </div>
          <span className="text-xs text-[#A1A1AA]">
            {discoverySettings.trustedChannels.filter((c) => c.enabled).length} enabled (up to 8 queried per search)
          </span>
        </div>

        <form onSubmit={handleAddTrustedChannel} className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={channelInput}
            onChange={(e) => setChannelInput(e.target.value)}
            placeholder="Channel ID (UC...), /channel/... URL, or @handle"
            aria-label="Channel ID or @handle"
            className="md:col-span-5 min-h-[40px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
          />
          <input
            type="text"
            value={channelLabelInput}
            onChange={(e) => setChannelLabelInput(e.target.value)}
            placeholder="Channel display label (optional for @handle)"
            aria-label="Channel label"
            className="md:col-span-3 min-h-[40px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
          />
          <input
            type="text"
            value={channelNotesInput}
            onChange={(e) => setChannelNotesInput(e.target.value)}
            placeholder="Editorial note (optional)"
            aria-label="Channel notes"
            className="md:col-span-2 min-h-[40px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
          />
          <button
            type="submit"
            disabled={resolvingHandle}
            className="md:col-span-2 min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white disabled:opacity-50 text-[#080808] text-xs font-bold inline-flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{resolvingHandle ? 'Resolving...' : 'Add Channel'}</span>
          </button>
        </form>

        <div className="divide-y divide-[#242424] border border-[#242424] rounded-lg overflow-hidden">
          {discoverySettings.trustedChannels.map((ch) => (
            <div
              key={ch.channelId}
              className="px-4 py-3 bg-[#101012] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-[#F5F5F7]">{ch.label}</span>
                  <code className="text-[11px] font-mono text-[#A1A1AA]">{ch.channelId}</code>
                </div>
                {ch.notes && <p className="text-xs text-[#71717A]">{ch.notes}</p>}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleTrustedChannel(ch.channelId)}
                  aria-pressed={ch.enabled}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                    ch.enabled
                      ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                      : 'bg-[#181818] border-[#333333] text-[#A1A1AA]'
                  }`}
                >
                  {ch.enabled ? 'Enabled' : 'Paused'}
                </button>
                <button
                  type="button"
                  onClick={() => removeTrustedChannel(ch.channelId)}
                  aria-label={`Remove ${ch.label}`}
                  className="min-h-[34px] min-w-[34px] rounded-lg bg-[#181818] hover:bg-[#262626] border border-[#333333] text-[#A1A1AA] hover:text-white inline-flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Blocked Channels & Excluded Keywords */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Ban className="w-4 h-4 text-[#E50914]" aria-hidden="true" />
            <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7]">
              Blocked Channels ({discoverySettings.blockedChannelIds.length})
            </h3>
          </div>

          <form onSubmit={handleAddBlockedChannel} className="flex gap-2">
            <input
              type="text"
              value={blockedInput}
              onChange={(e) => setBlockedInput(e.target.value)}
              placeholder="YouTube Channel ID (UC...) or /channel/ URL"
              aria-label="Block channel ID"
              className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
            />
            <button
              type="submit"
              className="min-h-[38px] px-3.5 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7]"
            >
              Block
            </button>
          </form>

          {discoverySettings.blockedChannelIds.length === 0 ? (
            <p className="text-xs text-[#71717A]">No blocked channels configured.</p>
          ) : (
            <ul className="space-y-1.5">
              {discoverySettings.blockedChannelIds.map((id) => (
                <li
                  key={id}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#101012] border border-[#242424] text-xs"
                >
                  <code className="font-mono text-[#E4E4E7]">{id}</code>
                  <button
                    type="button"
                    onClick={() => removeBlockedChannel(id)}
                    aria-label={`Unblock ${id}`}
                    className="text-[#A1A1AA] hover:text-white"
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-xl border border-[#262626] bg-[#141414] p-5 space-y-4">
          <h3 className="text-sm sm:text-base font-bold text-[#F5F5F7]">
            Excluded Keywords ({discoverySettings.excludedKeywords.length})
          </h3>

          <form onSubmit={handleAddKeywords} className="flex gap-2">
            <input
              type="text"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              placeholder="Comma-separated terms (e.g. reaction, gossip)"
              aria-label="Add excluded keywords"
              className="flex-1 min-h-[38px] px-3 rounded-lg bg-[#101012] border border-[#333333] text-xs sm:text-sm text-[#F5F5F7]"
            />
            <button
              type="submit"
              className="min-h-[38px] px-3.5 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7]"
            >
              Exclude
            </button>
          </form>

          <div className="flex flex-wrap gap-2">
            {discoverySettings.excludedKeywords.map((kw) => (
              <button
                key={kw}
                type="button"
                onClick={() => removeKeyword(kw)}
                aria-label={`Remove excluded keyword ${kw}`}
                className="min-h-[30px] px-2.5 rounded-[4px] bg-[#101012] hover:bg-[#1E1E24] border border-[#2D2D32] text-xs text-[#D4D4D8] inline-flex items-center gap-1.5"
              >
                <span>{kw}</span>
                <span className="text-[#71717A]" aria-hidden="true">×</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
