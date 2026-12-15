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
    starterCodes: {
      javascript: `let w = 0.0;
for (let step = 0; step < 100; step++) {
  const loss = (w - 2) ** 2;
  const grad = 2 * (w - 2);
  w -= 0.1 * grad;
}`,
      typescript: `let w: number = 0.0;
for (let step = 0; step < 100; step++) {
  const loss: number = (w - 2) ** 2;
  const grad: number = 2 * (w - 2);
  w -= 0.1 * grad;
}`,
      cpp: `#include <iostream>
#include <iomanip>
int main() {
    double w = 0.0;
    for (int step = 1; step <= 60; ++step) {
        double loss = (w - 2.0) * (w - 2.0);
        double grad = 2.0 * (w - 2.0);
        std::cout << std::fixed << std::setprecision(4)
                  << "step=" << step << " w=" << w << " grad=" << grad << " loss=" << loss << std::endl;
        w -= 0.1 * grad;
    }
    return 0;
}`,
      rust: `fn main() {
    let mut w: f64 = 0.0;
    for step in 1..=60 {
        let loss = (w - 2.0).powi(2);
        let grad = 2.0 * (w - 2.0);
        println!("step={} w={:.4} grad={:.4} loss={:.4}", step, w, grad, loss);
        w -= 0.1 * grad;
    }
}`,
      go: `package main
import "fmt"
func main() {
    w := 0.0
    for step := 1; step <= 60; step++ {
        loss := (w - 2.0) * (w - 2.0)
        grad := 2.0 * (w - 2.0)
        fmt.Printf("step=%d w=%.4f grad=%.4f loss=%.4f\\n", step, w, grad, loss)
        w -= 0.1 * grad
    }
}`,
    },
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
  {
    id: 'universal-sandbox',
    title: 'Universal Sandbox',
    subtitle: 'Real-time state visualizer for any language',
    difficulty: 'Easy',
    type: 'universal',
    description:
      'Write algorithms in Python, JavaScript, TypeScript, C++, C, Rust, Go, Java, Ruby, PHP, or Shell. Loops and stdout key=value / JSON lines stream live to the visualizer.',
    starterCode: `arr = [8, 3, 11, 2, 9, 5, 14, 1]
n = len(arr)
for step in range(n):
    for j in range(0, n - step - 1):
        if arr[j] > arr[j + 1]:
            arr[j], arr[j + 1] = arr[j + 1], arr[j]
    swaps_left = n - step - 1`,
    starterCodes: {
      javascript: `const arr = [8, 3, 11, 2, 9, 5, 14, 1];
for (let step = 0; step < arr.length; step++) {
  for (let j = 0; j < arr.length - step - 1; j++) {
    if (arr[j] > arr[j + 1]) {
      [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
    }
  }
  const sorted_prefix = step + 1;
}`,
      typescript: `const arr: number[] = [8, 3, 11, 2, 9, 5, 14, 1];
for (let step = 0; step < arr.length; step++) {
  for (let j = 0; j < arr.length - step - 1; j++) {
    if (arr[j] > arr[j + 1]) {
      [arr[j], arr[j + 1]] = [arr[j + 1], arr[j]];
    }
  }
  const sorted_prefix: number = step + 1;
}`,
      cpp: `#include <iostream>
#include <cmath>
int main() {
    double x = 3.0;
    for (int step = 1; step <= 25; ++step) {
        double fx = x * x - 2.0;
        double grad = 2.0 * x;
        std::cout << "step=" << step << " x=" << x << " loss=" << std::abs(fx) << std::endl;
        x -= fx / grad;
    }
    return 0;
}`,
      c: `#include <stdio.h>
#include <math.h>
int main() {
    double x = 3.0;
    for (int step = 1; step <= 25; ++step) {
        double fx = x * x - 2.0;
        printf("step=%d x=%.4f loss=%.4f\\n", step, x, fabs(fx));
        x -= fx / (2.0 * x);
    }
    return 0;
}`,
      rust: `fn main() {
    let mut a: u64 = 0;
    let mut b: u64 = 1;
    for step in 1..=20 {
        println!("step={} fib={} prev={}", step, a, b);
        let next = a + b;
        a = b;
        b = next;
    }
}`,
      go: `package main
import "fmt"
func main() {
    a, b := 0, 1
    for step := 1; step <= 20; step++ {
        fmt.Printf("step=%d fib=%d next=%d\\n", step, a, b)
        a, b = b, a+b
    }
}`,
      java: `public class Main {
    public static void main(String[] args) {
        double x = 4.0;
        for (int step = 1; step <= 20; step++) {
            double loss = (x - 1.5) * (x - 1.5);
            System.out.printf("step=%d x=%.4f loss=%.4f%n", step, x, loss);
            x -= 0.2 * 2.0 * (x - 1.5);
        }
    }
}`,
      ruby: `w = -2.0
(1..30).each do |step|
  loss = (w - 1.0) ** 2
  puts "step=#{step} w=#{w.round(4)} loss=#{loss.round(4)}"
  w -= 0.15 * 2.0 * (w - 1.0)
end`,
      php: `<?php
$w = -2.0;
for ($step = 1; $step <= 30; $step++) {
    $loss = ($w - 1.0) ** 2;
    echo "step=$step w=" . round($w, 4) . " loss=" . round($loss, 4) . "\\n";
    $w -= 0.15 * 2.0 * ($w - 1.0);
}`,
      shell: `1..15 | ForEach-Object {
    $step = $_
    $val = [Math]::Round([Math]::Sin($step * 0.4), 4)
    $loss = [Math]::Round([Math]::Exp(-$step * 0.2), 4)
    Write-Output "step=$step val=$val loss=$loss"
}`,
    },
    passCondition: {
      metric: 'loss',
      op: '<',
      target: 999999,
      description: 'Open sandbox · Any language & metric',
    },
    tags: ['Universal', 'Multi-Language'],
  },
];
