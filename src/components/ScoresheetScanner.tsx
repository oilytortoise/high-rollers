import React, { useState } from 'react';
import { Camera, CheckCircle2, Loader2, Sparkles, Upload } from 'lucide-react';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { calculateFramesScore } from '@/lib/bowling';
import type { FrameInput, ScannedBowlerRow, ScanResult } from '@/types/database';
import { ScorecardGrid } from './ScorecardGrid';

interface ScoresheetScannerProps {
  expectedPlayerName?: string;
  onApplyScan: (payload: {
    playerName?: string;
    scratchScore: number;
    strikes: number;
    spares: number;
    opens: number;
    frames: FrameInput[];
    alleyName?: string;
    imageDataUrl: string;
    imageFile?: File;
  }) => void;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

function buildDemoScanResult(playerName: string): ScanResult {
  const frames1: FrameInput[] = [
    { frameNumber: 1, rolls: ['X'] },
    { frameNumber: 2, rolls: ['8', '/'] },
    { frameNumber: 3, rolls: ['X'] },
    { frameNumber: 4, rolls: ['X'] },
    { frameNumber: 5, rolls: ['9', '/'] },
    { frameNumber: 6, rolls: ['8', '1'] },
    { frameNumber: 7, rolls: ['X'] },
    { frameNumber: 8, rolls: ['9', '/'] },
    { frameNumber: 9, rolls: ['X'] },
    { frameNumber: 10, rolls: ['X', '9', '/'] },
  ];
  const calc1 = calculateFramesScore(frames1);

  const frames2: FrameInput[] = [
    { frameNumber: 1, rolls: ['9', '/'] },
    { frameNumber: 2, rolls: ['7', '2'] },
    { frameNumber: 3, rolls: ['X'] },
    { frameNumber: 4, rolls: ['8', '/'] },
    { frameNumber: 5, rolls: ['9', '-'] },
    { frameNumber: 6, rolls: ['X'] },
    { frameNumber: 7, rolls: ['7', '/'] },
    { frameNumber: 8, rolls: ['8', '1'] },
    { frameNumber: 9, rolls: ['X'] },
    { frameNumber: 10, rolls: ['8', '/', '9'] },
  ];
  const calc2 = calculateFramesScore(frames2);

  return {
    alleyName: 'Metro Lanes',
    playedDate: new Date().toISOString().slice(0, 10),
    bowlers: [
      {
        playerName: playerName || 'Bowler 1',
        scratchScore: calc1.totalScore,
        strikes: calc1.strikes,
        spares: calc1.spares,
        opens: calc1.opens,
        confidence: 0.96,
        frames: frames1,
      },
      {
        playerName: 'Lane Partner',
        scratchScore: calc2.totalScore,
        strikes: calc2.strikes,
        spares: calc2.spares,
        opens: calc2.opens,
        confidence: 0.92,
        frames: frames2,
      },
    ],
  };
}

export const ScoresheetScanner: React.FC<ScoresheetScannerProps> = ({
  expectedPlayerName,
  onApplyScan,
}) => {
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | undefined>(undefined);
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [usedDemoScan, setUsedDemoScan] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    setScanResult(null);
    setImageFile(file);

    try {
      const base64 = await fileToBase64(file);
      setImagePreview(base64);
      setScanning(true);

      if (isSupabaseConfigured && supabase) {
        const { data, error: fnErr } = await supabase.functions.invoke('scan-scoresheet', {
          body: {
            imageBase64: base64,
            mimeType: file.type || 'image/jpeg',
            expectedPlayerName,
          },
        });
        if (fnErr || !data?.bowlers?.length) {
          let message = data?.error || fnErr?.message || 'Could not parse scoresheet.';
          const ctx = (fnErr as { context?: Response } | null)?.context;
          if (ctx && typeof ctx.clone === 'function') {
            try {
              const body = (await ctx.clone().json()) as { error?: string; message?: string } | null;
              if (body?.error) message = body.error;
              else if (body?.message) message = body.message;
            } catch {
              // Fall through to default error message
            }
          }
          throw new Error(message);
        }
        setScanResult(data as ScanResult);
        setSelectedIdx(0);
        setUsedDemoScan(false);
      } else {
        // Local Demo Mode simulation so the full UX can be tested immediately
        await new Promise((r) => setTimeout(r, 850));
        setScanResult(buildDemoScanResult(expectedPlayerName || 'Bowler 1'));
        setSelectedIdx(0);
        setUsedDemoScan(true);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to scan scoresheet. You can still enter your score manually.',
      );
    } finally {
      setScanning(false);
    }
  };

