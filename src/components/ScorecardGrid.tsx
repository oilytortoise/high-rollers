import React, { useState } from 'react';
import { calculateFramesScore } from '@/lib/bowling';
import type { FrameInput } from '@/types/database';

interface ScorecardGridProps {
  frames: FrameInput[];
  editable?: boolean;
  onChange?: (nextFrames: FrameInput[]) => void;
}

export function createEmptyFrames(): FrameInput[] {
  return Array.from({ length: 10 }, (_, i) => ({
    frameNumber: i + 1,
    rolls: [],
  }));
}

export const ScorecardGrid: React.FC<ScorecardGridProps> = ({
  frames,
  editable = false,
  onChange,
}) => {
  const [selectedFrame, setSelectedFrame] = useState<number>(1);
  const ordered = Array.from({ length: 10 }, (_, i) => {
    return frames.find((f) => f.frameNumber === i + 1) ?? { frameNumber: i + 1, rolls: [] };
  });

  const calc = calculateFramesScore(ordered);

  const handleRollInput = (symbol: string) => {
    if (!editable || !onChange) return;
    const next = ordered.map((f) => ({ ...f, rolls: [...f.rolls] }));
    const target = next[selectedFrame - 1];
    const isTenth = selectedFrame === 10;

    if (symbol === 'CLEAR') {
      target.rolls = [];
      onChange(next);
      return;
    }

    if (symbol === 'BACK') {
      target.rolls.pop();
      onChange(next);
      return;
    }

    if (!isTenth) {
      if (target.rolls.length === 0) {
        if (symbol === '/') return;
        target.rolls = [symbol];
        onChange(next);
        if (symbol === 'X' && selectedFrame < 10) setSelectedFrame(selectedFrame + 1);
      } else if (target.rolls.length === 1 && target.rolls[0] !== 'X') {
        if (symbol === 'X') return;
        const firstVal = target.rolls[0] === '-' ? 0 : Number.parseInt(target.rolls[0], 10) || 0;
        if (symbol !== '/' && symbol !== '-') {
          const secondVal = Number.parseInt(symbol, 10) || 0;
          if (firstVal + secondVal > 10) return;
          target.rolls.push(firstVal + secondVal === 10 ? '/' : symbol);
        } else {
          target.rolls.push(symbol);
        }
        onChange(next);
        if (selectedFrame < 10) setSelectedFrame(selectedFrame + 1);
      } else {
        // Replace completed frame cleanly
        if (symbol === '/') return;
        target.rolls = [symbol];
        onChange(next);
        if (symbol === 'X' && selectedFrame < 10) setSelectedFrame(selectedFrame + 1);
      }
      return;
    }

    // 10th frame rules
    const r = target.rolls;
    if (r.length === 0) {
      if (symbol === '/') return;
      target.rolls = [symbol];
    } else if (r.length === 1) {
      if (r[0] !== 'X' && symbol === 'X') return;
      if (r[0] === 'X' && symbol === '/') return;
      if (r[0] !== 'X' && symbol !== '/' && symbol !== '-') {
        const v1 = r[0] === '-' ? 0 : Number.parseInt(r[0], 10) || 0;
        const v2 = Number.parseInt(symbol, 10) || 0;
        if (v1 + v2 > 10) return;
        target.rolls.push(v1 + v2 === 10 ? '/' : symbol);
      } else {
        target.rolls.push(symbol);
      }
    } else if (r.length === 2) {
      const earnedThird = r[0] === 'X' || r[1] === '/';
      if (!earnedThird) {
        target.rolls = symbol === '/' ? [] : [symbol];
      } else {
        const prevOpen = r[0] === 'X' && r[1] !== 'X';
        if (!prevOpen && symbol === '/') return;
        if (prevOpen && symbol === 'X') return;
        if (prevOpen && symbol !== '/' && symbol !== '-') {
          const v1 = r[1] === '-' ? 0 : Number.parseInt(r[1], 10) || 0;
          const v2 = Number.parseInt(symbol, 10) || 0;
          if (v1 + v2 > 10) return;
          target.rolls.push(v1 + v2 === 10 ? '/' : symbol);
        } else {
          target.rolls.push(symbol);
        }
      }
    } else {
      target.rolls = symbol === '/' ? [] : [symbol];
    }
    onChange(next);
  };

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <div className="grid grid-cols-10 min-w-[540px] rounded-2xl overflow-hidden border-2 border-[#E6DFD2] bg-white shadow-xs">
          {ordered.map((frame, idx) => {
            const isSelected = editable && selectedFrame === frame.frameNumber;
            const total = calc.frameTotals[idx];
            return (
              <button
                key={frame.frameNumber}
                type="button"
                disabled={!editable}
                onClick={() => setSelectedFrame(frame.frameNumber)}
                className={`flex flex-col border-r last:border-r-0 border-[#E6DFD2] text-left transition ${
                  editable ? 'cursor-pointer hover:bg-[#FAF6EE]' : 'cursor-default'
                } ${isSelected ? 'ring-2 ring-inset ring-teal-500 bg-teal-50/50' : ''}`}
              >
                <div className="text-[11px] text-center py-1 font-display font-bold text-teal-100 border-b border-[#0B2B33] bg-[#133C47]">
                  {frame.frameNumber}
                </div>
                <div className="flex justify-end items-center gap-0.5 px-1 h-7 text-xs font-bold tabular-nums">
                  {frame.frameNumber < 10 ? (
                    <>
                      <span className="w-4 text-center text-[#5A6478]">
                        {frame.rolls[0] === 'X' ? '' : frame.rolls[0] ?? ''}
                      </span>
                      <span
                        className={`w-4 text-center rounded ${
                          frame.rolls[0] === 'X'
                            ? 'bg-teal-100 text-teal-800'
                            : frame.rolls[1] === '/'
                              ? 'bg-rose-100 text-rose-700'
                              : 'text-[#1E2433]'
                        }`}
                      >
                        {frame.rolls[0] === 'X' ? 'X' : frame.rolls[1] ?? ''}
                      </span>
                    </>
                  ) : (
                    <>
                      {[0, 1, 2].map((slot) => (
                        <span
                          key={slot}
                          className={`w-3.5 text-center rounded ${
                            frame.rolls[slot] === 'X'
                              ? 'bg-teal-100 text-teal-800'
                              : frame.rolls[slot] === '/'
                                ? 'bg-rose-100 text-rose-700'
                                : 'text-[#1E2433]'
                          }`}
                        >
                          {frame.rolls[slot] ?? ''}
                        </span>
                      ))}
                    </>
                  )}
                </div>
                <div className="h-8 flex items-center justify-center font-display font-bold text-sm tabular-nums text-[#1E2433] border-t border-[#EFE7DA] bg-[#FAF6EE]/40">
                  {total !== null ? total : '—'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {editable && (
        <div className="p-3.5 rounded-2xl bg-[#FAF6EE] border-2 border-[#E6DFD2] space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#5A6478] font-semibold">
              Tap pins for <span className="text-teal-700 font-bold">Frame {selectedFrame}</span>
            </span>
            <div className="flex items-center gap-3 text-[#5A6478] font-medium tabular-nums">
              <span>Strikes: {calc.strikes}</span>
              <span>Spares: {calc.spares}</span>
              <span className="text-[#1E2433] font-bold">Total: {calc.totalScore}</span>
            </div>
          </div>

          <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
            {['X', '/', '9', '8', '7', '6', '5', '4', '3', '2', '1', '-', 'BACK', 'CLEAR'].map(
              (key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => handleRollInput(key)}
                  className={`py-2 rounded-xl text-xs font-bold transition cursor-pointer active:translate-y-[1px] ${
                    key === 'X'
                      ? 'bg-teal-500 text-white hover:bg-teal-400 shadow-[0_2px_0_#0F766E]'
                      : key === '/'
                        ? 'bg-rose-100 text-rose-700 border-2 border-rose-300 hover:bg-rose-200'
                        : key === 'CLEAR' || key === 'BACK'
                          ? 'bg-[#EFE7DA] text-[#5A6478] hover:bg-[#E6DFD2] col-span-2 sm:col-span-1 border-2 border-[#DFD6C5]'
                          : 'bg-white text-[#1E2433] border-2 border-[#E6DFD2] shadow-[0_2px_0_#E5DEC9] hover:border-teal-400'
                  }`}
                >
                  {key === 'BACK' ? '⌫' : key === 'CLEAR' ? 'Clr' : key}
                </button>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  );
};
