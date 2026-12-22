# QIUYE-UI-PIT-0024: Only the first trackpad swipe is recognized

## Area

Frontend / Wheel gestures

## Triggers

ImageViewerGroup, Mac trackpad, horizontal two-finger swipe, `wheel` events,
one step per swipe, idle-gap debounce

## Symptoms

The first swipe switches once and every following swipe does nothing. It works
again only after a pause, or after closing and reopening the lightbox.

## Root cause

macOS keeps sending momentum `wheel` events for about a second after the
fingers lift, and browsers do not expose the gesture phase. If a new swipe is
detected only by "no events for N ms", consecutive swipes never leave a gap and
the lock is never released.

## Do

- Momentum only slows down: after a step, wait until the speed clearly drops
  from its peak, then treat a speed increase or a reversal as a new swipe.
- Estimate speed over a short time window. Chrome coalesces events, so a single
  `deltaX` can differ by a factor of two from its neighbours.
- While swiping, ignore only a few pixels of vertical jitter. Let real vertical
  scrolling through at once, otherwise zooming gets locked as well.

## Avoid

- Unlocking by idle time alone.
- Testing just one swipe with a short tail.

## Validation

Replay event series with momentum: one swipe plus a one-second tail switches
once; five swipes 350 / 500 / 700 ms apart switch five times; a reversed swipe
responds immediately.

## Related files

`components/qiuye-ui/image-viewer.tsx` (`createWheelSwipeDetector`),
`components/qiuye-ui/carousel.tsx` (similar momentum handling).
