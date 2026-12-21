# Meridian Mobile

A native iOS and Android client for [Meridian](https://github.com/Hargou/meridian-photo-game), the multiplayer TimeGuessr and photo-roulette game. It talks to the live server at `https://meridian-production-c7d2064e.up.railway.app`, so a phone and a browser can sit in the same room.

The look matches the web game: cream `#efeae0`, charcoal `#14120e`, and vermilion `#c8372d`.

## Play

1. Enter your name.
2. Create a room (rounds, a timer from 5–600 seconds or off, and the optional “guess who took it” bonus), join with a code, or play the demo.
3. In the lobby, open **Photo Roulette**. The app asks once for full photo library access, then pulls a random photo from the whole camera roll — including the date and the GPS the camera saved. A large library shows how far the draw has walked. An iCloud photo shows **Downloading from iCloud…**, and a photo that will not download is skipped.
4. The card says **Date saved** and **Place saved**, or **Needs a date** and **Needs Quick edit**. **Accept** uploads it. **Skip** draws another. If a photo has no place, **Quick edit** searches `/api/geocode` or drops a pin on the map. **Surprise blind draw** uploads geotagged photos without showing them.
5. If you only grant limited photo access, use **Choose a photo**.
6. The host starts the game. Each round: pinch or tap **Zoom** on the photo, drop a pin, set the date and time, and **Lock in**. The year slider stays inside the room’s `minYear` and `maxYear`. If every photo is from the same year, the year stays fixed. **Expand** on the Play map, the reveal map, and manual place tagging opens the same map fullscreen, with **Done** to close. The pin stays put, and the Play countdown stays on screen. A tap drops the pin. A drag pans the map. The reveal shows the true pin, every guess, and the lines between them.

## Two phones, or a phone and the website

Use this when you and a partner are testing on real iPhones.

1. Install [Expo Go](https://expo.dev/go) on both phones. The build must match this project’s Expo SDK.
2. On the computer, from this folder:

```bash
npm install
npx expo start --tunnel
```

`--tunnel` is the one to use when the phones are not on the same Wi-Fi as the computer, or when one phone is on cellular. Scan the QR code with the iPhone camera. Both phones open the same Meridian client.

3. Player A enters a name and taps **Create a room**. Turn on **Guess the owner** if you want the +1,000 name bonus. With two players, the Who tab asks whether the other person took the photo.
4. In the lobby, tap **Share** and send the message in iMessage. It contains the room code and the live web link:

`https://meridian-production-c7d2064e.up.railway.app/?room=CODE`

**Copy code** copies just the code.

5. Player B can join in either of these ways:
   - In Expo Go, type the code, or open `meridian://room/CODE`. The Join screen fills in the code. If Meridian already knows the name, it joins as soon as the link opens. A new player types a name and taps **Join room**.
   - In Safari, open the web link. The website and Expo Go share the same room, photos, and guesses. One person can play in Expo Go while the other plays in the browser.

6. Each player adds photos with Photo Roulette, then the host taps **Start**. Allow full photo access when iOS asks, otherwise the draw cannot see the whole camera roll.

The web link opens the website. Expo Go does not take over `https` links, so a partner who wants the phone app should use the code or `meridian://room/CODE`. Pasting the web link into the room-code field also fills in the code.

Share the room with the code or the web link even when you are not using the tunnel.

## Run it on a phone with Expo Go

```bash
npm install
npx expo start
```

Scan the QR code with the iPhone camera (or the Android Expo Go app). Photo library permission, maps, and the game all run inside Expo Go. Use `npx expo start --tunnel` when the phone cannot reach the computer directly.

`npx expo start --ios` and `npx expo start --android` open a simulator when you have one installed.

## Dev client and TestFlight

Expo Go is enough to play. A custom dev build or a TestFlight build uses [EAS](https://docs.expo.dev/build/introduction/):

```bash
npm install -g eas-cli
eas login
eas build:configure
eas build --profile development --platform ios
eas build --profile production --platform ios
eas submit --platform ios
```

The same profiles exist for Android (`--platform android`). `eas.json` defines `development` (dev client, internal), `preview` (internal install), and `production` (store / TestFlight).

iOS already includes `NSPhotoLibraryUsageDescription`. Android requests `READ_MEDIA_IMAGES` and `ACCESS_MEDIA_LOCATION`, which is what lets the app read GPS stored on the photo itself. It does not ask for device location.

Android maps in a standalone build need a Google Maps SDK key. Expo Go already has one. For an EAS build, add it under `android.config.googleMaps.apiKey` in `app.json` before building. iOS uses Apple Maps.

## Checks

```bash
npx tsc --noEmit
npm test
npx expo export --platform ios --output-dir /tmp/meridian-expo-check
```

The tests cover random camera-roll sampling (page and offset, then `getAssetInfoAsync`), the REST and WebSocket client, date and location helpers, the room year span, and room links.

## How it stays compatible

Rooms, photos, guesses, and reveals use the same HTTP routes and WebSocket messages as the website:

| Action | Call |
| --- | --- |
| Create / join / demo | `POST /api/rooms`, `POST /api/rooms/join`, `POST /api/demo` |
| City search and reverse geocode | `GET /api/geocode`, `GET /api/reverse` |
| Upload a photo | `POST /api/rooms/:code/photos` with a JPEG data URL and `{ year, month, day, hour, minute, lat, lng, placeName }` |
| Live game | `wss://…/ws`, then `{ type: "hello", code, token }` |
| Play | `settings`, `start`, `draft`, `guess`, `unlock`, `reveal`, `next`, `again`, `activity` |

The server replies with `{ type: "state", state }` or `{ type: "error", message }`. Room state includes `minYear` and `maxYear`, computed from the photos in the room. Photo URLs in that state are resolved against the same origin. A guess that was never touched is sent as `null`, so an untouched clock is not scored.

Photo Roulette calls `MediaLibrary.requestPermissionsAsync()`, then `getAssetsAsync` with a random page. Android can jump straight to that index. iOS walks pages of 200 and caches cursors, because its cursor is an asset id, and yields between pages so a 10,000-photo library does not freeze the screen. The chosen id is loaded with `getAssetInfoAsync(id, { shouldDownloadFromNetwork: true })` for `location`, `creationTime`, and `localUri`. Accept resizes to a 1920-pixel JPEG with `expo-image-manipulator` before upload. The server re-encodes the file and strips EXIF, so other players never see the answer.
