import { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Check,
  Download,
  FileSpreadsheet,
  FolderUp,
  RotateCcw,
} from 'lucide-react';
import { useCatalogue } from '../context/CatalogueContext';
import { filterPublicCatalogue } from '../lib/catalogueAdapter';
import {
  buildDeploymentZip,
  buildFullBackupZip,
  previewExcelImport,
  previewJsonImport,
  restoreFullBackupZip,
  triggerBrowserDownload,
  type ImportPreviewResult,
} from '../lib/importExport';
import type { HomepageConfig, NormalizedCatalogue } from '../types/catalogue';

interface StudioImportExportPanelProps {
  catalogue: NormalizedCatalogue;
  homepage: HomepageConfig;
  onCommitImport: (nextCatalogue: NormalizedCatalogue) => Promise<void>;
  onRestoreBackup: (
    nextCatalogue: NormalizedCatalogue,
    nextHomepage: HomepageConfig
  ) => Promise<void>;
}

export function StudioImportExportPanel({
  catalogue,
  homepage,
  onCommitImport,
  onRestoreBackup,
}: StudioImportExportPanelProps) {
  const { resetStudioToMaster, refreshArtworkUrls } = useCatalogue();
  const [preview, setPreview] = useState<ImportPreviewResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);

  const publicPreview = filterPublicCatalogue(catalogue);

  const handleImportFileSelect = async (file: File | undefined) => {
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setPreview(null);
    const lower = file.name.toLowerCase();

    try {
      if (lower.endsWith('.json')) {
        const text = await file.text();
        setPreview(previewJsonImport(text, file.name, catalogue));
      } else if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
        const buffer = await file.arrayBuffer();
        setPreview(previewExcelImport(buffer, file.name, catalogue));
      } else {
        setErrorMsg('Select a .json or .xlsx/.xls catalogue file.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to parse selected file.');
    }
  };

  const handleCommitImport = async () => {
    if (!preview?.valid || !preview.mergedCatalogue) return;
    setBusy(true);
    try {
      await onCommitImport(preview.mergedCatalogue);
      setStatusMsg(
        `Imported ${preview.counts.titles} titles and ${preview.counts.sources} sources from ${preview.fileName} into local browser draft.`
      );
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const handleExportDeploymentZip = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await buildDeploymentZip(catalogue, homepage);
      triggerBrowserDownload(result.blob, result.fileName);
      setStatusMsg(
        `Exported ${result.fileName} (${result.approvedTitlesCount} approved titles, ${result.approvedSourcesCount} verified sources, ${result.artworkFilesCount} custom artwork files). Extract into your repo and run npm run build:public to publish.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Deployment ZIP export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleExportFullBackup = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const result = await buildFullBackupZip(catalogue, homepage);
      triggerBrowserDownload(result.blob, result.fileName);
      setStatusMsg(
        `Exported full Studio backup ${result.fileName} (all ${catalogue.titles.length} draft titles + custom artwork blobs).`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Full backup export failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleRestoreBackupFile = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const restored = await restoreFullBackupZip(file);
      await onRestoreBackup(restored.catalogue, restored.homepage);
      await refreshArtworkUrls();
      setStatusMsg(
        `Restored backup: ${restored.catalogue.titles.length} titles, ${restored.catalogue.sources.length} sources, and ${restored.restoredAssetsCount} artwork files.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="rounded-lg bg-[#162218] border border-emerald-700/40 p-4 text-xs sm:text-sm text-emerald-300 flex items-start gap-2.5">
          <Check className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-[#241313] border border-[#E50914]/60 p-4 text-xs sm:text-sm text-[#FCA5A5] flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 1. Export Deployment ZIP */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-bold text-[#F5F5F7]">
              Export Public Deployment Package (Single ZIP)
            </h2>
            <p className="text-xs sm:text-sm text-[#A1A1AA]">
              Generates a deployment-ready archive containing strictly filtered public JSON (only explicitly approved titles & verified playable videos), homepage config, manifest, sitemap.xml, and optimized custom artwork files with stable relative paths. Saving locally does NOT publish live.
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportDeploymentZip()}
            className="min-h-[44px] px-5 rounded-lg bg-[#F5F5F7] hover:bg-white text-[#080808] text-xs sm:text-sm font-bold inline-flex items-center gap-2 shrink-0"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Export Deployment ZIP</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg bg-[#0F0F0F] border border-[#262626] p-3">
            <p className="text-[11px] text-[#A1A1AA]">Public Approved Titles</p>
            <p className="text-xl font-bold font-mono-tabular text-[#F5F5F7]">
              {publicPreview.titles.length}
            </p>
          </div>
          <div className="rounded-lg bg-[#0F0F0F] border border-[#262626] p-3">
            <p className="text-[11px] text-[#A1A1AA]">Approved Playable Sources</p>
            <p className="text-xl font-bold font-mono-tabular text-[#F5F5F7]">
              {publicPreview.sources.length}
            </p>
          </div>
          <div className="rounded-lg bg-[#0F0F0F] border border-[#262626] p-3">
            <p className="text-[11px] text-[#A1A1AA]">Total Studio Drafts</p>
            <p className="text-xl font-bold font-mono-tabular text-[#A1A1AA]">
              {catalogue.titles.length}
            </p>
          </div>
          <div className="rounded-lg bg-[#0F0F0F] border border-[#262626] p-3">
            <p className="text-[11px] text-[#A1A1AA]">Unapproved Excluded</p>
            <p className="text-xl font-bold font-mono-tabular text-[#A1A1AA]">
              {catalogue.titles.length - publicPreview.titles.length}
            </p>
          </div>
        </div>
      </section>

      {/* 2. Import Excel (.xlsx) or JSON with Preview & Validation */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#F5F5F7]">
            Import Catalogue (Excel .xlsx or JSON)
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA]">
            Validates headers, Content IDs, YouTube URLs, and duplicates before committing. Existing manual approvals and custom artwork are preserved rather than silently overwritten.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs sm:text-sm font-semibold text-[#F5F5F7] cursor-pointer">
          <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
          <span>Choose .xlsx or .json file</span>
          <input
            type="file"
            accept=".json,.xlsx,.xls"
            onChange={(e) => {
              void handleImportFileSelect(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>

        {preview && (
          <div className="rounded-xl bg-[#0F0F0F] border border-[#333333] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-bold text-[#F5F5F7]">
                Import Preview: {preview.fileName} ({preview.sourceFormat.toUpperCase()})
              </p>
              <span
                className={`text-xs font-semibold ${
                  preview.valid ? 'text-emerald-400' : 'text-[#E50914]'
                }`}
              >
                {preview.valid ? 'Validation Passed' : `${preview.errors.length} Error(s)`}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
              <div className="bg-[#141414] p-2.5 rounded border border-[#262626]">
                <span className="text-[#A1A1AA] block">Titles</span>
                <strong className="font-mono-tabular text-sm">{preview.counts.titles}</strong>
              </div>
              <div className="bg-[#141414] p-2.5 rounded border border-[#262626]">
                <span className="text-[#A1A1AA] block">Sources</span>
                <strong className="font-mono-tabular text-sm">{preview.counts.sources}</strong>
              </div>
              <div className="bg-[#141414] p-2.5 rounded border border-[#262626]">
                <span className="text-[#A1A1AA] block">Genre Maps</span>
                <strong className="font-mono-tabular text-sm">
                  {preview.counts.genreMappings}
                </strong>
              </div>
              <div className="bg-[#141414] p-2.5 rounded border border-[#262626]">
                <span className="text-[#A1A1AA] block">Collection Maps</span>
                <strong className="font-mono-tabular text-sm">
                  {preview.counts.collectionMappings}
                </strong>
              </div>
              <div className="bg-[#141414] p-2.5 rounded border border-[#262626]">
                <span className="text-[#A1A1AA] block">Preserved Approvals</span>
                <strong className="font-mono-tabular text-sm">
                  {preview.counts.preservedApprovals}
                </strong>
              </div>
            </div>

            {preview.errors.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#E50914]">Blocking Validation Errors:</p>
                <ul className="list-disc list-inside text-xs text-[#FCA5A5] max-h-36 overflow-y-auto">
                  {preview.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}

            {preview.warnings.length > 0 && (
              <div className="space-y-1">
                <p className="text-xs font-bold text-amber-300">
                  Duplicate / Relationship Warnings ({preview.warnings.length}):
                </p>
                <ul className="list-disc list-inside text-xs text-amber-200/90 max-h-36 overflow-y-auto">
                  {preview.warnings.map((w, i) => (
                    <li key={i}>{w.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                disabled={!preview.valid || busy}
                onClick={() => void handleCommitImport()}
                className="min-h-[40px] px-4 rounded-lg bg-[#F5F5F7] hover:bg-white disabled:opacity-40 text-[#080808] text-xs font-bold"
              >
                Commit Import to Local Draft
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="min-h-[40px] px-4 rounded-lg bg-[#262626] hover:bg-[#333333] text-xs font-semibold text-[#F5F5F7]"
              >
                Cancel (Keep Current Data)
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 3. Full Local Backup & Restore */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-base font-bold text-[#F5F5F7]">
            Full Studio Backup & Clean-Browser Restore
          </h2>
          <p className="text-xs sm:text-sm text-[#A1A1AA]">
            Exports all 160+ draft records, sources, homepage settings, and uploaded IndexedDB artwork blobs into one archive so you can migrate or restore your editorial work in any browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleExportFullBackup()}
            className="min-h-[44px] px-4 rounded-lg bg-[#262626] hover:bg-[#333333] border border-[#333333] text-xs sm:text-sm font-semibold text-[#F5F5F7] inline-flex items-center gap-2"
          >
            <Archive className="w-4 h-4" aria-hidden="true" />
            <span>Export Full Backup ZIP</span>
          </button>

          <label className="min-h-[44px] px-4 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-xs sm:text-sm font-semibold text-[#F5F5F7] inline-flex items-center gap-2 cursor-pointer">
            <FolderUp className="w-4 h-4" aria-hidden="true" />
            <span>Restore from Backup ZIP</span>
            <input
              type="file"
              accept=".zip"
              disabled={busy}
              onChange={(e) => {
                void handleRestoreBackupFile(e.target.files?.[0]);
                e.target.value = '';
              }}
              className="sr-only"
            />
          </label>
        </div>
      </section>

      {/* 4. Reset to Unmodified Master Catalogue */}
      <section className="rounded-xl bg-[#141414] border border-[#262626] p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold text-[#F5F5F7]">
            Reset Local Drafts to Master Catalogue
          </h2>
          <p className="text-xs text-[#A1A1AA]">
            Clears IndexedDB drafts and uploaded artwork blobs, restoring the unmodified 160-title master JSON.
          </p>
        </div>
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[40px] px-4 rounded-lg bg-[#1A1A1A] hover:bg-[#262626] border border-[#333333] text-xs font-semibold text-[#F5F5F7] inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Workspace
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={async () => {
                await resetStudioToMaster();
                setConfirmReset(false);
                setStatusMsg('Local Studio reset to original 160-title master catalogue.');
              }}
              className="min-h-[38px] px-4 rounded-lg bg-[#E50914] text-white text-xs font-bold"
            >
              Confirm Full Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[38px] px-3 rounded-lg bg-[#262626] text-xs text-[#F5F5F7]"
            >
              Cancel
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
