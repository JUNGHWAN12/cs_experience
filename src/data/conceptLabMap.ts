import { getAllConcepts, resolveConceptId } from './curriculum';
import { getLabById, getPlannedLabs } from '../labs/registry';
import { deepFreeze } from '../lib/deepFreeze';
import type { LabPreset, LabStatus } from '../labs/types';
import type { Concept } from '../types/curriculum';

export type MatchLevel = 'direct' | 'group' | 'none';

export interface ConceptLabResolution {
  matchLevel: MatchLevel;
  labId: string | null;
  presetId: string | null;
  labStatus: LabStatus | null;
  labTitle: string | null;
  presetLabel: string | null;
}

export interface ConceptBadgeMeta {
  label: string;
  tone: 'primary' | 'outline' | 'muted' | 'neutral';
  actionable: boolean;
}

export interface LabTarget {
  labId: string;
  presetId: string;
}

/**
 * 개별 개념(locked conceptId)과 직접 대응되는 체험 랩 프리셋 매핑.
 * 강제 단원 폴백 없이, 실제 인터랙티브 체험이 대응되는 개념만 명시한다.
 */
export const DIRECT_CONCEPT_MAP: Record<string, LabTarget> = deepFreeze({
  // === 1-1. 컴퓨팅 시스템 ===
  'info-1-1-yuseon-tongsin': { labId: 'network-lab', presetId: 'wired-wireless' },
  'info-1-1-museon-tongsin': { labId: 'network-lab', presetId: 'wired-wireless' },
  'info-1-1-juso-chegye': { labId: 'network-lab', presetId: 'packet-routing' },
  'info-1-1-paekit-gyohwangwa-rauting': {
    labId: 'network-lab',
    presetId: 'packet-routing',
  },
  'info-1-1-neteuwokeu-hwangyeong-guseong': {
    labId: 'network-lab',
    presetId: 'wired-wireless',
  },
  'info-1-1-samulinteonetui-gaenyeom': {
    labId: 'iot-physical-lab',
    presetId: 'iot-4stage',
  },
  'info-1-1-guseong-yoso': {
    labId: 'iot-physical-lab',
    presetId: 'iot-4stage',
  },
  'info-1-1-dongjak-wonri': {
    labId: 'iot-physical-lab',
    presetId: 'iot-4stage',
  },
  'info-1-1-samulinteonet-tongsin-gisul': {
    labId: 'iot-physical-lab',
    presetId: 'iot-4stage',
  },
  'info-1-1-pijikeol-keompyuting-siseutem': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'info-1-1-ipryeok-jangchi-senseo': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'info-1-1-chulryeok-gudong-jangchi-aekchueiteo': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'info-1-1-jeeo-bodeu': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'info-1-1-dijiteol-sinhowa-analrogeu-sinho': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'info-1-1-samulinteonet-siseutem-seolgye': {
    labId: 'iot-physical-lab',
    presetId: 'iot-4stage',
  },

  // === 1-2. 데이터 ===
  'info-1-2-biteuwa-baiteu': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'info-1-2-munja-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'info-1-2-imiji-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'info-1-2-sori-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'lossless-vs-lossy',
  },
  'info-1-2-musonsil-apchukgwa-sonsil-apchuk': {
    labId: 'compression-lab',
    presetId: 'lossless-vs-lossy',
  },
  'info-1-2-run-length-encoding': {
    labId: 'compression-lab',
    presetId: 'lossless-rle-huffman',
  },
  'info-1-2-huffman-coding': {
    labId: 'compression-lab',
    presetId: 'lossless-rle-huffman',
  },
  'info-1-2-imiji-apchuk': {
    labId: 'compression-lab',
    presetId: 'lossless-vs-lossy',
  },
  'info-1-2-sori-apchuk': {
    labId: 'compression-lab',
    presetId: 'lossless-vs-lossy',
  },
  'info-1-2-apchuk-hyoyul-bunseok': {
    labId: 'compression-lab',
    presetId: 'lossless-rle-huffman',
  },
  'info-1-2-substitution-cipher': {
    labId: 'crypto-lab',
    presetId: 'classical-ciphers',
  },
  'info-1-2-transposition-cipher': {
    labId: 'crypto-lab',
    presetId: 'classical-ciphers',
  },
  'info-1-2-amho-haedok': {
    labId: 'crypto-lab',
    presetId: 'classical-ciphers',
  },
  'info-1-2-daechingki-amho': {
    labId: 'crypto-lab',
    presetId: 'modern-crypto-hash',
  },
  'info-1-2-gonggaeki-amho': {
    labId: 'crypto-lab',
    presetId: 'modern-crypto-hash',
  },
  'info-1-2-haesi-hamsu': {
    labId: 'crypto-lab',
    presetId: 'modern-crypto-hash',
  },
  'info-1-2-jeonja-seomyeong': {
    labId: 'crypto-lab',
    presetId: 'modern-crypto-hash',
  },
  'info-1-2-deiteo-jeoncheori': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'info-1-2-sigakhwa-doguwa-chateu': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'info-1-2-chateu-seontaek-gijun': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'info-1-2-sigakhwa-waegok': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },

  // === 1-3. 알고리즘과 프로그래밍 ===
  'info-1-3-selection-sort': {
    labId: 'sorting-lab',
    presetId: 'basic-compare',
  },
  'info-1-3-bubble-sort': {
    labId: 'sorting-lab',
    presetId: 'basic-compare',
  },
  'info-1-3-insertion-sort': {
    labId: 'sorting-lab',
    presetId: 'basic-compare',
  },
  'info-1-3-quick-sort': {
    labId: 'sorting-lab',
    presetId: 'divide-conquer',
  },
  'info-1-3-merge-sort': {
    labId: 'sorting-lab',
    presetId: 'divide-conquer',
  },
  'info-1-3-jeongryeol-hyoyul-bigyo': {
    labId: 'sorting-lab',
    presetId: 'basic-compare',
  },
  'info-1-3-linear-search': {
    labId: 'search-bigo-lab',
    presetId: 'search-compare',
  },
  'info-1-3-binary-search': {
    labId: 'search-bigo-lab',
    presetId: 'search-compare',
  },
  'info-1-3-hashing': {
    labId: 'search-bigo-lab',
    presetId: 'search-compare',
  },
  'info-1-3-tamsaek-hyoyul-bigyo': {
    labId: 'search-bigo-lab',
    presetId: 'search-compare',
  },
  'info-1-3-byeonsuwa-gibon-jaryohyeong': {
    labId: 'programming-basics-lab',
    presetId: 'types-and-arrays',
  },
  'info-1-3-silsu-pyohyeonui-ocha': {
    labId: 'programming-basics-lab',
    presetId: 'types-and-arrays',
  },
  'info-1-3-munja-inkoding': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'info-1-3-1chawon-baeyeol-riseuteu': {
    labId: 'programming-basics-lab',
    presetId: 'types-and-arrays',
  },
  'info-1-3-2chawon-baeyeol-riseuteu': {
    labId: 'programming-basics-lab',
    presetId: 'types-and-arrays',
  },
  'info-1-3-suncha-gujo': {
    labId: 'programming-basics-lab',
    presetId: 'control-flow-tracer',
  },
  'info-1-3-seontaek-gujo': {
    labId: 'programming-basics-lab',
    presetId: 'control-flow-tracer',
  },
  'info-1-3-banbok-gujo': {
    labId: 'programming-basics-lab',
    presetId: 'control-flow-tracer',
  },
  'info-1-3-jeeo-gujoui-bokhap-hwalyong': {
    labId: 'programming-basics-lab',
    presetId: 'control-flow-tracer',
  },
  'info-1-3-gaekche': {
    labId: 'programming-basics-lab',
    presetId: 'oop-instances',
  },
  'info-1-3-keulraeseuwa-inseuteonseu': {
    labId: 'programming-basics-lab',
    presetId: 'oop-instances',
  },
  'info-1-3-sokseong-meseodeu-saengseongja': {
    labId: 'programming-basics-lab',
    presetId: 'oop-instances',
  },

  // === 1-4. 인공지능 ===
  'info-1-4-regression': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'info-1-4-classification': {
    labId: 'classification-lab',
    presetId: 'decision-boundaries',
  },
  'info-1-4-clustering': {
    labId: 'clustering-lab',
    presetId: 'kmeans-dendrogram',
  },

  // === 1-5. 디지털 문화 (진로 설계, 저작권과 이용 허락, 디지털 윤리 등은 의도적으로 none 유지) ===
  'info-1-5-gaeinjeongbo-boho-silcheon': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'info-1-5-boan-wihyeop': {
    labId: 'ethics-security-lab',
    presetId: 'ethics-security-cases',
  },
  'info-1-5-boan-gisul': {
    labId: 'ethics-security-lab',
    presetId: 'ethics-security-cases',
  },

  // === 2-1. 인공지능의 이해 ===
  'ai-2-1-turing-test': {
    labId: 'knowledge-logic-lab',
    presetId: 'turing-dialogue',
  },
  'ai-2-1-sangtae-gonggan': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-tamsaek-munje-ye': {
    labId: 'pathfinding-lab',
    presetId: 'eight-puzzle',
  },
  'ai-2-1-bfs': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-dfs': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-uniform-cost-search': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-hyuriseutik-hamsu-h-n': {
    labId: 'pathfinding-lab',
    presetId: 'astar-heuristic',
  },
  'ai-2-1-best-first-search': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-a-star-algorijeum': {
    labId: 'pathfinding-lab',
    presetId: 'astar-heuristic',
  },
  'ai-2-1-tamsaek-bangbeop-bigyo': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'ai-2-1-sasilgwa-gyuchik': {
    labId: 'knowledge-logic-lab',
    presetId: 'rule-inference',
  },
  'ai-2-1-gyuchik-giban-siseutem': {
    labId: 'knowledge-logic-lab',
    presetId: 'rule-inference',
  },
  'ai-2-1-jeonbanghyang-churon': {
    labId: 'knowledge-logic-lab',
    presetId: 'rule-inference',
  },
  'ai-2-1-hubanghyang-churon': {
    labId: 'knowledge-logic-lab',
    presetId: 'rule-inference',
  },
  'ai-2-1-myeongje-nonri': {
    labId: 'knowledge-logic-lab',
    presetId: 'rule-inference',
  },

  // === 2-2. 인공지능과 학습 ===
  'ai-2-2-deiteo-sujipgwa-pyeonhyang': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'ai-2-2-gyeolcheukchi-cheori': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'ai-2-2-isangchi-cheori': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'ai-2-2-jeonggyuhwawa-pyojunhwa': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'ai-2-2-reinforcement-learning': {
    labId: 'reinforcement-lab',
    presetId: 'gridworld-qlearning',
  },
  'ai-2-2-q-reoning': {
    labId: 'reinforcement-lab',
    presetId: 'gridworld-qlearning',
  },
  'ai-2-2-linear-regression': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'ai-2-2-gradient-descent': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },
  'ai-2-2-polynomial-regression': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },
  'ai-2-2-k-nn': {
    labId: 'classification-lab',
    presetId: 'decision-boundaries',
  },
  'ai-2-2-decision-tree': {
    labId: 'classification-lab',
    presetId: 'decision-boundaries',
  },
  'ai-2-2-logistic-regression': {
    labId: 'classification-lab',
    presetId: 'decision-boundaries',
  },
  'ai-2-2-k-means': {
    labId: 'clustering-lab',
    presetId: 'kmeans-dendrogram',
  },
  'ai-2-2-hierarchical-clustering': {
    labId: 'clustering-lab',
    presetId: 'kmeans-dendrogram',
  },
  'ai-2-2-dbscan': {
    labId: 'clustering-lab',
    presetId: 'dbscan-pca',
  },
  'ai-2-2-elbo-gibeop': {
    labId: 'clustering-lab',
    presetId: 'dbscan-pca',
  },
  'ai-2-2-silruet-gyesu': {
    labId: 'clustering-lab',
    presetId: 'dbscan-pca',
  },
  'ai-2-2-pca': {
    labId: 'clustering-lab',
    presetId: 'dbscan-pca',
  },
  'ai-2-2-hunryeon-deiteowa-teseuteu-deiteo': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'ai-2-2-sonsil-hamsu': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },
  'ai-2-2-gwajeokhapgwa-gwasojeokhap': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },
  'ai-2-2-hoegwi-pyeongga-jipyo': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'ai-2-2-bunryu-pyeongga-jipyo': {
    labId: 'classification-lab',
    presetId: 'confusion-metrics',
  },
  'ai-2-2-perceptron': {
    labId: 'neural-net-lab',
    presetId: 'perceptron-mlp',
  },
  'ai-2-2-ingongsingyeongmangui-gujo': {
    labId: 'neural-net-lab',
    presetId: 'perceptron-mlp',
  },
  'ai-2-2-hwalseonghwa-hamsu': {
    labId: 'neural-net-lab',
    presetId: 'perceptron-mlp',
  },
  'ai-2-2-singyeongmang-hakseup-wonri': {
    labId: 'neural-net-lab',
    presetId: 'perceptron-mlp',
  },
  'ai-2-2-cnn': {
    labId: 'neural-net-lab',
    presetId: 'cnn-filter',
  },

  // === 2-3. 인공지능의 사회적 영향 ===
  'ai-2-3-deiteo-pyeonhyanggwa-algorijeum-pyeonhyang': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'ai-2-3-yunrijeok-dilrema': {
    labId: 'ethics-security-lab',
    presetId: 'ethics-security-cases',
  },

  // === 2-4. 인공지능 프로젝트 ===
  'ai-2-4-sdgs': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'ai-2-4-peurojekteu-juje-dochul': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'ai-2-4-ingongjineung-munje-haegyeol-gwajeong': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'ai-2-4-sahoejeok-yeonghyang-geomto': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },

  // === 3-1. 데이터 과학의 이해 ===
  'data-3-1-teibeulgwa-ki': {
    labId: 'data-prep-viz-lab',
    presetId: 'table-join',
  },
  'data-3-1-deiteo-tonghap-join': {
    labId: 'data-prep-viz-lab',
    presetId: 'table-join',
  },

  // === 3-2. 데이터 준비와 분석 ===
  'data-3-2-deiteo-pyeonhyang': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'data-3-2-deiteo-teukseong-paak': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'data-3-2-gisul-tonggye': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'data-3-2-gyeolcheukchi': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'data-3-2-isangchi': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'data-3-2-jeonggyuhwa': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'data-3-2-bunseokyong-sigakhwa': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'data-3-2-sokseong-gan-gwangye-paak': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'data-3-2-sanggwangyesu': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'data-3-2-sanggwangwa-ingwaui-gubun': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'data-3-2-deiteo-tonghap': {
    labId: 'data-prep-viz-lab',
    presetId: 'table-join',
  },
  'data-3-2-simpsons-paradox': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },

  // === 3-3. 데이터 모델링과 평가 ===
  'data-3-3-hunryeon-deiteowa-teseuteu-deiteo': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-seonhyeong-hoegwi-model': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-tonggyejeok-hoegwimodel': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-gigyehakseup-hoegwimodel': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-du-jeopgeunui-bigyo': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-dahang-hoegwi': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },
  'data-3-3-k-means': {
    labId: 'clustering-lab',
    presetId: 'kmeans-dendrogram',
  },
  'data-3-3-hierarchical-clustering': {
    labId: 'clustering-lab',
    presetId: 'kmeans-dendrogram',
  },
  'data-3-3-dbscan': {
    labId: 'clustering-lab',
    presetId: 'dbscan-pca',
  },
  'data-3-3-jangbaguni-bunseok': {
    labId: 'association-lab',
    presetId: 'apriori-basket',
  },
  'data-3-3-support': {
    labId: 'association-lab',
    presetId: 'apriori-basket',
  },
  'data-3-3-confidence': {
    labId: 'association-lab',
    presetId: 'apriori-basket',
  },
  'data-3-3-lift': {
    labId: 'association-lab',
    presetId: 'apriori-basket',
  },
  'data-3-3-apriori-algorijeum': {
    labId: 'association-lab',
    presetId: 'apriori-basket',
  },
  'data-3-3-hoegwi-pyeongga-jipyo': {
    labId: 'regression-lab',
    presetId: 'stat-vs-ml-regression',
  },
  'data-3-3-bunryu-pyeongga-jipyo': {
    labId: 'classification-lab',
    presetId: 'confusion-metrics',
  },
  'data-3-3-gwajeokhap-hwakin': {
    labId: 'regression-lab',
    presetId: 'gradient-descent-poly',
  },

  // === 3-4. 데이터 과학 프로젝트 (성찰·윤리·결과 공유는 none 유지) ===
  'data-3-4-juje-jeokhapseong-pandan': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'data-3-4-eda': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },

  // === 4-2. 창작을 지원하는 소프트웨어 ===
  'sw-4-2-pijikeol-keompyuting-siseutem': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'sw-4-2-senseo': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'sw-4-2-aekchueiteo': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'sw-4-2-sinho-cheori': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'sw-4-2-gasang-simyulreiteo': {
    labId: 'iot-physical-lab',
    presetId: 'physical-pwm',
  },
  'sw-4-2-inteoraektibeu-ateu': {
    labId: 'creative-art-lab',
    presetId: 'interactive-canvas',
  },
  'sw-4-2-jeneoreitibeu-ateu': {
    labId: 'creative-art-lab',
    presetId: 'interactive-canvas',
  },
  'sw-4-2-keurieitibeu-koding': {
    labId: 'creative-art-lab',
    presetId: 'interactive-canvas',
  },

  // === 4-3. 현상을 분석하는 소프트웨어 ===
  'sw-4-3-deiteo-jeongje': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'sw-4-3-deiteo-gagong': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'sw-4-3-gicho-bunseok': {
    labId: 'data-prep-viz-lab',
    presetId: 'preprocess-iqr',
  },
  'sw-4-3-sigakhwa-bangbeop-seontaek': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'sw-4-3-hyeonsang-haeseok': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },
  'sw-4-3-gaeinjeongbo-bisikbyeol-cheori': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'sw-4-3-deiteo-pyeonhyang-jeomgeom': {
    labId: 'ethics-security-lab',
    presetId: 'bias-deid-sim',
  },
  'sw-4-3-chulcheo-pyosiwa-waegok-bangji': {
    labId: 'data-prep-viz-lab',
    presetId: 'viz-distortion-corr',
  },

  // === 4-4. 모의 실험하는 소프트웨어 ===
  'sw-4-4-montekareulro-simyulreisyeon': {
    labId: 'simulation-lab',
    presetId: 'monte-carlo-physics',
  },
  'sw-4-4-mulri-simyulreisyeon': {
    labId: 'simulation-lab',
    presetId: 'monte-carlo-physics',
  },
  'sw-4-4-selrulreo-otomata': {
    labId: 'simulation-lab',
    presetId: 'ca-agent-sir',
  },
  'sw-4-4-eijeonteu-giban-model': {
    labId: 'simulation-lab',
    presetId: 'ca-agent-sir',
  },
  'sw-4-4-gaeche-su-byeonhwa-model': {
    labId: 'simulation-lab',
    presetId: 'ca-agent-sir',
  },
  'sw-4-4-maegaebyeonsu-jojeol-silheom': {
    labId: 'simulation-lab',
    presetId: 'monte-carlo-physics',
  },

  // === 4-5. 가치를 창출하는 소프트웨어 ===
  'sw-4-5-sayongja-yogu-bunseok': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'sw-4-5-mvp': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'sw-4-5-sahoejeok-gwanjeom': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },
  'sw-4-5-gineungjeok-gwanjeom': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },
  'sw-4-5-yunrijeok-gwanjeom': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },

  // === 5-1. 프로그래밍 ===
  'cs-5-1-hamsuui-jeonguiwa-hochul': {
    labId: 'recursion-stack-lab',
    presetId: 'call-stack-trace',
  },
  'cs-5-1-hochul-seutaek': {
    labId: 'recursion-stack-lab',
    presetId: 'call-stack-trace',
  },
  'cs-5-1-jaegwi-hamsu': {
    labId: 'recursion-stack-lab',
    presetId: 'recursion-vs-iteration',
  },
  'cs-5-1-gijeo-jogeon': {
    labId: 'recursion-stack-lab',
    presetId: 'recursion-vs-iteration',
  },
  'cs-5-1-daepyo-yeje': {
    labId: 'recursion-stack-lab',
    presetId: 'recursion-vs-iteration',
  },
  'cs-5-1-silhaeng-gwajeong-bigyo': {
    labId: 'recursion-stack-lab',
    presetId: 'recursion-vs-iteration',
  },
  'cs-5-1-jungbok-hochul-munje': {
    labId: 'recursion-stack-lab',
    presetId: 'recursion-vs-iteration',
  },

  // === 5-2. 데이터 구조 ===
  'cs-5-2-stack': {
    labId: 'data-structures-lab',
    presetId: 'stack-queue',
  },
  'cs-5-2-queue': {
    labId: 'data-structures-lab',
    presetId: 'stack-queue',
  },
  'cs-5-2-wonhyeong-kyu': {
    labId: 'data-structures-lab',
    presetId: 'stack-queue',
  },
  'cs-5-2-seutaek-hwalyong': {
    labId: 'data-structures-lab',
    presetId: 'stack-queue',
  },
  'cs-5-2-kyu-hwalyong': {
    labId: 'data-structures-lab',
    presetId: 'stack-queue',
  },
  'cs-5-2-graph': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },
  'cs-5-2-tree': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },
  'cs-5-2-injeop-haengryeol': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },
  'cs-5-2-injeop-riseuteu': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },
  'cs-5-2-teuri-sunhoe': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },
  'cs-5-2-dfs': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'cs-5-2-bfs': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'cs-5-2-choedan-gyeongro': {
    labId: 'pathfinding-lab',
    presetId: 'maze-compare',
  },
  'cs-5-2-choeso-sinjang-teuri': {
    labId: 'data-structures-lab',
    presetId: 'tree-graph',
  },

  // === 5-3. 알고리즘 ===
  'cs-5-3-sangtae-gonggan': {
    labId: 'paradigm-algo-lab',
    presetId: 'backtracking-bnb',
  },
  'cs-5-3-baekteuraeking': {
    labId: 'paradigm-algo-lab',
    presetId: 'backtracking-bnb',
  },
  'cs-5-3-sangtae-gonggan-baeje-gajichigi': {
    labId: 'paradigm-algo-lab',
    presetId: 'backtracking-bnb',
  },
  'cs-5-3-branch-and-bound': {
    labId: 'paradigm-algo-lab',
    presetId: 'backtracking-bnb',
  },
  'cs-5-3-greedy': {
    labId: 'paradigm-algo-lab',
    presetId: 'greedy-vs-dp',
  },
  'cs-5-3-divide-and-conquer': {
    labId: 'sorting-lab',
    presetId: 'divide-conquer',
  },
  'cs-5-3-hapbyeong-jeongryeol': {
    labId: 'sorting-lab',
    presetId: 'divide-conquer',
  },
  'cs-5-3-kwik-jeongryeol': {
    labId: 'sorting-lab',
    presetId: 'divide-conquer',
  },
  'cs-5-3-dynamic-programming': {
    labId: 'paradigm-algo-lab',
    presetId: 'greedy-vs-dp',
  },
  'cs-5-3-memoijeisyeongwa-tabyulreisyeon': {
    labId: 'paradigm-algo-lab',
    presetId: 'greedy-vs-dp',
  },
  'cs-5-3-gibon-yeje': {
    labId: 'paradigm-algo-lab',
    presetId: 'greedy-vs-dp',
  },
  'cs-5-3-simhwa-yeje': {
    labId: 'paradigm-algo-lab',
    presetId: 'greedy-vs-dp',
  },
  'cs-5-3-sigan-bokjapdowa-gonggan-bokjapdo': {
    labId: 'search-bigo-lab',
    presetId: 'bigo-growth',
  },
  'cs-5-3-big-o': {
    labId: 'search-bigo-lab',
    presetId: 'bigo-growth',
  },
  'cs-5-3-juyo-bokjapdo': {
    labId: 'search-bigo-lab',
    presetId: 'bigo-growth',
  },
  'cs-5-3-choeseon-pyeonggyun-choeakui-gyeongu': {
    labId: 'search-bigo-lab',
    presetId: 'bigo-growth',
  },

  // === 5-4. 정보과학 프로젝트 (오픈소스 라이선스, 협업, 결과 공유 등은 none 유지) ===
  'cs-5-4-munje-balgyeon': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'cs-5-4-peurojekteu-suhaeng-gwajeong-seolgye': {
    labId: 'project-canvas-lab',
    presetId: 'project-sdgs-mvp',
  },
  'cs-5-4-gineungjeok-gwanjeom-pyeongga': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },
  'cs-5-4-yunrijeok-gwanjeom-pyeongga': {
    labId: 'project-canvas-lab',
    presetId: 'rubric-evaluation',
  },

  // === 6-1. 정보의 표현 ===
  'sys-6-1-suui-chegye': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-jinbeop-byeonhwan': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-2jinsuwa-8jinsu-16jinsu': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-ijinsu-deotsem': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-ijinsu-ppaelsem': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-ijinsu-gopsem': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-ijinsu-nanutsem': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-yangsuwa-eumsuui-pyohyeon': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-2ui-bosu': {
    labId: 'number-logic-lab',
    presetId: 'base-arithmetic',
  },
  'sys-6-1-silsu-pyohyeongwa-ocha': {
    labId: 'programming-basics-lab',
    presetId: 'types-and-arrays',
  },
  'sys-6-1-munjaui-dijiteol-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'sys-6-1-geurimui-dijiteol-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'digital-bits',
  },
  'sys-6-1-soriui-dijiteol-pyohyeon': {
    labId: 'compression-lab',
    presetId: 'lossless-vs-lossy',
  },

  // === 6-2. 컴퓨팅 시스템 ===
  'sys-6-2-nonri-daesuui-gibon-beopchik': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  'sys-6-2-nonri-yeonsan': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  'sys-6-2-jinripyo': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  'sys-6-2-nonrisik-ganryakhwa': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  'sys-6-2-kareuno-maep': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  'sys-6-2-nonri-hoero-seolgye': {
    labId: 'number-logic-lab',
    presetId: 'logic-circuit',
  },
  // 구성도에서 장치별 역할은 확인할 수 있지만 중심 장치 연결과 직접 연결을 비교할 수는 없다.
  'sys-6-2-neteuwokeu-guseong-yoso': {
    labId: 'network-lab',
    presetId: 'wired-wireless',
  },
  'sys-6-2-yuseongwa-museon-yeongyeol': {
    labId: 'network-lab',
    presetId: 'wired-wireless',
  },
  'sys-6-2-protocol': { labId: 'network-lab', presetId: 'packet-routing' },
  'sys-6-2-deiteo-songsusin': { labId: 'network-lab', presetId: 'packet-routing' },
  'sys-6-2-paekitgwa-rauting': { labId: 'network-lab', presetId: 'packet-routing' },

  // === 6-3. 운영 체제의 자원 관리 ===
  'sys-6-3-peuroseseuui-sangtae-byeonhwa': {
    labId: 'os-resource-lab',
    presetId: 'cpu-scheduling',
  },
  'sys-6-3-jawon-jeomyuwa-cpu-seukejulring': {
    labId: 'os-resource-lab',
    presetId: 'cpu-scheduling',
  },
  'sys-6-3-cpu-seukejulring-gibeop': {
    labId: 'os-resource-lab',
    presetId: 'cpu-scheduling',
  },
  'sys-6-3-fcfs': {
    labId: 'os-resource-lab',
    presetId: 'disk-scheduling',
  },
  'sys-6-3-sstf': {
    labId: 'os-resource-lab',
    presetId: 'disk-scheduling',
  },
  'sys-6-3-scan': {
    labId: 'os-resource-lab',
    presetId: 'disk-scheduling',
  },
  'sys-6-3-c-scan': {
    labId: 'os-resource-lab',
    presetId: 'disk-scheduling',
  },
  'sys-6-3-gyochak-sangtae': {
    labId: 'os-resource-lab',
    presetId: 'deadlock',
  },
  'sys-6-3-baechi-jeonryak': {
    labId: 'os-resource-lab',
    presetId: 'memory-placement',
  },
  'sys-6-3-danpyeonhwa': {
    labId: 'os-resource-lab',
    presetId: 'memory-placement',
  },
  'sys-6-3-peiji-gyoche-algorijeum': {
    labId: 'os-resource-lab',
    presetId: 'page-replacement',
  },
  'sys-6-3-gasanggieok-jangchi': {
    labId: 'os-resource-lab',
    presetId: 'page-replacement',
  },
  'sys-6-3-banip-gibeopgwa-gyoche-jeonryak': {
    labId: 'os-resource-lab',
    presetId: 'page-replacement',
  },

  // === 6-4. 운영 체제의 운용 ===
  'sys-6-4-rogeuin-gwajeong': {
    labId: 'linux-terminal-lab',
    presetId: 'file-basics',
  },
  'sys-6-4-mokrokgwa-hyeonjae-gyeongro-hwakin': {
    labId: 'linux-terminal-lab',
    presetId: 'file-basics',
  },
  'sys-6-4-direkteori-saengseong-idong-sakje': {
    labId: 'linux-terminal-lab',
    presetId: 'file-basics',
  },
  'sys-6-4-pail-boksa-ireum-byeongyeong-sakje': {
    labId: 'linux-terminal-lab',
    presetId: 'file-basics',
  },
  'sys-6-4-gibon-myeongryeongeoui-ye': {
    labId: 'linux-terminal-lab',
    presetId: 'file-basics',
  },
  'sys-6-4-sayongjawa-geurup-gwanri': {
    labId: 'linux-terminal-lab',
    presetId: 'users-permissions',
  },
  'sys-6-4-sayongja-bimilbeonho-gwanri': {
    labId: 'linux-terminal-lab',
    presetId: 'users-permissions',
  },
  'sys-6-4-pail-yuhyeonggwa-soyugwon': {
    labId: 'linux-terminal-lab',
    presetId: 'users-permissions',
  },
  'sys-6-4-pail-heogagwon': {
    labId: 'linux-terminal-lab',
    presetId: 'users-permissions',
  },
  'sys-6-4-gwanri-myeongryeongeoui-ye': {
    labId: 'linux-terminal-lab',
    presetId: 'users-permissions',
  },
  'sys-6-4-pail-apchukgwa-mukgi': {
    labId: 'linux-terminal-lab',
    presetId: 'admin-tasks',
  },
  'sys-6-4-peurogeuraem-seolchiwa-pail-wichi-geomsaek': {
    labId: 'linux-terminal-lab',
    presetId: 'admin-tasks',
  },
  'sys-6-4-rogeuaut-jongryo-jaebuting': {
    labId: 'linux-terminal-lab',
    presetId: 'admin-tasks',
  },
});

