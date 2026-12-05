/** The items in consecutive groups of at most `batchSize`, in order. */
export function splitIntoBatches<Item>(items: readonly Item[], batchSize: number): Item[][] {
  const batches: Item[][] = [];

  for (let start = 0; start < items.length; start += batchSize) {
    batches.push(items.slice(start, start + batchSize));
  }

  return batches;
}
