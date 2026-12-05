import React, { useState } from 'react';
import { Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { useCatalogue } from '../context/CatalogueContext';
import {
  deleteArtworkAsset,
  processAndOptimizeArtworkFile,
} from '../lib/artworkDb';
import { createDefaultArtworkSlot } from '../lib/catalogueAdapter';
import { isSafeExternalImageUrl } from '../lib/artworkResolver';
import type { ArtworkSlotConfig, ArtworkSlotKey } from '../types/catalogue';

interface StudioArtworkSlotEditorProps {
  contentId: string;
  titleLabel: string;
  slot: ArtworkSlotKey;
  episodeId?: string;
  slotLabel: string;
  recommendedSize: string;
  value: ArtworkSlotConfig;
  fallbackVideoId: string | null;
  onChange: (next: ArtworkSlotConfig) => void;
}

export function StudioArtworkSlotEditor({
  contentId,
  titleLabel,
  slot,
  episodeId,
  slotLabel,
  recommendedSize,
  value,
  fallbackVideoId,
  onChange,
}: StudioArtworkSlotEditorProps) {
  const { refreshArtworkUrls } = useCatalogue();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const asset = await processAndOptimizeArtworkFile(
        file,
        contentId,
        slot,
        episodeId,
        value.attributionNote
      );
      await refreshArtworkUrls();
      onChange({
        ...value,
        mode: 'uploaded',
        uploadedAssetId: asset.assetId,
        exportedPath: `/assets/artwork/${asset.fileName}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Artwork upload failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (value.uploadedAssetId) {
      try {
        await deleteArtworkAsset(value.uploadedAssetId);
        await refreshArtworkUrls();
      } catch {
        // ignore
      }
    }
    setError(null);
    onChange(createDefaultArtworkSlot());
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  };

  const isCustomFrameable = value.mode === 'uploaded' || value.mode === 'external';

  return (
    <div className="rounded-xl bg-[#0F0F0F] border border-[#262626] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-[#F5F5F7]">{slotLabel}</h3>
          <p className="text-xs text-[#A1A1AA]">
            Recommended: {recommendedSize} · JPG, PNG, or WebP up to 5 MB
          </p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="min-h-[36px] px-3 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-xs font-medium text-[#F5F5F7] inline-flex items-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          Reset
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
        {/* Live Preview */}
        <div className={slot === 'poster' ? 'md:col-span-4 max-w-[200px]' : 'md:col-span-5'}>
          <div className="rounded-md overflow-hidden border border-[#262626]">
            <ArtworkImage
              slot={slot}
              title={titleLabel}
              config={value}
              fallbackVideoId={fallbackVideoId}
              alt={`${titleLabel} ${slotLabel} preview`}
            />
          </div>
          <p className="mt-1.5 text-[11px] text-[#A1A1AA]">
            Active source mode: <span className="text-[#F5F5F7] font-medium">{value.mode}</span>
          </p>
        </div>

        {/* Controls */}
        <div className={slot === 'poster' ? 'md:col-span-8 space-y-3' : 'md:col-span-7 space-y-3'}>
          <div className="flex flex-wrap gap-2" role="group" aria-label={`${slotLabel} mode`}>
            {(
              [
                { id: 'default', label: 'Default (YouTube / Fallback)' },
                { id: 'uploaded', label: 'Custom Upload' },
                { id: 'external', label: 'External HTTPS URL' },
                { id: 'fallback', label: 'Branded Placeholder' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={value.mode === opt.id}
                onClick={() => onChange({ ...value, mode: opt.id })}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors ${
                  value.mode === opt.id
                    ? 'bg-[#F5F5F7] text-[#080808] border-[#F5F5F7]'
                    : 'bg-[#1A1A1A] text-[#F5F5F7] border-[#333333] hover:bg-[#262626]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Drag & Drop / File Picker */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`rounded-lg border border-dashed p-3.5 text-center transition-colors ${
              dragOver
                ? 'border-[#F5F5F7] bg-[#1F1F1F]'
                : 'border-[#333333] bg-[#141414]'
            }`}
          >
            <label className="cursor-pointer inline-flex flex-col items-center gap-1.5">
              <Upload className="w-4 h-4 text-[#A1A1AA]" aria-hidden="true" />
              <span className="text-xs font-medium text-[#F5F5F7]">
                {busy
                  ? 'Validating & optimizing image...'
                  : 'Drop an image here or click to upload'}
              </span>
              <span className="text-[11px] text-[#71717A]">
                Stored in local IndexedDB and exported as an optimized WebP/PNG file
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={busy}
                onChange={(e) => void handleFile(e.target.files?.[0])}
                className="sr-only"
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs text-[#E50914] font-medium">
              {error}
            </p>
          )}

          {/* External URL input */}
          <label className="block">
            <span className="text-xs font-medium text-[#A1A1AA] flex items-center gap-1.5 mb-1">
              <ImageIcon className="w-3.5 h-3.5" aria-hidden="true" />
              External HTTPS Artwork URL (optional)
            </span>
            <input
              type="url"
              value={value.externalUrl ?? ''}
              onChange={(e) => {
                const url = e.target.value;
                onChange({
                  ...value,
                  externalUrl: url,
                  mode: url.trim() ? 'external' : value.mode,
                });
              }}
              placeholder="https://example.com/artwork.webp"
              className="w-full min-h-[40px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
            />
            {value.externalUrl && !isSafeExternalImageUrl(value.externalUrl) && (
              <span className="text-[11px] text-amber-400 mt-1 block">
                Use an https:// URL or relative /assets/ path.
              </span>
            )}
          </label>

          {/* Focal point & zoom crop controls (custom authorized artwork only) */}
          {isCustomFrameable && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              <label className="block">
                <span className="text-[11px] text-[#A1A1AA] flex justify-between">
                  <span>Focal X</span>
                  <span className="tabular-nums">{value.focalX}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={value.focalX}
                  onChange={(e) =>
                    onChange({ ...value, focalX: Number(e.target.value) })
                  }
                  className="w-full accent-[#E50914]"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#A1A1AA] flex justify-between">
                  <span>Focal Y</span>
                  <span className="tabular-nums">{value.focalY}%</span>
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={value.focalY}
                  onChange={(e) =>
                    onChange({ ...value, focalY: Number(e.target.value) })
                  }
                  className="w-full accent-[#E50914]"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-[#A1A1AA] flex justify-between">
                  <span>Crop Zoom</span>
                  <span className="tabular-nums">{value.zoom.toFixed(2)}×</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={2}
                  step={0.05}
                  value={value.zoom}
                  onChange={(e) =>
                    onChange({ ...value, zoom: Number(e.target.value) })
                  }
                  className="w-full accent-[#E50914]"
                />
              </label>
            </div>
          )}

          <label className="block">
            <span className="text-[11px] text-[#A1A1AA] block mb-1">
              Rights / Attribution Note
            </span>
            <input
              type="text"
              value={value.attributionNote ?? ''}
              onChange={(e) => onChange({ ...value, attributionNote: e.target.value })}
              placeholder="e.g., Official press still authorized by producer"
              className="w-full min-h-[38px] px-3 rounded-lg bg-[#080808] border border-[#333333] text-xs text-[#F5F5F7]"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
