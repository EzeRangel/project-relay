# ADR 0001: Timestamps in Business Timezone

**Status:** Accepted

## Context

The `appointments` table stores `startsAt` and `endsAt` as `timestamp` (without timezone). The `businesses` table has a `timezone` column (default `America/Mazatlan`). The `business_schedules` table defines operating hours using `time` columns in local time.

We needed to decide how to store appointment timestamps: in UTC (the conventional approach) or in the business's local timezone.

Two competing forces:
- UTC is the standard for storing future timestamps across timezones
- The schedules are defined in local time, and slot validation logic needs to compare appointment times against schedule times

## Decision

Store appointment timestamps in the business's local timezone (not UTC).

Slot validation operates entirely in local time:
1. Extract `weekday` and `time` from the proposed `startsAt`
2. Query `business_schedules` for that weekday
3. Compare `startTime` ≤ `time` < `endTime`

This avoids timezone math (including DST edge cases) in every slot validation check. UTC conversion is only performed at API boundaries if a client needs it.

## Consequences

**Positive:**
- Slot validation is a simple local-time comparison, no DST ambiguity
- Schedule and appointment data share the same time reference
- Code is simpler and easier to reason about during debugging

**Negative:**
- If a business changes timezone, all existing appointments must be reinterpreted
- Different businesses operating in different timezones store timestamps in different references — cross-business queries (if needed later) require per-row timezone knowledge
- Not the conventional UTC approach, which may surprise future maintainers
