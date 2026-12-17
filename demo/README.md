# TERRA demo video

`record.js` opens the live site, clicks through Explore, Weather and Flights (beta),
adds captions, and writes `terra-demo.mp4` (about 116 seconds, no sound).

Needs Node.js and an internet connection. From this folder:

    npm install
    npx playwright install chromium
    npm run record

A browser window opens while it records. Leave it visible and don't touch it.
If it lists steps that did not work, check those moments in the video.

Don't commit `node_modules/` or `frames/`.
