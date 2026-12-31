# Eskiz

Turns a hand-drawn room sketch into interior options during a client meeting.

## What it does

1. **Sketch.** Take or choose a photo of a room drawn from above, or use the built-in example, and mark the four corners of the room.
2. **Room.** Pick the room type, size and style, and note the client's name.
3. **Wishes.** Write what the client asks for, one wish per line. The app checks each one it understands against the room and the chosen rules, and shows what to change.
4. **Plan.** Check the furniture plan over the straightened photo. Drag, rotate, resize, add or remove items. The app remarks on door, passage and room sizes against a chosen country's rules (sources in [standartlar](standartlar/README.md), in Azerbaijani), as a help and not a replacement for a licensed designer. The plan can be saved for AutoCAD as DXF, and a measured plan drawn in AutoCAD can be opened as DXF (see below).
5. **Options.** Get four different designs in the chosen style, as 3D pictures. They differ in furniture models, finishes, rugs, lamps and view, and the third and fourth also suggest another arrangement of the same furniture when one passes the same checks. A plan opened from AutoCAD, or one changed for a wish, is never rearranged. "Other ideas" makes a new set and keeps the option you liked. Change the light and view for all of them, or open one to change its colours, download it, or print a client sheet (PDF). "360°" on a picture puts you inside the room: drag to look around, tap a circle on the floor to walk there, switch day and evening, and on a phone turn it by moving the phone.
6. **Proposal.** Choose a package and area, and save a priced proposal as a PDF. The built-in prices are only examples: enter your studio's own under "Studio details and prices".

Each meeting is saved in the browser (IndexedDB) and appears under "Clients". Meetings stay on that device and in that browser. The interface is in English, Russian and Azerbaijani.

## A whole flat

"Start a meeting" asks what you are working on: **one room** or **the whole flat**. The whole flat mode does this:

- **Plan.** Pick a flat with one to four rooms, or open an AutoCAD plan (DXF) of the whole flat. Add and remove rooms, change their type and size. Walls, doors, windows and furniture are placed again each time, and the plan shows the overall sizes and the area of every room.
- **One style.** The style, the colours and the client's wishes apply to every room. "Show the flat" makes a picture of each room, and the pictures turn photorealistic by themselves.
- **One room in detail.** Open any room to move its furniture, check wishes and choose from four options. The option you like becomes that room's look in the flat. Doors are shared: move a door in one room and it moves in the neighbouring room too.
- **Checks.** Every room is checked against the chosen standard. On top of that the app checks the flat as a whole: can you reach every room from the entrance, is the entrance door wide enough, does every living room have a window. Each remark says why and links to its document.
- **Walk through.** Walk from room to room through the doors, as in Google Maps street view. The small plan in the corner shows where you stand, and a tap on a room takes you there.
- **Proposal.** One proposal for the whole flat: the plan, a picture of every room, the total area and the price.

The flat is a simplified drawing: rooms are rectangles on both sides of a hall unless they come from an AutoCAD plan.

## Open an AutoCAD plan

In AutoCAD choose Save As, then DXF, and open the file on the "Sketch" or "Plan" step. DWG files are not read. The room comes in with its real size, doors, windows and furniture.

- **Whole flat.** If the file has several rooms, the app lists them and you pick one, or press "The whole flat" to open them all together. Rooms are read as rectangles from 1.2 to 9 m; for an L-shaped room the app takes the largest rectangle and says so.
- **Walls** are lines, polylines or multilines, best on a layer whose name contains wall, стен, divar or duvar. Other layer names are tried too.
- **Doors** are found by their quarter-circle arc, two facing arcs make a double door, and panels lying in an opening make a sliding door (from 1.4 m wide it is taken as a glazed balcony door). **Windows** are found by a layer or block name with window, glaz, окн, okn, pəncərə or pencere.
- **Furniture** is recognised by block name in English, Russian, Azerbaijani or Turkish, with its size taken from the drawing. The app says how many items it left out.
- **Units** come from the drawing. If they give impossible room or door sizes, the app tries mm, cm, m, inches and feet.

## Run it locally

You need [Node.js](https://nodejs.org), a browser with hardware acceleration on, and an internet connection. There is no build step.

```sh
git clone https://github.com/MeltemHsv/eskiz.git
cd eskiz
npm install
npm start
```

Open <http://localhost:8080>. To try it without a drawing, press "Start a meeting", then "Use an example".

- With Python instead of Node.js, skip both `npm` commands, run `python3 -m http.server 8080` and open the same address.
- Opening `index.html` by double-clicking does not work: browsers block the app's modules on `file://` pages.
- The app loads three.js from jsDelivr, and furniture models and materials from [Poly Haven](https://polyhaven.com) (CC0). If Poly Haven is unavailable, furniture is drawn as simple shapes.
- `view-day.jpg` and `view-evening.jpg`, the view behind the windows, are crops of the Poly Haven panoramas `urban_street_01` and `neuer_zollhof` (CC0).
- `lighting.js` lights the quick pictures: it draws the room many times with the light sources slightly moved and takes the average, which gives soft shadows, sun from the window and light bounced off walls. It stops after about 6 seconds, so slow graphics get fewer passes.

## Test

```sh
npx playwright install chromium   # once, downloads the test browser
npm test
```

The tests cover the main flow (example drawing, four options, saved meeting), how the four designs differ, the home page, the AI server with a fake Google answer, and opening a measured AutoCAD flat. They take three.js from `node_modules` and do not load Poly Haven models. When you change the three.js version in `index.html`, change it in `package.json` too.

## What does not work yet

- **AI without a server.** AI features need a server that answers the `api/` addresses and holds the AI key. A local copy started as above has none (`api/status` says `{"ai":false}`; setup is in [server/README.md](server/README.md)), so:
  - The four designs come from built-in selections. With a server, Google Gemini chooses them from the room, the style and the client's written wishes, without the client's name, phone numbers and e-mail addresses, and the app checks every choice against its own list.
  - Furniture is not read from your photo. The app places a typical layout for the chosen room, and you move it to match.
  - "Make photorealistic" calculates the light on your device. The app estimates 1 to 3 minutes per picture; without a graphics card it is much slower.
- **Saving over plain HTTP from another device.** At an address like `http://192.168.1.5:8080` meetings are not saved, because browsers allow `crypto.randomUUID` only on HTTPS and `localhost`. To use a phone, serve the app over HTTPS.

## Authors

- [MeltemHsv](https://github.com/MeltemHsv)
- [anxious956](https://github.com/anxious956)
