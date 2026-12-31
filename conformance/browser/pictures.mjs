// Takes the pictures in docs/pictures, of the store that docs/guide.md builds: node pictures.mjs <folder> <name>...
// `python3 conformance/guide.py --pictures` calls this at the step where each belongs. It needs ffmpeg, which makes them less than half as big. Git never forgets one, so that adds up.
import { execFileSync } from "node:child_process"
import { chromium } from "playwright"

const [folder, ...names] = process.argv.slice(2)
const browser = await chromium.launch()

/** Goes to an operation, fills in the film and asks. Then it waits until everything has stopped moving. */
const ask = async (page, operation, film) => {
  await page.locator(`nav a[href="#${operation}"]`).click()
  if (film) await page.locator(`#${operation}-id`).fill(String(film))
  await page.waitForTimeout(900)
  await page.locator("#akimbo--send").click()
  await page.waitForFunction(() => document.querySelector(".answer") && !document.querySelector("#akimbo--send[aria-disabled]"))
  await page.waitForTimeout(1600)
}
/** The hall and what's below it, without the list on the left or the bar at the bottom. */
const besideTheList = (height) => ({ x: 312, y: 0, width: 968, height })

// Each gets the page to where it should be, and says which part to keep. Without that, it's all of it.
const PICTURES = {
  hall: (page) => page.locator("#akimbo--start .scene").boundingBox(),
  list: (page) => ask(page, "list_films"),
  "no-such-film": async (page) => { await ask(page, "find_film", 13); return besideTheList(566) },
  "members-only": async (page) => { await ask(page, "rent_film", 1); return besideTheList(516) },
  "both-barrels": async (page) => { await page.locator(".hand.agent").click(); await ask(page, "find_film", 1) }
}

try {
  for (const name of names) {
    // Twice as many dots as it needs, so it's still sharp on a good screen
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 })
    await page.goto("http://localhost:8096/docs")
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const clip = await PICTURES[name](page)
    // 256 colours are plenty for this page
    execFileSync("ffmpeg", ["-loglevel", "error", "-y", "-i", "-", "-vf", "split[a][b];[a]palettegen=stats_mode=full[p];[b][p]paletteuse=dither=none", `${folder}/${name}.png`], { input: await page.screenshot({ clip }) })
    await page.close()
  }
} finally {
  await browser.close()
}