/**
 * 성취기준 묶음(`${unitId}-${groupCode}`) 단위 관련 랩 매핑.
 * 묶음 전체가 동일한 기술 체험 범위에 속하는 경우에만 등록하며,
 * 진로·윤리·저작권·성찰 등 읽기 중심 개념이 섞인 묶음은 등록하지 않는다.
 */
export const GROUP_LAB_MAP: Record<string, LabTarget> = deepFreeze({
  '1-1-A': { labId: 'network-lab', presetId: 'packet-routing' },
  '1-1-C': { labId: 'iot-physical-lab', presetId: 'physical-pwm' },
  '1-2-A': { labId: 'compression-lab', presetId: 'digital-bits' },
  '1-2-B': { labId: 'compression-lab', presetId: 'lossless-rle-huffman' },
  '1-2-C': { labId: 'crypto-lab', presetId: 'classical-ciphers' },
  '1-2-E': { labId: 'data-prep-viz-lab', presetId: 'viz-distortion-corr' },
  '1-3-B': { labId: 'sorting-lab', presetId: 'basic-compare' },
  '1-3-C': { labId: 'search-bigo-lab', presetId: 'search-compare' },
  '1-3-D': { labId: 'programming-basics-lab', presetId: 'types-and-arrays' },
  '1-3-F': { labId: 'programming-basics-lab', presetId: 'types-and-arrays' },
  '1-3-G': { labId: 'programming-basics-lab', presetId: 'control-flow-tracer' },
  '1-3-H': { labId: 'programming-basics-lab', presetId: 'oop-instances' },
  '2-1-B': { labId: 'pathfinding-lab', presetId: 'maze-compare' },
  '2-1-C': { labId: 'pathfinding-lab', presetId: 'maze-compare' },
  '2-1-D': { labId: 'pathfinding-lab', presetId: 'astar-heuristic' },
  '2-1-E': { labId: 'knowledge-logic-lab', presetId: 'rule-inference' },
  '2-2-B': { labId: 'data-prep-viz-lab', presetId: 'preprocess-iqr' },
  '2-2-D': { labId: 'regression-lab', presetId: 'stat-vs-ml-regression' },
  '2-2-E': { labId: 'classification-lab', presetId: 'decision-boundaries' },
  '2-2-F': { labId: 'clustering-lab', presetId: 'kmeans-dendrogram' },
  '2-4-A': { labId: 'project-canvas-lab', presetId: 'project-sdgs-mvp' },
  '3-1-C': { labId: 'data-prep-viz-lab', presetId: 'table-join' },
  '3-2-B': { labId: 'data-prep-viz-lab', presetId: 'preprocess-iqr' },
  '3-2-C': { labId: 'data-prep-viz-lab', presetId: 'viz-distortion-corr' },
  '3-2-D': { labId: 'data-prep-viz-lab', presetId: 'viz-distortion-corr' },
  '3-3-B': { labId: 'regression-lab', presetId: 'stat-vs-ml-regression' },
  '3-3-C': { labId: 'clustering-lab', presetId: 'kmeans-dendrogram' },
  '3-3-D': { labId: 'association-lab', presetId: 'apriori-basket' },
  '4-2-A': { labId: 'iot-physical-lab', presetId: 'physical-pwm' },
  '4-2-B': { labId: 'creative-art-lab', presetId: 'interactive-canvas' },
  '4-4-C': { labId: 'simulation-lab', presetId: 'monte-carlo-physics' },
  '4-4-D': { labId: 'simulation-lab', presetId: 'monte-carlo-physics' },
  '4-5-D': { labId: 'project-canvas-lab', presetId: 'rubric-evaluation' },
  '5-1-A': { labId: 'recursion-stack-lab', presetId: 'call-stack-trace' },
  '5-1-B': { labId: 'recursion-stack-lab', presetId: 'recursion-vs-iteration' },
  '5-1-C': { labId: 'recursion-stack-lab', presetId: 'recursion-vs-iteration' },
  '5-2-A': { labId: 'data-structures-lab', presetId: 'stack-queue' },
  '5-2-B': { labId: 'data-structures-lab', presetId: 'stack-queue' },
  '5-2-C': { labId: 'data-structures-lab', presetId: 'tree-graph' },
  '5-2-D': { labId: 'data-structures-lab', presetId: 'tree-graph' },
  '5-3-A': { labId: 'paradigm-algo-lab', presetId: 'backtracking-bnb' },
  '5-3-B': { labId: 'paradigm-algo-lab', presetId: 'backtracking-bnb' },
  '5-3-C': { labId: 'sorting-lab', presetId: 'divide-conquer' },
  '5-3-D': { labId: 'paradigm-algo-lab', presetId: 'greedy-vs-dp' },
  '5-3-E': { labId: 'search-bigo-lab', presetId: 'bigo-growth' },
});

