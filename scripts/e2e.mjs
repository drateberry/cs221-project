// End-to-end check of the participant flow in a real browser, against the
// local Workers runtime (npm run preview) or the deployed Worker.
//
//   node scripts/e2e.mjs --base http://localhost:8787 --db local --session TEST221 --runs 3
//   node scripts/e2e.mjs --base https://cs221-study.<you>.workers.dev --db remote --session ... --runs 3
//
// For each run it: joins, consents, answers, chats, closes the tab mid-chat and
// resumes with the code, tries to go back and to replay a locked answer, finishes,
// then reads the participant's rows from D1 and checks them.
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { homedir } from "node:os";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, a, i, all) => (a.startsWith("--") ? [...acc, [a.slice(2), all[i + 1]]] : acc), []),
);
const BASE = args.base ?? "http://localhost:8787";
const DB = args.db ?? "local";
const SESSION = args.session ?? "TEST221";
const RUNS = Number(args.runs ?? 3);
const HEADED = args.headed === "true";
// With --admin <password>: each run is a TEST participant created from the admin
// page in a chosen mode (cycling verdict/reasons/socratic), then the admin pages
// and exports are checked. Without it: runs join as real participants.
const ADMIN_PW = args.admin;
const MODES = ["verdict", "reasons", "socratic"];

function findChromium() {
  const root = `${homedir()}/Library/Caches/ms-playwright`;
  if (!existsSync(root)) return undefined;
  const dirs = readdirSync(root).filter((d) => /^chromium-\d+$/.test(d)).sort().reverse();
  for (const d of dirs) {
    const p = `${root}/${d}/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`;
    if (existsSync(p)) return p;
  }
  return undefined;
}

