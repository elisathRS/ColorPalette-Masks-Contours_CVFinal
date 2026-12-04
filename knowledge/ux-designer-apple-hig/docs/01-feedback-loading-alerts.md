# Feedback, loading and alerts (Apple HIG)

**Sources**
- HIG *Feedback*: https://developer.apple.com/design/human-interface-guidelines/feedback
- HIG *Loading*: https://developer.apple.com/design/human-interface-guidelines/loading
- HIG *Alerts*: https://developer.apple.com/design/human-interface-guidelines/alerts

## What the HIG says
- Feedback communicates "The current status of something · The success or failure of an important task or action · A warning about an action that can
  have negative consequences · An opportunity to correct a mistake". "The most effective feedback tends to match the significance of the information to
  the way it's delivered": status is passive, but "a warning about possible data loss needs to interrupt people".
- "**Make sure all feedback is accessible.** … provide feedback using color, text, sound, and haptics". "Consider integrating status feedback into your
  interface", near the items it describes.
- Loading: "**Show something as soon as possible.** If you make people wait for loading to complete before displaying anything, they can interpret the lack
  of content as a problem". "Let people do other things in your app … while they wait". Use "a determinate progress indicator when you know how long
  loading will take, and … an indeterminate progress indicator when you don't."
- Alerts: "**Use alerts sparingly.**" "Avoid using an alert merely to provide information." "**Avoid displaying alerts for common, undoable actions, even
  when they're destructive.** … they can undo the action. In comparison, when people take an uncommon destructive action that they can't undo, it's
  important to display an alert". "Avoid showing an alert when your app starts."

## Applied
- OpenCV loading (~0.4–2 s): the photo picker is usable at once; "Preparing color engine…" appears inline only if the user is waiting on it.
- Extraction: an indeterminate inline indicator plus text in a `role="status"` region. Every wait has a timeout that leads to an error state with an action.
- Deleting a palette: **no confirmation alert. Delete immediately and offer Undo** (toast, 6 s). "Delete all palettes" is uncommon and can't be undone,
  so it gets an alert.
- No alert on launch. A blocked DB or old version shows a banner with an action.
