import type { ComponentType } from 'react';
import { Moons, Screening } from './IntelligenceClassification';
import { Centers, Neighbors } from './IntelligenceClusters';
import { Dialogue, RainRules } from './IntelligenceLogic';
import { FourPoints, LineFilter } from './IntelligenceNeural';
import { CircleSamples, Petals } from './IntelligencePatterns';
import { Downhill, HeldOutScores } from './IntelligenceRegression';
import { GoalSteps, Receipts } from './IntelligenceRewards';

const experiments: Record<string, ComponentType> = {
  'stat-vs-ml-regression': HeldOutScores,
  'gradient-descent-poly': Downhill,
  'decision-boundaries': Moons,
  'confusion-metrics': Screening,
  'kmeans-dendrogram': Centers,
  'dbscan-pca': Neighbors,
  'apriori-basket': Receipts,
  'gridworld-qlearning': GoalSteps,
  'perceptron-mlp': FourPoints,
  'cnn-filter': LineFilter,
  'rule-inference': RainRules,
  'turing-dialogue': Dialogue,
  'interactive-canvas': Petals,
  'monte-carlo-physics': CircleSamples,
};

export default function Intelligence({ presetId }: { presetId: string }) {
  const Experiment = experiments[presetId];
  return Experiment ? <Experiment /> : null;
}
