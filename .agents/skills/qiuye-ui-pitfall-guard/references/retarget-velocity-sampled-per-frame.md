# QIUYE-UI-PIT-0021: Retargeting a spring several times per frame must not read getVelocity()

## Area

Frontend / Motion physics

## Triggers

`MotionValue.getVelocity()`, `jump()` / `set()` to rebase coordinates before a
new `animate()`, hover targets smaller than the pointer travel per frame
(MorphTooltip contribution heatmap), high report-rate mice

## Symptoms

Sweeping quickly across a dense grid makes the bubble fly thousands of pixels
away. Moving one target every 35ms or slower looks perfect, so ordinary sweep
tests pass.

## Root cause

`getVelocity()` is the difference between the last two writes. Within one
frame those writes include the coordinate rebase (hundreds of px) or are less
than 1ms apart, so the "velocity" reaches 10^4-10^5 px/s. It feeds the next
spring, whose value feeds the next read: the error compounds. Plain
`animate(value, target)` inherits the same velocity and also overshoots.

`visualDuration` / `duration` springs are not a fix: newer Motion (checked in
12.43) drops their initial velocity, so every retarget stalls instead.

## Do

- Sample value and velocity once per frame in `frame.postRender`, and shift the
  sampled value together with every rebase (`glideTo` / `seatMorph` in
  `components/qiuye-ui/morph-tooltip.tsx`).
- Pass `velocity` explicitly, with `stiffness` / `damping` springs, and a
  negative `delay` for the time since the sample.

## Avoid

- Reading `getVelocity()` after a `jump()` / `set()` in the same frame.

## Validation

Dispatch pointer moves every 1-8ms in wide sine sweeps over the heatmap and
check that the bubble never leaves the area spanned by the targets. Measure
ripple with the rAF timestamp on a production build, not `performance.now()`
in dev.
