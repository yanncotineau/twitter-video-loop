# Twitter Video Loop

[➤ Install from the Chrome Web Store](https://chromewebstore.google.com/detail/twitter-video-loop/cailkkalkbclakmmpmbhckjicfapgnih)

`Twitter Video Loop` is a small Chromium extension that adds an option to loop videos in the X/Twitter video player.

![Twitter Video Loop](./docs/introduction.png)

## Features

- Adds a loop button to the X/Twitter player, styled like the other player icons.
- Lets you drag the button where you want it from the popup, or hide it.
- Can loop every video by default. You can still turn loop off on a single video.
- Works in picture-in-picture.
- Works in every language.

Works on `x.com` and `twitter.com`.

See [CHANGELOG.md](./CHANGELOG.md) for what changed in each version.

## Releases

Every push to `main` publishes a GitHub release for the version in `manifest.json`, with its notes from the changelog, and submits it to the Chrome Web Store for review. Nothing happens if that version was already sent.

## Regenerating the image above

```bash
cd scripts && npm install && npm run images
```

The preview photo is [Misty woods](https://www.rawpixel.com/image/3302432/free-photo-image-cloud-cc0-pictures-images) (CC0).
