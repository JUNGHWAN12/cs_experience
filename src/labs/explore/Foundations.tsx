import type { ComponentType } from 'react';
import { SortCards, SplitCards } from './FoundationsSorting';
import { LetterRuns, ImageLevels, TextStorage } from './FoundationsEncoding';
import { CompareRoutes, PredictCell, ComparePuzzleClues } from './FoundationsPaths';
import { SleepStats, ScoreChart, JoinLists } from './FoundationsData';
import { MissingCard, GrowthCurves } from './FoundationsSearch';
import { ShiftLetters, KeyDelivery } from './FoundationsMessages';
import { WallExperiment } from './FoundationsSignals';

const activities: Record<string, ComponentType> = {
  'basic-compare': SortCards,
  'divide-conquer': SplitCards,
  'lossless-rle-huffman': LetterRuns,
  'lossless-vs-lossy': ImageLevels,
  'digital-bits': TextStorage,
  'maze-compare': CompareRoutes,
  'astar-heuristic': PredictCell,
  'eight-puzzle': ComparePuzzleClues,
  'preprocess-iqr': SleepStats,
  'viz-distortion-corr': ScoreChart,
  'table-join': JoinLists,
  'search-compare': MissingCard,
  'bigo-growth': GrowthCurves,
  'classical-ciphers': ShiftLetters,
  'modern-crypto-hash': KeyDelivery,
  'wired-wireless': WallExperiment,
};

export default function Foundations({ presetId }: { presetId: string }) {
  const Experiment = activities[presetId];
  return Experiment ? <Experiment /> : null;
}
