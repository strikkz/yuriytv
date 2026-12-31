# YuriyTV

An Android TV app for watching free live TV: Russian-language national, news, sports, knowledge, kids and music channels, plus a separate section with Lithuanian channels. The interface is in Russian.

- Channel lists are taken at every start from the open catalogues [iptv-org](https://github.com/iptv-org/iptv) and [Free-TV](https://github.com/Free-TV/IPTV). The app itself contains no streams.
- Streams are checked in the background; working ones are tried first, channels that do not answer are dimmed.
- Several streams per channel with automatic and manual switching.
- Last 10 channels, favourites, search, full control with the remote.
- In-app updates from the Releases page of this repository.

Remote control while watching: arrows change the channel, OK opens the last channels and the choice of stream, Back returns to the list.

## How it works

The interface is a local web page (`app/src/main/assets`) in a thin Android shell. `Relay.java` is a small server that listens only on 127.0.0.1 and passes streams through with the headers a channel requires. Playback: [hls.js](https://github.com/video-dev/hls.js) and [Shaka Player](https://github.com/shaka-project/shaka-player) (both Apache 2.0).

The APK is built by GitHub Actions on every push to `main` and published on the Releases page.
