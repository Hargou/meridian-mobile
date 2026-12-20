# Meridian Mobile

A native iOS and Android client for [Meridian](https://github.com/Hargou/meridian-photo-game), the multiplayer TimeGuessr and photo-roulette game. It talks to the live server at `https://meridian-production-c7d2064e.up.railway.app`, so a phone and a browser can sit in the same room.

The look matches the web game: cream `#efeae0`, charcoal `#14120e`, and vermilion `#c8372d`.

## Play

1. Enter your name.
2. Create a room (rounds, a timer from 5–600 seconds or off, and the optional “guess the owner” bonus), join with a code, or play the demo.
3. In the lobby, open **Photo Roulette**. The app asks once for full photo library access, then pulls a random photo from the whole camera roll — including the date and the GPS the camera saved.
4. **Accept** uploads it. **Skip** draws another. If a photo has no place, **Quick edit** searches `/api/geocode` or drops a pin on the map. **Surprise blind draw** uploads geotagged photos without showing them.
5. If you only grant limited photo access, use **Choose a photo**.
6. The host starts the game. Each round: pinch or tap **Zoom** on the photo, drop a pin, set the date and time, and **Lock in**. **Expand** on the Play map, the reveal map, and manual place tagging opens the same map fullscreen, with **Done** to close. The pin stays put, and the Play countdown stays on screen. The reveal shows the true pin, every guess, and the lines between them.

Share the room with the code or the web link:

`https://meridian-production-c7d2064e.up.railway.app/?room=CODE`

## Run it on a phone with Expo Go

Install [Expo Go](https://expo.dev/go) for the current SDK, then:

```bash
npm install
npx expo start
```

Scan the QR code with the iPhone camera (or the Android Expo Go app). Photo library permission, maps, and the game all run inside Expo Go.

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
```

The tests cover random camera-roll sampling (page and offset, then `getAssetInfoAsync`), the REST and WebSocket client, and the date and location helpers.

## How it stays compatible

Rooms, photos, guesses, and reveals use the same HTTP routes and WebSocket messages as the website:

| Action | Call |
| --- | --- |
| Create / join / demo | `POST /api/rooms`, `POST /api/rooms/join`, `POST /api/demo` |
| City search and reverse geocode | `GET /api/geocode`, `GET /api/reverse` |
| Upload a photo | `POST /api/rooms/:code/photos` with a JPEG data URL and `{ year, month, day, hour, minute, lat, lng, placeName }` |
| Live game | `wss://…/ws`, then `{ type: "hello", code, token }` |
| Play | `settings`, `start`, `draft`, `guess`, `unlock`, `reveal`, `next`, `again`, `activity` |

The server replies with `{ type: "state", state }` or `{ type: "error", message }`. Photo URLs in that state are resolved against the same origin. A guess that was never touched is sent as `null`, so an untouched clock is not scored.

Photo Roulette calls `MediaLibrary.requestPermissionsAsync()`, then `getAssetsAsync` with a random page. Android can jump straight to that index. iOS walks pages and caches cursors, because its cursor is an asset id. The chosen id is loaded with `getAssetInfoAsync` for `location`, `creationTime`, and `localUri`. Accept resizes to a 1920-pixel JPEG with `expo-image-manipulator` before upload. The server re-encodes the file and strips EXIF, so other players never see the answer.
