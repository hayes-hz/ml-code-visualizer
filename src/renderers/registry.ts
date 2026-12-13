import type { ComponentType } from 'react';
import type { ProblemType, TraceFrame } from '@/types/trace';

export interface VisualizerRendererProps {
  frame: TraceFrame;
  allFrames: TraceFrame[];
  currentIndex: number;
}

export type VisualizerRendererComponent = ComponentType<VisualizerRendererProps>;

const rendererRegistry = new Map<ProblemType, VisualizerRendererComponent>();

export function registerRenderer(
  type: ProblemType,
  component: VisualizerRendererComponent
): void {
  rendererRegistry.set(type, component);
}

export function getRenderer(type: ProblemType): VisualizerRendererComponent | undefined {
  return rendererRegistry.get(type);
}

export function listRendererTypes(): ProblemType[] {
  return Array.from(rendererRegistry.keys());
}
