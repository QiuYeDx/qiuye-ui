# QIUYE-UI-PIT-0025: Dialog steals focus back on close

## Area

Frontend / Focus management

## Triggers

ScrollableDialog, controlled dialog without `DialogTrigger`, `onCloseAutoFocus`,
"insert into input" actions that close the dialog and focus another field

## Symptoms

The action closes the dialog and focuses an input, but a moment later the focus
jumps back to the button that opened the dialog.

## Root cause

Radix fires `onCloseAutoFocus` when the content unmounts, after the exit
animation. By then the caller may already have moved the focus on purpose, and
restoring the previous element unconditionally overwrites it.

## Do

- Before restoring, check `document.activeElement`. If it is neither `body` nor
  inside the closing container, call `preventDefault()` and leave it alone.
- Otherwise return the focus to the element that was active before opening.

## Avoid

- Restoring the focus unconditionally.
- Testing only the close button, Escape and the overlay; they all pass.

## Validation

Close with the button, Escape and the overlay: focus returns to the opener.
Close and focus an input in `requestAnimationFrame`, by mouse and by keyboard:
focus stays in the input. Close while opening another dialog: focus stays there.

## Related files

`components/qiuye-ui/scrollable-dialog.tsx` (`handleCloseAutoFocus`).
