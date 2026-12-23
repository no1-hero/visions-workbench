# Quicken CT timing

Evidence: Hero confirmed that a recipient already acting gets its next turn only
after finishing that turn. [VV’s live-PvP guide](https://docs.google.com/document/d/1ghHgy4EoP6pSKWZeWxhQJpMKmQStlNPOAvg2KdQHnM8/edit?tab=t.0#heading=h.a4ofue80goo9)
documents release priority, ready CT matching and cast order:
- The archive supplies cast speed; the shared charge clock handles adjustments.
- Due casts resolve before unit turns. At release, Quicken fills the recipient to
  100 CT or matches the highest CT already ready that tick. It queues a turn ahead
  of natural readiness, in Quicken resolution order rather than AGI order.
- Two grants before the same recipient acts queue only one turn. A later release
  can queue another after the first is spent. A current-turn grant does not change
  the current CT; it is consumed after the recipient finishes facing.
- A unit taking its natural turn before release can act again at release. Natural
  readiness on the release tick itself is not a second turn.

The focused Time Mage checks exercise the real Quicken action and action-order
preview, including VV's 104 CT example and the same-tick/separate-tick distinction.
The existing global CT overflow setting was not changed. These are simulator
execution checks, not a new live-game observation.
