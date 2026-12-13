import type { ProblemDefinition } from '@/types/trace';

export const PROBLEMS: ProblemDefinition[] = [
  {
    id: 'gradient-descent',
    title: 'Gradient Descent 1D',
    subtitle: 'Minimize f(w) = (w - 2)² via iterative updates',
    difficulty: 'Easy',
    type: 'gradient-descent',
    description:
      'Optimize scalar parameter w starting from 0.0 to minimize the convex quadratic loss (w - 2)². Observe how the gradient sign drives w toward the minimum at w = 2.0.',
    starterCode: `w = 0.0
for step in range(100):
    loss = (w - 2) ** 2
    grad = 2 * (w - 2)
    w -= 0.1 * grad`,
    passCondition: {
      metric: 'loss',
      op: '<',
      target: 0.001,
      description: 'Final loss < 0.001',
    },
    tags: ['Optimization', 'Calculus', '1D'],
  },
  {
    id: 'linear-regression',
    title: 'Linear Regression',
    subtitle: 'Fit y = w·x + b with MSE gradient descent',
    difficulty: 'Easy',
    type: 'linear-regression',
    description:
      'Fit a 1D linear model y_pred = w * X + b to noisy observations using batch gradient descent on Mean Squared Error (MSE).',
    starterCode: `np.random.seed(42)
X = np.linspace(-2.0, 2.0, 32)
y = 1.8 * X + 0.7 + np.random.normal(0, 0.3, size=X.shape)

w = -1.2
b = -1.5
lr = 0.08

for step in range(60):
    y_pred = w * X + b
    err = y_pred - y
    loss = float(np.mean(err ** 2))
    dw = float(2 * np.mean(err * X))
    db = float(2 * np.mean(err))
    w -= lr * dw
    b -= lr * db`,
    passCondition: {
      metric: 'loss',
      op: '<',
      target: 0.2,
      description: 'Final MSE loss < 0.20',
    },
    tags: ['Regression', 'MSE', 'NumPy'],
  },
  {
    id: 'kmeans',
    title: 'K-Means Clustering',
    subtitle: 'Partition 2D points into K=3 clusters',
    difficulty: 'Medium',
    type: 'kmeans',
    description:
      'Iteratively assign 2D points to their nearest centroid and recompute cluster centers until inertia converges.',
    starterCode: `np.random.seed(7)
c1 = np.random.randn(20, 2) * 0.45 + np.array([-2.0, -1.5])
c2 = np.random.randn(20, 2) * 0.45 + np.array([2.0, -1.2])
c3 = np.random.randn(20, 2) * 0.45 + np.array([0.0, 2.0])
X = np.vstack([c1, c2, c3])

centroids = np.array([[-2.8, 2.2], [2.5, 2.0], [0.2, -2.5]])

for step in range(15):
    dists = np.linalg.norm(X[:, None, :] - centroids[None, :, :], axis=2)
    labels = np.argmin(dists, axis=1)
    inertia = float(np.sum(np.min(dists, axis=1) ** 2))
    new_centroids = np.array([
        X[labels == k].mean(axis=0) if np.any(labels == k) else centroids[k]
        for k in range(3)
    ])
    centroids = new_centroids`,
    passCondition: {
      metric: 'inertia',
      op: '<',
      target: 50,
      description: 'Final inertia < 50.0',
    },
    tags: ['Unsupervised', 'Clustering', 'NumPy'],
  },
];
