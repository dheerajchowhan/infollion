/**
 * Tracks precedents (cells this cell reads from) and dependents (cells that
 * read from this cell). All operations are O(edge count) or better.
 */
export class DependencyGraph {
  // ref -> set of refs it reads from
  private precedents = new Map<string, Set<string>>();
  // ref -> set of refs that read from it
  private dependents = new Map<string, Set<string>>();

  setPrecedents(ref: string, newPrecedents: Set<string>): void {
    const old = this.precedents.get(ref);
    if (old) {
      for (const p of old) {
        const ds = this.dependents.get(p);
        if (ds) {
          ds.delete(ref);
          if (ds.size === 0) this.dependents.delete(p);
        }
      }
    }
    if (newPrecedents.size === 0) {
      this.precedents.delete(ref);
    } else {
      this.precedents.set(ref, new Set(newPrecedents));
      for (const p of newPrecedents) {
        let ds = this.dependents.get(p);
        if (!ds) {
          ds = new Set();
          this.dependents.set(p, ds);
        }
        ds.add(ref);
      }
    }
  }

  getPrecedents(ref: string): Set<string> {
    return this.precedents.get(ref) ?? new Set();
  }

  getDependents(ref: string): Set<string> {
    return this.dependents.get(ref) ?? new Set();
  }

  /**
   * DFS for a cycle starting from `start`. Returns the cycle path if found
   * (e.g. ["A1", "B1", "A1"]), otherwise null.
   */
  findCycle(start: string): string[] | null {
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const stack: string[] = [];

    const dfs = (node: string): string[] | null => {
      visiting.add(node);
      stack.push(node);
      for (const next of this.precedents.get(node) ?? []) {
        if (visiting.has(next)) {
          const cycleStart = stack.indexOf(next);
          return [...stack.slice(cycleStart), next];
        }
        if (!visited.has(next)) {
          const found = dfs(next);
          if (found) return found;
        }
      }
      stack.pop();
      visiting.delete(node);
      visited.add(node);
      return null;
    };

    return dfs(start);
  }

  /**
   * Returns `start` plus all transitive dependents in topological order
   * (each cell appears after every cell it depends on within the subset).
   */
  topoOrderFromDependents(start: string): string[] {
    // Collect the descendant subset (cells that depend on `start`, transitively).
    const subset = new Set<string>([start]);
    const queue = [start];
    while (queue.length) {
      const cur = queue.shift()!;
      for (const dep of this.dependents.get(cur) ?? []) {
        if (!subset.has(dep)) {
          subset.add(dep);
          queue.push(dep);
        }
      }
    }

    // Topological sort within the subset using DFS post-order.
    const order: string[] = [];
    const seen = new Set<string>();
    const visit = (node: string) => {
      if (seen.has(node)) return;
      seen.add(node);
      for (const p of this.precedents.get(node) ?? []) {
        if (subset.has(p)) visit(p);
      }
      order.push(node);
    };
    for (const node of subset) visit(node);
    return order;
  }

  removeNode(ref: string): void {
    this.setPrecedents(ref, new Set());
    // Note: we keep dependents' references — they will produce #REF when re-evaluated.
  }

  clear(): void {
    this.precedents.clear();
    this.dependents.clear();
  }
}
