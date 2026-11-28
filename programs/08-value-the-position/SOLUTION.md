# Solution: Value the position at its worst

## Price bands and stale updates

`read_band` asks the Pyth receiver account for the configured feed and maximum age. It converts the signed price and confidence interval to six decimal USD units. A negative price, zero-or-negative lower bound, overflow, wrong feed, or update older than `max_price_age` is rejected. Collateral is valued at the low end and debt at the high end, which avoids borrowing against optimistic uncertainty.

## Borrow and liquidation lines

Borrow adds the requested amount to current debt before checking it. It permits debt value only up to `borrow_ltv_bps` of conservative collateral value. Liquidation uses the same harmful price ends but a higher `liquidation_ltv_bps` threshold. The gap gives a position room between the two lines: new borrowing is blocked before the protocol permits liquidation. Liquidation has no borrow-only rule; when the position crosses its line, a liquidator repays the whole debt and receives all posted collateral. Token transfers and state changes are atomic.

## The market's own average

The market stores a collateral price average and its last update time. Borrow and liquidation update it toward the latest Pyth midpoint in proportion to elapsed time, capped at the five-minute averaging window. Borrow collateral value uses the lower of the current Pyth low and this stored average. A sudden upward price jump therefore cannot immediately expand borrowing capacity; a price decrease still constrains value immediately through the Pyth low. Liquidation uses current conservative bands rather than the average so a genuine loss in collateral value is not masked by smoothing.

## Limits and recovery

Stale Pyth data blocks both borrowing and liquidation rather than silently using an old price. Anyone can publish a fresh update to the configured feed; once fresh data is available, the instructions can proceed. The market does not trust Pyth's EMA as its protocol average: it maintains its own state and update rule.