const NONE_RESOLUTION: ConceptLabResolution = Object.freeze({
  matchLevel: 'none',
  labId: null,
  presetId: null,
  labStatus: null,
  labTitle: null,
  presetLabel: null,
});

function buildResolution(
  matchLevel: 'direct' | 'group',
  target: LabTarget,
): ConceptLabResolution {
  const lab = getLabById(target.labId);
  if (!lab) {
    return { ...NONE_RESOLUTION };
  }
  const preset = lab.presets.find((p) => p.id === target.presetId);
  if (!preset) {
    return { ...NONE_RESOLUTION };
  }
  return {
    matchLevel,
    labId: lab.id,
    presetId: preset.id,
    labStatus: lab.status,
    labTitle: lab.title,
    presetLabel: preset.label,
  };
}

export function resolveConceptLab(concept: Concept): ConceptLabResolution {
  const canonicalId = resolveConceptId(concept.id);
  if (Object.hasOwn(DIRECT_CONCEPT_MAP, canonicalId)) {
    return buildResolution('direct', DIRECT_CONCEPT_MAP[canonicalId]);
  }

  const groupKey = `${concept.unitId}-${concept.groupCode}`;
  if (Object.hasOwn(GROUP_LAB_MAP, groupKey)) {
    return buildResolution('group', GROUP_LAB_MAP[groupKey]);
  }

  return { ...NONE_RESOLUTION };
}