  const selectedRow: ScannedBowlerRow | null = scanResult?.bowlers?.[selectedIdx] ?? null;

  return (
    <div className="space-y-4">
      <label className="block rounded-3xl border-2 border-dashed border-teal-300 bg-[#FAF6EE] hover:bg-teal-50/60 hover:border-teal-500 transition p-6 text-center cursor-pointer">
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileChange}
          className="hidden"
        />
        <div className="flex flex-col items-center gap-2">
          <div className="h-12 w-12 rounded-2xl bg-teal-100 border-2 border-teal-200 text-teal-700 flex items-center justify-center">
            <Camera className="h-6 w-6" />
          </div>
          <div className="font-display font-bold text-lg text-[#1E2433]">
            Snap Your Alley Scoresheet 📸
          </div>
          <p className="text-xs text-[#5A6478] max-w-md font-medium">
            Take a quick pic of your printed scoresheet or overhead monitor and we’ll pull out your
            frames, strikes, and spares automatically.
          </p>
          <span className="inline-flex items-center gap-1.5 mt-1 px-4 py-2 rounded-full alley-btn-primary text-xs font-bold">
            <Upload className="h-3.5 w-3.5" />
            Snap / Choose Photo
          </span>
        </div>
      </label>

      {imagePreview && (
        <div className="rounded-2xl overflow-hidden border-2 border-[#E6DFD2] bg-[#FAF6EE] max-h-56 flex items-center justify-center">
          <img
            src={imagePreview}
            alt="Uploaded scoresheet"
            className="max-h-56 object-contain"
          />
        </div>
      )}

      {scanning && (
        <div className="p-4 rounded-2xl bg-teal-50 border-2 border-teal-200 flex items-center gap-3 text-sm font-semibold text-teal-800">
          <Loader2 className="h-5 w-5 animate-spin text-teal-600 shrink-0" />
          <span>Reading your frames and pin counts…</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {scanResult && selectedRow && (
        <div className="p-4 rounded-3xl bg-white border-2 border-emerald-300 shadow-[0_2px_0_#D1FAE5] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-emerald-700 text-sm font-bold">
              <Sparkles className="h-4 w-4" />
              <span>
                Found {scanResult.bowlers.length} bowler
                {scanResult.bowlers.length > 1 ? 's' : ''} on the sheet!
              </span>
            </div>
            <span className="text-xs font-semibold text-[#5A6478]">
              Confidence: {Math.round((selectedRow.confidence || 0.9) * 100)}%
            </span>
          </div>

          {usedDemoScan && (
            <div className="text-[11px] text-teal-800 bg-teal-50 border border-teal-200 rounded-xl px-3 py-2 font-medium">
              Demo Preview: When connected to Supabase + Gemini, this reads your real alley sheet
              photo automatically!
            </div>
          )}

          {scanResult.bowlers.length > 1 && (
            <div>
              <div className="text-xs font-bold text-[#5A6478] mb-1.5">
                Pick your name from the sheet:
              </div>
              <div className="flex flex-wrap gap-2">
                {scanResult.bowlers.map((row, idx) => (
                  <button
                    key={`${row.playerName}-${idx}`}
                    type="button"
                    onClick={() => setSelectedIdx(idx)}
                    className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border-2 transition cursor-pointer ${
                      idx === selectedIdx
                        ? 'bg-teal-500 text-white border-teal-600'
                        : 'bg-[#FAF6EE] text-[#1E2433] border-[#E6DFD2] hover:border-teal-300'
                    }`}
                  >
                    {row.playerName} • {row.scratchScore}
                  </button>
                ))}
              </div>
            </div>
          )}

          <ScorecardGrid frames={selectedRow.frames} editable={false} />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-xs text-[#5A6478] font-medium tabular-nums">
              Scratch:{' '}
              <strong className="text-[#1E2433] text-sm">{selectedRow.scratchScore}</strong> •{' '}
              {selectedRow.strikes}X / {selectedRow.spares}/ / {selectedRow.opens} open
            </div>
            <button
              type="button"
              onClick={() =>
                onApplyScan({
                  playerName: selectedRow.playerName,
                  scratchScore: selectedRow.scratchScore,
                  strikes: selectedRow.strikes,
                  spares: selectedRow.spares,
                  opens: selectedRow.opens,
                  frames: selectedRow.frames,
                  alleyName: scanResult.alleyName || undefined,
                  imageDataUrl: imagePreview || '',
                  imageFile,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white text-xs font-bold shadow-[0_3px_0_#047857] cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              Pop Into Scorecard
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
