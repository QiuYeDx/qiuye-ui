# QIUYE-UI-PIT-0023: `layoutId` transitions drift when a parent is zoomed or panned

## Area

Frontend / Motion layout projection

## Triggers

ImageViewer, lightbox, shared element, `layoutId` inside a `motion.div` with
`x` / `y` / `scale`, closing while zoomed, swipe to dismiss

## Symptoms

The exiting element jumps sideways by up to ~200px before heading back, or
ends far away from its target; the two crossfading copies are visibly apart.

## Root cause

The exiting copy does not track its parent's transform correctly: while the
parent animates it is one frame behind, and with a constant parent transform
it is not compensated at all. Resetting the transform first avoids the drift
but delays closing and makes swipe-to-dismiss return to the centre.

## Do

- Measure the thumbnail and animate the zoom layer's own `x` / `y` / `scale` to
  it, hiding the thumbnail meanwhile (see `ImageLightbox` in `image-viewer.tsx`).

## Validation

Record both rects every frame while closing from a zoomed, panned state: the
position must move monotonically towards the thumbnail.
