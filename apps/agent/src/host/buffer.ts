/** Bounded FIFO: rides out short collector restarts, drops the oldest samples in long ones. */
export class SampleBuffer<T> {
  private items: T[] = [];

  constructor(private readonly capacity: number) {}

  get size(): number {
    return this.items.length;
  }

  push(item: T): void {
    this.items.push(item);
    if (this.items.length > this.capacity) this.items.shift();
  }

  /** A copy of everything waiting. Call `remove` once it has been dealt with. */
  peekAll(): T[] {
    return [...this.items];
  }

  /** Removes exactly these items, keeping anything pushed or evicted since `peekAll`. */
  remove(sent: readonly T[]): void {
    const done = new Set(sent);
    this.items = this.items.filter((item) => !done.has(item));
  }
}
