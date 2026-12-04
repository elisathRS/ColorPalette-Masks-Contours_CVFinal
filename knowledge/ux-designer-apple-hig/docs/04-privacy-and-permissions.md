# Privacy and permission requests (Apple HIG)

**Source:** HIG *Privacy*: https://developer.apple.com/design/human-interface-guidelines/privacy

## What the HIG says
- "**Request access only to data that you actually need.** Asking for more data than a feature needs — or asking for data before a person shows interest in
  the feature — can make it hard for people to trust your app."
- "**Request permission only when your app clearly needs access** … Ideally, wait to request permission until people actually use an app feature".
- "Be transparent about how your app collects and uses people's data." "**Process data on the device where possible.**"
- Purpose strings: "a brief, complete sentence that's straightforward, specific, and easy to understand. Use sentence case, avoid passive voice, and include
  a period at the end." A good example is "The app records during the night to detect snoring sounds." A bad one is "Microphone access is needed for a
  better experience."

## Applied
- The camera prompt appears only after the user taps **Use camera**. The line under the button (our "purpose string"): "The camera takes one photo to
  find its colors. It never leaves this device."
- Persistent storage (`navigator.storage.persist()`) is requested only after the first save.
- The privacy line in the footer: "Photos and palettes stay on this device." It's true by design (no servers).
