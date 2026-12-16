/**
 * The owner's rating page: one post at a time, shown the way a phone shows it on LinkedIn (a 375 px card, cut at the
 * "see more" fold), with the person's brief beside it. One self-contained document: no build step, nothing loaded from
 * outside, and post text is only ever set as text, never as markup.
 */
export const RATE_PAGE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Rate posts</title>
<style>
  :root { color-scheme: dark; --bg: #0e1014; --panel: #171a21; --line: #2a2f3a; --text: #e8eaf0; --muted: #9aa1b2; --accent: #4f7cff; }
  * { box-sizing: border-box; }
  body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  main { max-width: 980px; margin: 0 auto; padding: 24px 20px 48px; }
  header { display: flex; align-items: baseline; justify-content: space-between; gap: 16px; margin-bottom: 20px; }
  h1 { font-size: 18px; font-weight: 600; margin: 0; }
  #counter { color: var(--muted); font-variant-numeric: tabular-nums; }
  .layout { display: grid; grid-template-columns: minmax(0, 375px) minmax(0, 1fr); gap: 28px; align-items: start; }
  @media (max-width: 820px) { .layout { grid-template-columns: minmax(0, 1fr); } }
  .card { width: 100%; max-width: 375px; background: #fff; color: rgba(0, 0, 0, 0.9); border-radius: 10px; padding: 14px 16px 16px; font: 14px/1.43 -apple-system, system-ui, "Segoe UI", Roboto, "Helvetica Neue", sans-serif; }
  .who { display: flex; gap: 10px; align-items: center; margin-bottom: 10px; }
  .avatar { width: 44px; height: 44px; border-radius: 50%; background: #d9dde5; flex: none; }
  .who b { display: block; font-weight: 600; }
  .who span { color: rgba(0, 0, 0, 0.6); font-size: 12px; }
  #text { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; }
  #more { background: none; border: 0; padding: 0; margin: 0; font: inherit; color: rgba(0, 0, 0, 0.6); cursor: pointer; }
  #more:hover { color: #0a66c2; text-decoration: underline; }
  aside h2 { font-size: 12px; font-weight: 600; letter-spacing: 0.04em; text-transform: uppercase; color: var(--muted); margin: 0 0 6px; }
  aside section { background: var(--panel); border: 1px solid var(--line); border-radius: 10px; padding: 14px 16px; margin-bottom: 16px; }
  #brief, #request { white-space: pre-wrap; margin: 0; }
  .scores { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 8px; }
  button.score { min-height: 56px; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--text); font: inherit; cursor: pointer; }
  button.score b { display: block; font-size: 18px; }
  button.score span { display: block; font-size: 11px; color: var(--muted); }
  .chips { display: flex; flex-wrap: wrap; gap: 8px; }
  button.chip { min-height: 36px; padding: 0 14px; border-radius: 999px; border: 1px solid var(--line); background: transparent; color: var(--text); font: inherit; cursor: pointer; }
  button[aria-pressed="true"] { border-color: var(--accent); background: var(--accent); color: #fff; }
  button[aria-pressed="true"] span { color: #fff; }
  button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
  nav { display: flex; justify-content: space-between; gap: 8px; }
  nav button { min-height: 40px; padding: 0 18px; border-radius: 8px; border: 1px solid var(--line); background: transparent; color: var(--text); font: inherit; cursor: pointer; }
  nav button:disabled { opacity: 0.4; cursor: default; }
  #status { min-height: 22px; margin: 12px 0 0; color: var(--muted); }
  #status.error { color: #ff8a8a; }
  .hint { color: var(--muted); font-size: 13px; margin: 8px 0 0; }
</style>
</head>
<body>
<main>
  <header>
    <h1>Would you post this?</h1>
    <span id="counter" aria-live="polite"></span>
  </header>
  <div class="layout">
    <div>
      <article class="card" aria-label="The post as it would look on a phone">
        <div class="who"><div class="avatar" aria-hidden="true"></div><div><b id="name"></b><span id="role"></span></div></div>
        <p id="text"></p>
        <button id="more" type="button" hidden>…see more</button>
      </article>
    </div>
    <aside>
      <section><h2>Who it is for</h2><p id="brief"></p></section>
      <section><h2>What they asked for</h2><p id="request"></p></section>
      <section>
        <h2>Your rating</h2>
        <div class="scores" role="group" aria-label="Score from 1 to 5">
          <button class="score" type="button" data-score="1" aria-pressed="false"><b>1</b><span>Never</span></button>
          <button class="score" type="button" data-score="2" aria-pressed="false"><b>2</b><span>Heavy rewrite</span></button>
          <button class="score" type="button" data-score="3" aria-pressed="false"><b>3</b><span>Needs edits</span></button>
          <button class="score" type="button" data-score="4" aria-pressed="false"><b>4</b><span>Light edits</span></button>
          <button class="score" type="button" data-score="5" aria-pressed="false"><b>5</b><span>Post as is</span></button>
        </div>
        <p class="hint">Keys 1 to 5 score the post and move on. A click scores it and stays, so you can mark the weakest part. Left and right arrows move between posts.</p>
      </section>
      <section>
        <h2>Weakest part (optional)</h2>
        <div class="chips" role="group" aria-label="Weakest part">
          <button class="chip" type="button" data-weakest="hook" aria-pressed="false">Hook</button>
          <button class="chip" type="button" data-weakest="substance" aria-pressed="false">Substance</button>
          <button class="chip" type="button" data-weakest="voice" aria-pressed="false">Voice</button>
          <button class="chip" type="button" data-weakest="structure" aria-pressed="false">Structure</button>
          <button class="chip" type="button" data-weakest="ending" aria-pressed="false">Ending</button>
          <button class="chip" type="button" data-weakest="sounds-like-ai" aria-pressed="false">Sounds like AI</button>
        </div>
      </section>
      <nav><button id="back" type="button">Back</button><button id="next" type="button">Next</button></nav>
      <p id="status" role="status" aria-live="polite"></p>
    </aside>
  </div>
</main>
<script>
(function () {
  var FOLD = 140;
  var posts = [];
  var ratings = {};
  var at = 0;
  var expanded = false;
  // A weakest part picked before the post has a score; sent with the score.
  var pending = {};
  var $ = function (id) { return document.getElementById(id); };
  var all = function (sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); };

  function status(message, isError) {
    $("status").textContent = message;
    $("status").className = isError ? "error" : "";
  }

  function render() {
    if (posts.length === 0) { $("counter").textContent = "No posts to rate"; return; }
    var post = posts[at];
    var rated = Object.keys(ratings).length;
    $("counter").textContent = (at + 1) + " of " + posts.length + " · " + rated + " rated";
    var lines = post.brief.split("\\n");
    $("name").textContent = "Post " + (at + 1);
    $("role").textContent = (lines[0] || "").split(". ")[0];
    $("brief").textContent = post.brief;
    $("request").textContent = post.request;
    var cut = !expanded && post.text.length > FOLD + 20;
    $("text").textContent = cut ? post.text.slice(0, FOLD).replace(/\\s+\\S*$/, "") + " " : post.text;
    $("more").hidden = !cut;
    var mine = ratings[post.id] || { score: null, weakest: pending[post.id] || null };
    all("button.score").forEach(function (b) { b.setAttribute("aria-pressed", String(Number(b.dataset.score) === mine.score)); });
    all("button.chip").forEach(function (b) { b.setAttribute("aria-pressed", String(b.dataset.weakest === mine.weakest)); });
    $("back").disabled = at === 0;
    $("next").disabled = at === posts.length - 1;
  }

  function go(to) {
    at = Math.max(0, Math.min(posts.length - 1, to));
    expanded = false;
    render();
  }

  function save(score, weakest, thenAdvance) {
    var post = posts[at];
    if (!post) return;
    var before = ratings[post.id];
    ratings[post.id] = { score: score, weakest: weakest };
    render();
    fetch("/api/ratings", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: post.id, score: score, weakest: weakest }) })
      .then(function (res) {
        if (!res.ok) throw new Error("not saved");
        var left = posts.length - Object.keys(ratings).length;
        status(left === 0 ? "All " + posts.length + " rated. You can close this tab." : "Saved.", false);
        if (thenAdvance && at < posts.length - 1) go(at + 1);
      })
      .catch(function () {
        if (before) ratings[post.id] = before; else delete ratings[post.id];
        render();
        status("That rating was not saved. Check the terminal is still running the rating command, then try again.", true);
      });
  }

  function weakestNow() {
    var post = posts[at];
    if (!post) return null;
    return ratings[post.id] ? ratings[post.id].weakest : pending[post.id] || null;
  }
  all("button.score").forEach(function (b) {
    // A click saves and stays, so the weakest part can still be marked; a number key saves and moves on.
    b.addEventListener("click", function () { save(Number(b.dataset.score), weakestNow(), false); });
  });
  all("button.chip").forEach(function (b) {
    b.addEventListener("click", function () {
      var post = posts[at];
      if (!post) return;
      var next = weakestNow() === b.dataset.weakest ? null : b.dataset.weakest;
      var mine = ratings[post.id];
      if (mine) { save(mine.score, next, false); return; }
      pending[post.id] = next;
      render();
      status(next ? "Marked. It is saved with your score." : "", false);
    });
  });
  $("more").addEventListener("click", function () { expanded = true; render(); });
  $("back").addEventListener("click", function () { go(at - 1); });
  $("next").addEventListener("click", function () { go(at + 1); });
  document.addEventListener("keydown", function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key >= "1" && e.key <= "5") {
      save(Number(e.key), weakestNow(), true);
    } else if (e.key === "ArrowLeft") go(at - 1);
    else if (e.key === "ArrowRight") go(at + 1);
  });

  fetch("/api/posts")
    .then(function (res) { if (!res.ok) throw new Error("load"); return res.json(); })
    .then(function (data) {
      posts = data.posts || [];
      ratings = data.ratings || {};
      var firstUnrated = posts.findIndex(function (p) { return !ratings[p.id]; });
      go(firstUnrated < 0 ? 0 : firstUnrated);
    })
    .catch(function () { status("Could not load the posts. Check the terminal is still running the rating command, then reload.", true); });
})();
</script>
</body>
</html>
`;