export function hasPlannedLabConcepts(): boolean {
  return (
    getPlannedLabs().length > 0 &&
    getAllConcepts().some(
      (concept) => resolveConceptLab(concept).labStatus === 'planned',
    )
  );
}

export function getConceptBadgeMeta(
  resolution: ConceptLabResolution,
): ConceptBadgeMeta {
  if (resolution.matchLevel === 'none' || !resolution.labStatus) {
    return {
      label: '읽기·탐구 자료',
      tone: 'neutral',
      actionable: false,
    };
  }

  if (resolution.labStatus === 'planned') {
    return {
      label: '체험 추가 예정',
      tone: 'muted',
      actionable: true,
    };
  }

  if (resolution.matchLevel === 'direct') {
    return {
      label: '맞춤 체험',
      tone: 'primary',
      actionable: true,
    };
  }

  return {
    label: '관련 랩 체험',
    tone: 'outline',
    actionable: true,
  };
}

export function resolvePresetForLab(
  labId: string,
  requestedPresetId?: string | null,
): LabPreset | undefined {
  const lab = getLabById(labId);
  if (!lab || lab.presets.length === 0) {
    return undefined;
  }
  if (requestedPresetId) {
    const matched = lab.presets.find((preset) => preset.id === requestedPresetId);
    if (matched) {
      return matched;
    }
  }
  return lab.presets[0];
}

export function getMappingStats(): {
  total: number;
  direct: number;
  group: number;
  none: number;
  readyDirectOrGroup: number;
  plannedDirectOrGroup: number;
} {
  const concepts = getAllConcepts();
  let direct = 0;
  let group = 0;
  let none = 0;
  let readyDirectOrGroup = 0;
  let plannedDirectOrGroup = 0;

  for (const concept of concepts) {
    const resolution = resolveConceptLab(concept);
    if (resolution.matchLevel === 'direct') {
      direct += 1;
    } else if (resolution.matchLevel === 'group') {
      group += 1;
    } else {
      none += 1;
    }

    if (resolution.matchLevel !== 'none') {
      if (resolution.labStatus === 'ready') {
        readyDirectOrGroup += 1;
      } else if (resolution.labStatus === 'planned') {
        plannedDirectOrGroup += 1;
      }
    }
  }

  return {
    total: concepts.length,
    direct,
    group,
    none,
    readyDirectOrGroup,
    plannedDirectOrGroup,
  };
}
