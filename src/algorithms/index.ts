import type { Instance, MstAlgorithm, Problem, Run } from '../types';
import { dijkstra } from './dijkstra';
import { edmondsKarp } from './edmondsKarp';
import { kruskal, prim } from './mst';

export function run(problem: Problem, { graph, s, t }: Instance, mst: MstAlgorithm): Run {
  if (problem === 'flow') return edmondsKarp(graph, s, t);
  if (problem === 'path') return dijkstra(graph, s, t);
  return mst === 'kruskal' ? kruskal(graph) : prim(graph, s);
}