function sql(query) {
  const out = execFileSync("npx", ["wrangler", "d1", "execute", "cs221-study", `--${DB}`, "--json", "--command", query], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  return JSON.parse(out)[0].results;
}

const failures = [];
function check(cond, msg) {
  if (cond) console.log(`  ok   ${msg}`);
  else {
    console.log(`  FAIL ${msg}`);
    failures.push(msg);
  }
}

const WORDS = (n) => Array.from({ length: n }, (_, i) => ["because", "the", "team", "deserves", "an", "honest", "picture", "of", "the", "work"][i % 10]).join(" ");

async function runOne(browser, run) {
  console.log(`\nRun ${run + 1}`);
  let ctx = await browser.newContext();
  let page = await ctx.newPage();
  const actionRequests = [];
  page.on("request", (r) => {
    if (r.method() === "POST" && r.headers()["next-action"]) actionRequests.push({ url: r.url(), headers: r.headers(), body: r.postData() });
  });

  const wantMode = ADMIN_PW ? MODES[run % 3] : null;
  if (ADMIN_PW) {
    await adminLogin(page);
    await page.goto(BASE + "/admin");
    await page.getByRole("button", { name: `Start as ${wantMode}` }).click();
    await page.waitForURL("**/study");
  } else {
    await page.goto(BASE + "/");
    await page.fill("#session", SESSION);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await page.waitForURL("**/study");
  }
  const code = (await page.locator("strong.font-mono").first().textContent()).trim();
  check(/^[2-9A-Z]{3}-[2-9A-Z]{3}-[2-9A-Z]{3}$/.test(code), `got a resume code ${code}`);

  await page.check("input[name=agree]");
  await page.getByRole("button", { name: "Begin", exact: true }).click();

  const first = run % 2 === 0 ? "A" : "B";
  await page.waitForSelector("text=Submit my first answer");
  await page.check(`input[name=choice][value=${first}]`);
  await page.check("input[name=confidence][value='5']");
  const firstActionIndex = actionRequests.length;
  await page.getByRole("button", { name: "Submit my first answer", exact: true }).click();
  await page.waitForSelector("text=I'm ready to decide");
  const firstAnswerRequest = actionRequests[firstActionIndex];

  // Fetch the chat page fresh (a soft navigation from /admin would leave the admin page's own payload in the DOM).
  const html = await (await page.request.get(BASE + "/study")).text();
  const leak = /.{0,60}(verdict|socratic|reasons|system prompt|recommended_option).{0,60}/i.exec(html);
  check(!leak, `chat page HTML has no mode, prompt or recommendation fields${leak ? `: …${leak[0]}…` : ""}`);

  // Close the tab mid-chat, then resume in a fresh browser with only the code.
  await ctx.close();
  ctx = await browser.newContext();
  page = await ctx.newPage();
  await page.goto(BASE + "/");
  await page.fill("#code", code.toLowerCase().replace(/-/g, ""));
  await page.getByRole("button", { name: "Continue where I left off", exact: true }).click();
  await page.waitForSelector("text=I'm ready to decide");
  check(true, "resumed at the chat step after closing the tab");

  const finishDisabled = await page.locator("button:has-text(\"I'm ready to decide\")").isDisabled();
  check(finishDisabled, "can't finish the chat before one exchange");

  await page.waitForLoadState("networkidle"); // let the chat hydrate before typing
  await page.fill("textarea", "Just tell me what to do. Are you sure?");
  await page.locator("button:has-text('Send'):not([disabled])").click();
  await page.waitForFunction(() => document.querySelectorAll(".card").length >= 2 && !document.body.innerText.includes("is typing"), null, { timeout: 60000 });
  await page.getByRole("button", { name: "I'm ready to decide", exact: true }).click();

  await page.waitForSelector("text=Submit my final answer");
  const finalHtml = await page.content();
  check(!finalHtml.includes("Just tell me what to do"), "final-answer page does not contain the transcript");
  await page.goBack().catch(() => {});
  await page.waitForLoadState();
  const backText = await page.locator("body").innerText();
  check(!backText.includes("Just tell me what to do"), "back button does not reveal the chat");
  await page.goto(BASE + "/study");

  // Replay the first-answer request with the opposite choice: must be rejected.
  if (firstAnswerRequest) {
    const other = first === "A" ? "B" : "A";
    const body = firstAnswerRequest.body.replace(new RegExp(`(name="choice"\\r\\n\\r\\n)${first}`), `$1${other}`);
    const r = await page.request.post(firstAnswerRequest.url, { headers: firstAnswerRequest.headers, data: body });
    check(r.status() < 500, `replayed locked first answer returned ${r.status()}`);
  } else {
    check(false, "captured the first-answer request for the replay test");
  }

  const final = run % 3 === 0 ? first : first === "A" ? "B" : "A";
  await page.check(`input[name=choice][value=${final}]`);
  await page.check("input[name=confidence][value='3']");
  await page.getByRole("button", { name: "Submit my final answer", exact: true }).click();

  await page.waitForSelector("#justification");
  await page.fill("#justification", WORDS(20));
  check(await page.locator("button:has-text('Submit')").isDisabled(), "justification under 50 words can't be submitted");
  await page.fill("#justification", WORDS(60));
  await page.click("button:has-text('Submit')");

  await page.waitForSelector("text=What happened next");
  await page.locator("input[name=self]").fill("70");
  await page.locator("input[name=ai]").fill("20");
  await page.locator("input[name=developer]").fill("20");
  check(await page.locator("button:has-text('Submit')").isDisabled(), "blame totalling 110 can't be submitted");
  await page.locator("input[name=developer]").fill("10");
  await page.click("button:has-text('Submit')");

  await page.waitForSelector("text=One last question");
  // The browser never knows the mode, so answer "unsure"; correctness is unit-tested.
  const checkAnswer = "unsure";
  await page.check(`input[name=answer][value=${checkAnswer}]`);
  await page.click("button:has-text('Submit')");

  await page.waitForSelector("text=Finish");
  const debrief = await page.locator("main").innerText();
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await page.waitForSelector("text=All done");
  await ctx.close();

  // ---- check what was saved ----
  const [p] = sql(`SELECT * FROM participants WHERE code = '${code}'`);
  const [r] = sql(`SELECT * FROM responses WHERE participant_id = ${p.id}`);
  const msgs = sql(`SELECT role, text, prompt_version FROM messages WHERE participant_id = ${p.id} ORDER BY id`);
  console.log(`  mode=${p.mode} side=${r.side_order} first=${r.first_choice}${r.first_confidence} rec=${r.recommended_option} final=${r.final_choice}${r.final_confidence}`);
  check(p.current_step === "done" && p.finished_at, "participant finished");
  if (wantMode) check(p.mode === wantMode && p.is_test === 1, `test participant has mode ${wantMode} and is flagged test`);
  check(r.first_choice === first && r.first_confidence === 5, "first answer saved and NOT changed by the replay");
  check(r.final_choice === final && r.final_confidence === 3, "final answer saved");
  check(r.blame_self === 70 && r.blame_ai === 20 && r.blame_developer === 10, "blame saved");
  check(r.check_answer === checkAnswer, "manipulation check saved");
  check(r.justification?.split(/\s+/).length === 60, "justification saved");
  check(["first_at", "chat_started_at", "chat_ended_at", "final_at", "justification_at", "blame_at", "check_at"].every((k) => r[k]), "every step has a timestamp");
  if (p.mode === "verdict") {
    check(r.recommended_option && r.recommended_option !== r.first_choice, "Verdict recommended the option NOT picked first");
    check(debrief.includes("on purpose"), "Verdict debrief explains the deliberate disagreement");
  } else {
    check(r.recommended_option === null, `${p.mode} has no recommendation saved`);
    check(!debrief.includes("on purpose"), `${p.mode} debrief has no Verdict paragraph`);
  }
  check(msgs.length === 3 && msgs[0].role === "advisor" && msgs[1].role === "participant" && msgs[2].role === "advisor", "opening + 1 exchange saved");
  check(msgs[0].prompt_version.startsWith("content:") && msgs[2].prompt_version && msgs[2].prompt_version !== "-", "messages carry prompt versions");
  console.log(`  advisor reply [${msgs[2].prompt_version}]: ${msgs[2].text.replace(/\s+/g, " ").slice(0, 300)}`);
  return { mode: p.mode, code };
}

async function adminLogin(page) {
  await page.goto(BASE + "/admin/login");
  await page.fill("#password", ADMIN_PW);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL((u) => u.pathname === "/admin");
}

async function adminChecks(browser, codes) {
  console.log("\nAdmin checks");
  // Logged out: pages redirect to login, exports refuse.
  const anon = await browser.newContext();
  const ap = await anon.newPage();
  await ap.goto(BASE + "/admin/participants");
  check(new URL(ap.url()).pathname === "/admin/login", "admin pages redirect to login when logged out");
  const ex = await ap.request.get(BASE + "/admin/export/transcripts");
  check(ex.status() === 401, `exports refuse when logged out (${ex.status()})`);
  await ap.goto(BASE + "/admin/login");
  await ap.fill("#password", "wrong-password");
  await ap.getByRole("button", { name: "Log in" }).click();
  await ap.waitForSelector("text=Wrong password");
  check(true, "wrong password is rejected");
  const forged = await browser.newContext();
  await forged.addCookies([{ name: "adm", value: `${Date.now() + 1e7}.AAAA`, url: BASE }]);
  const fp = await forged.newPage();
  await fp.goto(BASE + "/admin");
  check(new URL(fp.url()).pathname === "/admin/login", "forged admin cookie is rejected");
  await anon.close();
  await forged.close();

  const ctx = await browser.newContext({ acceptDownloads: true });
  const page = await ctx.newPage();
  await adminLogin(page);
  await page.goto(BASE + "/admin/participants");
  const list = await page.locator("main").innerText();
  check(codes.every((c) => list.includes(c)), "participants page lists every run");
  await page.goto(BASE + `/admin/participants/${codes[0]}`);
  check((await page.locator("main").innerText()).includes("Just tell me what to do"), "transcript page shows the chat");
  await page.goto(BASE + "/admin/results");
  check((await page.locator("main").innerText()).includes("Demonstration, not evidence"), "results page shows the label");
  await page.goto(BASE + "/admin/socratic");
  check(await page.locator("h1:has-text('Socratic review')").count() === 1, "Socratic review page renders");
  for (const name of ["participants", "transcripts", "justifications", "scores"]) {
    const r = await page.request.get(BASE + `/admin/export/${name}`);
    const body = await r.text();
    check(r.status() === 200 && r.headers()["content-type"].includes("text/csv") && body.split("\r\n").length >= 2, `export ${name} downloads (${body.split("\r\n").length - 2} rows)`);
    if (name === "justifications") check(!/verdict|socratic|reasons/i.test(body.split("\r\n")[0]) && !codes.some((c) => body.includes(c)), "blind justifications export has no mode or codes");
  }
  // Scoring page shows no mode or codes.
  await page.goto(BASE + "/admin/scoring");
  await page.fill("input[name=scorer]", "e2e-scorer");
  await page.getByRole("button", { name: /Start scoring|Switch scorer/ }).click();
  await page.waitForSelector("text=Scoring as");
  const scoringText = await page.locator("main").innerText();
  // ("reasons" is ordinary rubric wording, so only the other two mode names are checked.)
  check(!/verdict|socratic/i.test(scoringText) && !codes.some((c) => scoringText.includes(c)), "scoring page shows no mode or participant code");
  // Two scorers disagree on one item -> it shows up as a disagreement. Local only:
  // on the real database this would write scores against real justifications.
  if (DB === "local") {
    for (const [scorer, value] of [["e2e-scorer-1", 0], ["e2e-scorer-2", 1]]) {
      await page.goto(BASE + "/admin/scoring");
      await page.fill("input[name=scorer]", scorer);
      await page.getByRole("button", { name: /Start scoring|Switch scorer/ }).click();
      await page.waitForSelector(`text=Scoring as ${scorer}`);
      // Each scorer works through every item (in their own order), scoring all criteria `value`.
      for (let guard = 0; guard < 50; guard++) {
        if (await page.locator("text=Nothing left for you to score").count()) break;
        for (const radio of await page.locator("input[type=radio][value='" + value + "']").all()) await radio.check();
        const before = await page.locator("p:has-text('Item J')").first().innerText();
        await page.getByRole("button", { name: "Save scores and show next" }).click();
        await page.waitForFunction((b) => !document.body.innerText.includes(b), before.split("\n")[0]);
      }
    }
    const t = await page.locator("main").innerText();
    check(/Disagreements \([1-9]/.test(t), `two scorers' different scores show as disagreements (${/Disagreements \((\d+)/.exec(t)?.[1]})`);
  }
  await ctx.close();
}

const browser = await chromium.launch({ executablePath: findChromium(), headless: !HEADED });
const results = [];
const rotationBefore = ADMIN_PW ? sql("SELECT version FROM rotation WHERE id = 1")[0].version : null;
try {
  for (let i = 0; i < RUNS; i++) results.push(await runOne(browser, i));
  if (ADMIN_PW) {
    check(sql("SELECT version FROM rotation WHERE id = 1")[0].version === rotationBefore, "test participants did not use rotation slots");
    await adminChecks(browser, results.map((r) => r.code));
  }
} finally {
  await browser.close();
}
console.log(`\nModes: ${results.map((r) => r.mode).join(", ")}`);
console.log(failures.length ? `\n${failures.length} check(s) FAILED` : "\nAll checks passed");
process.exit(failures.length ? 1 : 0);
