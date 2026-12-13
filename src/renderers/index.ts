import { GradientDescentRenderer } from './GradientDescentRenderer';
import { KMeansRenderer } from './KMeansRenderer';
import { LinearRegressionRenderer } from './LinearRegressionRenderer';
import { registerRenderer } from './registry';

export function registerBuiltInRenderers(): void {
  registerRenderer('gradient-descent', GradientDescentRenderer);
  registerRenderer('linear-regression', LinearRegressionRenderer);
  registerRenderer('kmeans', KMeansRenderer);
}

export * from './registry';
export * from './LossCurve';
