import type { ComponentType } from 'react';
import { PacketRoute } from './ApplicationsPacket';
import { DecimalSums, LibraryCards, ScoreTrace } from './ApplicationsProgramming';
import { Factorial, Fibonacci } from './ApplicationsRecursion';
import { Connections, QueueSlots } from './ApplicationsStructures';
import { Change, Queens } from './ApplicationsAlgorithms';
import { Blinker, GroupErrors } from './ApplicationsSimulation';
import { Recommendations } from './ApplicationsRecommendations';
import { MealProject, Rubric } from './ApplicationsProjects';

const experiments: Record<string, ComponentType> = {
  'packet-routing': PacketRoute,
  'control-flow-tracer': ScoreTrace,
  'types-and-arrays': DecimalSums,
  'oop-instances': LibraryCards,
  'call-stack-trace': Factorial,
  'recursion-vs-iteration': Fibonacci,
  'stack-queue': QueueSlots,
  'tree-graph': Connections,
  'backtracking-bnb': Queens,
  'greedy-vs-dp': Change,
  'ca-agent-sir': Blinker,
  'bias-deid-sim': GroupErrors,
  'ethics-security-cases': Recommendations,
  'project-sdgs-mvp': MealProject,
  'rubric-evaluation': Rubric,
};

export default function Applications({ presetId }: { presetId: string }) {
  const Experiment = experiments[presetId];
  return Experiment ? <Experiment /> : null;
}
