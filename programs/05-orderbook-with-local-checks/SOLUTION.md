# Solution: Orderbook with local checks

## Placement costs

The client may walk the order list off-chain to find a hint, which costs O(n) reads for n open orders. On-chain placement reads the free-list head, the hinted cell, and at most its immediate successor, then changes a constant number of links. Its compute and account-data work are O(1) with respect to the number of orders. The fixed 64-cell array keeps the account size and the upper bound on the book explicit.

## Neighbor checks

For a head insertion (`None`), the new price must be strictly greater than the current head, unless the book is empty. For any other hint, the hinted cell must be in range, alive, and priced at least as high as the new order. Its next cell must be empty or in range, alive, linked back to the hint, and strictly cheaper than the new order. A head also must have no predecessor. These comparisons reject wrong positions and hints that became stale after another insertion. Equal-price orders are placed after the existing equal-price run, preserving arrival order.

## Capacity and funds

There are 64 cells because the account is preallocated as a zero-copy fixed array. A full book returns `BookFull`; it never scans or grows dynamically. Every accepted order must have positive size and transfers that size into the vault before its cell is linked. Failed instructions roll the transfer back atomically. This prevents free zero-size orders from filling the book. Cancellation relinks both neighbors, returns the locked amount, and puts the cell at the free-list head for reuse.

If placement walked the whole list, an attacker could fill the book and make every later insertion pay an O(n) compute cost. Hints move the search to the client, while bounded local checks cap on-chain work even if a client supplies a bad hint.
