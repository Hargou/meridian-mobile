/** One ready item, filled while the player looks at the current card. */
export class PrefetchQueue<T> {
  private ready: T | null = null;
  private pending: Promise<T | null> | null = null;
  private generation = 0;

  peek(): T | null {
    return this.ready;
  }

  clear() {
    this.generation += 1;
    this.ready = null;
    this.pending = null;
  }

  prime(load: () => Promise<T | null>) {
    if (this.ready || this.pending) return;
    const generation = this.generation;
    this.pending = load()
      .then((item) => {
        if (generation !== this.generation) return null;
        this.ready = item;
        this.pending = null;
        return item;
      })
      .catch(() => {
        if (generation === this.generation) this.pending = null;
        return null;
      });
  }

  async take(load: () => Promise<T | null>): Promise<T | null> {
    if (this.ready) {
      const item = this.ready;
      this.ready = null;
      return item;
    }
    if (this.pending) {
      const item = await this.pending;
      if (this.ready === item) this.ready = null;
      if (item) return item;
    }
    return load();
  }
}
