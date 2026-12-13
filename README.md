# GlobeProject
A website with an interactive globe that allows you to view major events based on the year.

Created by Angelina Christianson and Trenten Moore

Live at: https://globe-project-sigma.vercel.app/ 

Visitors to that link just get a normal website — nothing below to install. The setup steps in this README are only for working on the code yourself (cloning the repo and running it locally); they aren't something a visitor to the live site ever needs to do.

Pages:
- **Explore** (`index.html`): the event globe and timeline. Shows 9,000+ real significant earthquakes, volcanic eruptions and tsunamis from NOAA (4360 BCE to today) near the selected date, plus historical voyages (RMS Titanic, 1912) and a handful of well-known historical trade routes (Silk Road, Spice Trade, Trans-Saharan Trade Route). Click a marker for details, or ask the chat things like "deadliest earthquakes in Japan", "eruptions in the 1800s", or "tell me about the spice trade". To refresh the event data, run `node scripts/fetch-ncei.js` and commit the updated `src/data/events.js`.
- **Weather** (`weather.html`): live global weather (wind at four heights, temperature, rain, clouds, pressure, humidity, snow, storm energy) from NOAA's GFS forecast model, up to 16 days ahead, plus NASA satellite imagery. Everything downloads straight from NOAA and NASA in your browser, so there's no server and no cost.
- **Flights** (`flights.html`, **Beta**): live aircraft from adsb.fi's free public ADS-B feed — real planes currently broadcasting their position, from volunteers' own ground receivers (so coverage is only as good as where people are running one; expect gaps over Russia, China and most open ocean). Drag to look around, scroll to zoom in on a specific area, or use DRAW AREA to pick a region and see just the aircraft in it. Click a plane for its altitude, speed and heading.

## Running it on your laptop

The site has to be opened through a small local web server. **Double-clicking `index.html` won't work**: the page layout appears but nothing works (no globe, dead timeline and buttons), because browsers block the JavaScript modules the site uses when a page comes straight from disk (`file://`).

### One-time setup
1. Install **Node.js** (the free "LTS" version from https://nodejs.org). Version 18 or newer.
2. Check it worked: open a terminal and run `node --version`. It should print something like `v22.x.x`.

You don't need `npm install`; the project has no packages to download.

### Every time you work on it
1. Open a terminal **in the GlobeProject folder** (the one with `index.html` and `package.json`).
   - IntelliJ / VS Code: use the built-in Terminal tab; it opens in the project folder.
   - Windows Explorer: open the folder, type `cmd` in the address bar, press Enter.
2. Start the server:
   ```
   npm start
   ```
   It prints `GlobeProject running at http://localhost:5173`.
3. Open **http://localhost:5173** in your browser.
4. Edit files and **refresh the browser** to see changes; you don't need to restart the server.
5. When you're done, go back to the terminal and press **Ctrl+C** to stop it.

### If something goes wrong
- **"Port 5173 is already in use"**: the server is probably already running in another terminal, so just use that one. Or pick another port:
  - Mac/Linux/Git Bash: `PORT=8080 npm start`
  - PowerShell: `$env:PORT=8080; npm start`
  - then open `http://localhost:8080`
- **"npm is not recognized" / "command not found"**: Node.js isn't installed, or the terminal was open before you installed it. Close the terminal and open a new one.
- **No globe / nothing responds**: check the address bar. It must start with `http://localhost`, not `file://`. Then open the browser console (F12) for errors.
- **The page doesn't change after an edit**: make sure you saved the file, then refresh. The server tells the browser not to cache, so a normal refresh is enough.

The server only listens on your own computer (`127.0.0.1`), so nobody else on your Wi-Fi can open it. It's for development only; the live site is hosted by Vercel and doesn't use it.

