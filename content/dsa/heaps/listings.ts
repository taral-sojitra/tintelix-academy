/** Lesson 14's listings, with site markers (LLD §12). Heaps are written out in full rather than with a library. */
const tsSwap = `  const swap = (a: number, b: number) => ([heap[a], heap[b]] = [heap[b], heap[a]]);`;
const tsUp = `  function up(i: number) {
    while (i > 0 && heap[i] < heap[(i - 1) >> 1]) {
      swap(i, (i - 1) >> 1); // @up
      i = (i - 1) >> 1;
    }
  }`;
const tsDown = `  function down(i: number) {
    while (true) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < heap.length && heap[l] < heap[m]) m = l;
      if (r < heap.length && heap[r] < heap[m]) m = r;
      if (m === i) return;
      swap(i, m); // @down
      i = m;
    }
  }`;
const pyUp = `    def up(i):
        while i > 0 and heap[i] < heap[(i - 1) // 2]:
            p = (i - 1) // 2
            heap[i], heap[p] = heap[p], heap[i]  # @up
            i = p`;
const pyDown = `    def down(i):
        while True:
            l, r, m = 2 * i + 1, 2 * i + 2, i
            if l < len(heap) and heap[l] < heap[m]:
                m = l
            if r < len(heap) and heap[r] < heap[m]:
                m = r
            if m == i:
                return
            heap[i], heap[m] = heap[m], heap[i]  # @down
            i = m`;

export const listings = {
  push: {
    ts: `export function buildHeap(nums: number[]): number[] { // @start
  const heap: number[] = [];
${tsSwap}
${tsUp.replace("// @up", "// @up @changed")}
  for (const x of nums) {
    heap.push(x); // @push
    up(heap.length - 1);
  }
  return heap; // @done
}`,
    py: `def build_heap(nums):  # @start
    heap = []
${pyUp.replace("# @up", "# @up @changed")}
    for x in nums:
        heap.append(x)  # @push
        up(len(heap) - 1)
    return heap  # @done`,
  },
  pop: {
    ts: `export function popAll(nums: number[]): number[] {
  const heap: number[] = [];
${tsSwap}
${tsUp.replace(" // @up", "")}
${tsDown.replace("// @down", "// @down @changed")}
  for (const x of nums) {
    heap.push(x);
    up(heap.length - 1);
  }
  const out: number[] = []; // @start
  while (heap.length) {
    out.push(heap[0]);
    const last = heap.pop()!;
    if (heap.length) heap[0] = last; // @take
    down(0);
  }
  return out; // @done
}`,
    py: `def pop_all(nums):
    heap = []
${pyUp.replace("  # @up", "")}
${pyDown.replace("# @down", "# @down @changed")}
    for x in nums:
        heap.append(x)
        up(len(heap) - 1)
    out = []  # @start
    while heap:
        out.append(heap[0])
        last = heap.pop()
        if heap:
            heap[0] = last  # @take
        down(0)
    return out  # @done`,
  },
  scan: {
    ts: `export function findKthLargest(nums: number[], k: number): number | null { // @start
  if (k > nums.length) return null; // @done
  const taken = new Array<boolean>(nums.length).fill(false);
  let best = -1;
  for (let pass = 0; pass < k; pass++) {
    best = -1;
    for (let i = 0; i < nums.length; i++) {
      if (!taken[i] && (best < 0 || nums[i] > nums[best])) best = i; // @scan
    }
    taken[best] = true; // @take
  }
  return nums[best]; // @done
}`,
    py: `def find_kth_largest(nums, k):  # @start
    if k > len(nums):
        return None  # @done
    taken = [False] * len(nums)
    best = -1
    for _ in range(k):
        best = -1
        for i in range(len(nums)):
            if not taken[i] and (best < 0 or nums[i] > nums[best]):  # @scan
                best = i
        taken[best] = True  # @take
    return nums[best]  # @done`,
  },
  "top-k": {
    ts: `export function findKthLargest(nums: number[], k: number): number | null { // @start
  const heap: number[] = []; // the k biggest so far, the smallest of them on top
${tsSwap}
${tsUp}
${tsDown}
  for (const x of nums) {
    if (heap.length < k) {
      heap.push(x); // @push
      up(heap.length - 1);
    } else if (x <= heap[0]) {
      continue; // @skip
    } else {
      heap[0] = x; // @replace @changed
      down(0);
    }
  }
  return heap.length === k ? heap[0] : null; // @done
}`,
    py: `def find_kth_largest(nums, k):  # @start
    heap = []  # the k biggest so far, the smallest of them on top
${pyUp}
${pyDown}
    for x in nums:
        if len(heap) < k:
            heap.append(x)  # @push
            up(len(heap) - 1)
        elif x <= heap[0]:
            continue  # @skip
        else:
            heap[0] = x  # @replace @changed
            down(0)
    return heap[0] if len(heap) == k else None  # @done`,
  },
};
