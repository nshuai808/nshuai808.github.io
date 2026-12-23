/* Builds the page from config.js and the public GitHub API. No build step, no token. */
(function () {
  "use strict";

  var cfg = window.PORTFOLIO || {};
  var params = new URLSearchParams(location.search);
  // "?user=name" in the address previews another account without editing config.js.
  var user = String(params.get("user") || cfg.githubUsername || "").trim().replace(/^@/, "");
  var graph = document.getElementById("graph");
  var notice = document.getElementById("notice");

  var DAY = 86400000;
  var ACTIVE_DAYS = 45; // updated more recently than this = still an open branch
  var CACHE_MS = 60 * 60 * 1000; // GitHub allows 60 anonymous requests an hour, so keep answers for one

  /* ---------- Small helpers ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function safeUrl(u) {
    if (!u) return "";
    try {
      var p = new URL(u, location.href).protocol;
      return ["http:", "https:", "mailto:", "file:"].indexOf(p) >= 0 ? String(u) : "";
    } catch (e) { return ""; }
  }
  function lc(s) { return String(s).toLowerCase(); }
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }
  function slug(s) { return lc(s).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "project"; }
  function ago(iso) {
    var d = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
    if (isNaN(d)) return "";
    if (d <= 0) return "today";
    if (d === 1) return "yesterday";
    if (d < 14) return d + " days ago";
    if (d < 60) return Math.floor(d / 7) + " weeks ago";
    if (d < 365) return Math.floor(d / 30) + " months ago";
    return plural(Math.floor(d / 365), "year") + " ago";
  }
  function monthYear(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
  }
  function pretty(name) {
    var s = String(name).replace(/[-_.]+/g, " ").trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }
  function fakeHash(seed) {
    var h = 2166136261;
    var s = String(seed);
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return ("0000000" + (h >>> 0).toString(16)).slice(-7);
  }

  var LANG_COLORS = {
    JavaScript: "#f1e05a", TypeScript: "#3178c6", Python: "#3572A5", HTML: "#e34c26", CSS: "#663399",
    SCSS: "#c6538c", Java: "#b07219", "C++": "#f34b7d", C: "#555555", "C#": "#178600", Go: "#00ADD8",
    Rust: "#dea584", Swift: "#F05138", Kotlin: "#A97BFF", Ruby: "#701516", PHP: "#4F5D95", Dart: "#00B4AB",
    Shell: "#89e051", "Jupyter Notebook": "#DA5B0B", R: "#198CE7", MATLAB: "#e16737", Vue: "#41b883",
    Svelte: "#ff3e00", Dockerfile: "#384d54", Lua: "#000080", Other: "#8b8b8b"
  };
  function langColor(name) {
    if (LANG_COLORS[name]) return LANG_COLORS[name];
    return "hsl(" + (parseInt(fakeHash(name), 16) % 360) + " 50% 52%)";
  }

  /* ---------- GitHub, with a one-hour cache in the browser ---------- */
  function gh(path, slim) {
    var key = "pf-gh:" + path;
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(key)); } catch (e) {}
    if (cached && Date.now() - cached.t < CACHE_MS) return Promise.resolve(cached.d);
    return fetch("https://api.github.com" + path, { headers: { Accept: "application/vnd.github+json" } })
      .then(function (res) {
        if (!res.ok) { var err = new Error("GitHub answered " + res.status); err.status = res.status; throw err; }
        return res.json();
      })
      .then(function (data) {
        var d = slim ? slim(data) : data;
        try { localStorage.setItem(key, JSON.stringify({ t: Date.now(), d: d })); } catch (e) {}
        return d;
      })
      .catch(function (err) {
        if (cached) return cached.d; // an old answer beats no answer
        throw err;
      });
  }
  function slimUser(u) {
    return { login: u.login, name: u.name, bio: u.bio, avatar: u.avatar_url, url: u.html_url,
      location: u.location, repos: u.public_repos, created: u.created_at };
  }
  function slimRepo(r) {
    return { id: r.id, name: r.name, full: r.full_name, owner: r.owner && r.owner.login, url: r.html_url,
      desc: r.description, home: r.homepage, lang: r.language, stars: r.stargazers_count, forks: r.forks_count,
      topics: r.topics || [], license: r.license && r.license.spdx_id, fork: r.fork, archived: r.archived,
      created: r.created_at, pushed: r.pushed_at };
  }
  function slimCommits(list) {
    return (Array.isArray(list) ? list : []).map(function (c) {
      return { sha: c.sha, msg: String(c.commit.message).split("\n")[0], url: c.html_url,
        date: c.commit.author && c.commit.author.date };
    });
  }

  /* ---------- Turning config entries and repositories into projects ---------- */
  function stateOf(pushed, archived) {
    if (archived) return "archived";
    if (!pushed) return "merged";
    return Date.now() - new Date(pushed).getTime() < ACTIVE_DAYS * DAY ? "active" : "merged";
  }

  // A project with a repository attached: what you wrote wins, GitHub fills the gaps.
  function withRepo(r, entry, extra) {
    var o = Object.assign({}, cfg.overrides && (cfg.overrides[r.name] || cfg.overrides[r.full]), entry);
    var commits = extra.commits;
    var title = o.title || pretty(r.name);
    return {
      ref: slug(title), title: title,
      desc: o.summary || r.desc || "",
      link: o.link || o.demo || r.home || "",
      linkLabel: o.linkLabel || "",
      image: o.image || "",
      topics: (o.tags && o.tags.length ? o.tags : r.topics) || [],
      role: o.role || "",
      current: isCurrent(o),
      repo: { full: r.full, url: r.url, langs: extra.langs, lang: r.lang, stars: r.stars,
        license: r.license && r.license !== "NOASSERTION" ? r.license : "", pushed: r.pushed },
      pushed: r.pushed,
      state: isCurrent(o) ? "active" : stateOf(r.pushed, r.archived),
      hash: commits && commits[0] ? commits[0].sha.slice(0, 7) : fakeHash(r.id),
      commits: commits
    };
  }
  // A project with no repository (or one that could not be found).
  function withoutRepo(x, i) {
    var title = x.title || "Untitled";
    return {
      ref: slug(title), title: title, desc: x.summary || "", link: x.link || x.url || x.demo || "",
      linkLabel: x.linkLabel || "",
      image: x.image || "", topics: x.tags || [], role: x.role || "", repo: null, current: isCurrent(x),
      pushed: x.date || "", state: isCurrent(x) ? "active" : stateOf(x.date, false),
      hash: fakeHash("x" + i + title), commits: null
    };
  }
  // status: "current" in config.js puts a project under "currently working on".
  function isCurrent(o) { return lc(o.status || "") === "current"; }
  function detail(r, entry) {
    var n = cfg.commitsPerProject || 0;
    var base = "/repos/" + r.full;
    var langs = gh(base + "/languages").catch(function () { return null; });
    var commits = n > 0
      ? gh(base + "/commits?per_page=" + n, slimCommits).catch(function () { return null; })
      : Promise.resolve(null);
    return Promise.all([langs, commits]).then(function (res) {
      return withRepo(r, entry, { langs: res[0], commits: res[1] });
    });
  }

  // The projects list from config.js. An entry is { title, summary, link, repo, ... } or just a
  // repository name. "?show=a,owner/b" in the address tries a selection without editing config.js.
  function entryList() {
    var raw = params.get("show") ? params.get("show").split(",")
      : [].concat(cfg.projects || [], cfg.featured || [], cfg.contributed || [], cfg.extras || []);
    var seen = {};
    var out = [];
    raw.forEach(function (item) {
      var e = typeof item === "string" ? { repo: item } : Object.assign({}, item);
      e.repo = String(e.repo || "").trim()
        .replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\.git$/i, "").replace(/\/+$/, "");
      if (!e.repo && !e.title) return;
      if (e.repo) {
        if (seen[lc(e.repo)]) return;
        seen[lc(e.repo)] = true;
      }
      out.push(e);
    });
    return out;
  }
  function resolveEntry(entry, mine) {
    if (!entry.repo) return Promise.resolve({ entry: entry });
    if (!/^[\w.-]+(\/[\w.-]+)?$/.test(entry.repo)) return Promise.resolve({ entry: entry, missing: entry.repo });
    var full = entry.repo.indexOf("/") >= 0 ? entry.repo : user + "/" + entry.repo;
    var known = mine.filter(function (r) { return lc(r.full) === lc(full); })[0];
    return (known ? Promise.resolve(known) : gh("/repos/" + full, slimRepo)).then(
      function (r) { return { entry: entry, repo: r }; },
      function () { return { entry: entry, missing: entry.repo }; }
    );
  }

  function fromGitHub() {
    return Promise.all([
      gh("/users/" + user, slimUser),
      gh("/users/" + user + "/repos?per_page=100&sort=pushed", function (a) { return a.map(slimRepo); })
    ]).then(function (res) {
      var profile = res[0];
      var hide = {};
      (cfg.hide || []).forEach(function (n) { hide[lc(n)] = true; });
      var own = res[1].filter(function (r) {
        return (cfg.includeForks || !r.fork) && !hide[lc(r.name)] && lc(r.name) !== lc(user);
      });

      var entries = entryList();
      var manual = entries.length > 0;
      var resolved = manual
        ? Promise.all(entries.map(function (e) { return resolveEntry(e, res[1]); }))
        : Promise.resolve(own.slice(0, cfg.maxBranches == null ? 6 : cfg.maxBranches)
            .map(function (r) { return { entry: {}, repo: r }; }));

      return resolved.then(function (list) {
        var missing = list.filter(function (x) { return x.missing; }).map(function (x) { return x.missing; });
        var shown = list.filter(function (x) { return x.repo; }).map(function (x) { return x.repo.id; });
        // By hand: nothing else appears unless showOthers is on. Automatic: the rest go on the main line.
        var minor = !manual || cfg.showOthers
          ? own.filter(function (r) { return shown.indexOf(r.id) < 0; })
          : [];
        // A repository that could not be found still shows its project if it has a title.
        var jobs = list.filter(function (x) { return x.repo || x.entry.title; }).map(function (x, i) {
          return x.repo ? detail(x.repo, x.entry) : withoutRepo(x.entry, i);
        });
        return Promise.all(jobs).then(function (projects) {
          if (!manual) {
            projects.sort(function (a, b) { return new Date(b.pushed) - new Date(a.pushed); });
          }
          return { profile: profile, projects: projects, minor: minor, missing: missing };
        });
      });
    });
  }

  /* ---------- Sample data, shown until a username is set ---------- */
  function sample() {
    function daysAgo(n) { return new Date(Date.now() - n * DAY).toISOString(); }
    return {
      sample: true,
      profile: { login: "your-username", name: "", bio: "", avatar: "", url: "https://github.com",
        location: "", repos: 4, created: daysAgo(900) },
      projects: [
        { ref: "sample-project", title: "Sample project", link: "https://example.com", image: "", role: "",
          desc: "This is where your summary appears: what the project is and what it does. The button below goes to the live project, and the repository is attached underneath.",
          topics: ["React", "Firebase", "Health"], pushed: daysAgo(2), state: "active", hash: "9f2c41a",
          repo: { full: "your-username/sample-project", url: "https://github.com", lang: "TypeScript",
            langs: { TypeScript: 61200, CSS: 14800, HTML: 5200, JavaScript: 2400 }, stars: 3, license: "MIT", pushed: daysAgo(2) },
          commits: null },
        { ref: "team-project", title: "Team project", link: "", image: "", role: "",
          desc: "A project whose repository belongs to a team or an organisation. With no live link, the attached repository is the way in.",
          topics: ["Python", "Data"], pushed: daysAgo(160), state: "merged", hash: "a83d0f6",
          repo: { full: "sample-org/team-project", url: "https://github.com", lang: "Python",
            langs: { Python: 48000, "Jupyter Notebook": 21000, Shell: 1500 }, stars: 0, license: "", pushed: daysAgo(160) },
          commits: null }
      ],
      minor: []
    };
  }

  /* ---------- Rendering ---------- */
  var MERGE = '<svg class="curve merge" viewBox="0 0 48 40" preserveAspectRatio="none"><path d="M0 0 C0 24 48 16 48 40"/></svg>';
  var FORK = '<svg class="curve fork" viewBox="0 0 48 40" preserveAspectRatio="none"><path d="M48 0 C48 24 0 16 0 40"/></svg>';
  var RAIL = '<div class="rail" aria-hidden="true">' + MERGE + '<span class="lane"></span>' + FORK +
    '<span class="dot merge-dot"></span><span class="dot fork-dot"></span><span class="tip"></span></div>';
  var REPO_ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">' +
    '<circle cx="4" cy="3.5" r="1.75"/><circle cx="4" cy="12.5" r="1.75"/><circle cx="12" cy="5.5" r="1.75"/>' +
    '<path d="M4 5.25v5.5M12 7.25c0 2.5-3 2.75-8 3.5"/></svg>';

  function link(label, url, cls) {
    var u = safeUrl(url);
    if (!u) return "";
    var ext = /^https?:/i.test(u) ? ' target="_blank" rel="noopener"' : "";
    return '<a class="btn ' + (cls || "") + '" href="' + esc(u) + '"' + ext + ">" + esc(label) + (ext ? " ↗" : "") + "</a>";
  }

  function headHTML(d) {
    var p = d.profile;
    var placeholder = !cfg.name || cfg.name === "Your Name";
    var name = (placeholder && (p.name || (!d.sample && p.login))) || cfg.name || "Your Name";
    var tagline = cfg.tagline || p.bio || "";
    var initials = name.split(/\s+/).map(function (w) { return w.charAt(0); }).join("").slice(0, 2).toUpperCase();
    document.title = name + " · Portfolio";

    var facts = ['commit <b>' + fakeHash(name + new Date().toDateString()) + "</b>"];
    if (p.location) facts.push(esc(p.location));
    facts.push("<b>" + d.projects.length + "</b> " + (d.projects.length === 1 ? "project" : "projects"));
    if (p.created) facts.push("on GitHub since <b>" + new Date(p.created).getFullYear() + "</b>");

    var links = link("GitHub", p.url, "solid");
    Object.keys(cfg.links || {}).forEach(function (k) { links += link(k, cfg.links[k]); });

    return '<section class="row head">' +
      '<div class="avatar" aria-hidden="true">' + (p.avatar ? '<img src="' + esc(safeUrl(p.avatar)) + '" alt="">' : esc(initials)) + "</div>" +
      '<div class="body">' +
        '<div class="refs"><span class="ref">HEAD</span><span class="hash">→</span><span class="ref outline">main</span>' +
          '<span class="hash">@' + esc(p.login) + "</span></div>" +
        "<h1>" + esc(name) + "</h1>" +
        (tagline ? '<p class="tagline">' + esc(tagline) + "</p>" : "") +
        '<div class="facts">' + facts.map(function (f) { return "<span>" + f + "</span>"; }).join("") + "</div>" +
        '<div class="links">' + links + "</div>" +
      "</div></section>";
  }

  function langsHTML(repo) {
    var entries = [];
    if (repo.langs && Object.keys(repo.langs).length) {
      var total = 0;
      Object.keys(repo.langs).forEach(function (k) { total += repo.langs[k]; });
      entries = Object.keys(repo.langs).map(function (k) { return { name: k, pct: (repo.langs[k] / total) * 100 }; })
        .sort(function (a, b) { return b.pct - a.pct; });
      if (entries.length > 5) {
        var rest = entries.slice(4).reduce(function (s, e) { return s + e.pct; }, 0);
        entries = entries.slice(0, 4).concat([{ name: "Other", pct: rest }]);
      }
    } else if (repo.lang) {
      entries = [{ name: repo.lang, pct: 100 }];
    }
    if (!entries.length) return "";
    var bar = entries.map(function (e) {
      return '<i style="flex:' + e.pct.toFixed(2) + ";--lc:" + langColor(e.name) + '"></i>';
    }).join("");
    var key = entries.map(function (e) {
      var pct = e.pct >= 99.95 ? "100" : e.pct < 1 ? "<1" : e.pct.toFixed(0);
      return '<span><i style="--lc:' + langColor(e.name) + '"></i><b>' + esc(e.name) + "</b> " + pct + "%</span>";
    }).join("");
    return '<span class="langs"><span class="langbar" role="img" aria-label="Language mix">' + bar +
      '</span><span class="langkey">' + key + "</span></span>";
  }

  // The repository, attached under the project as one clickable card.
  function repoHTML(repo) {
    if (!repo) return "";
    var cut = repo.full.indexOf("/");
    var meta = [];
    if (repo.pushed) meta.push("updated " + ago(repo.pushed));
    if (repo.stars) meta.push("★ " + plural(repo.stars, "star"));
    if (repo.license) meta.push(repo.license);
    return '<div class="attached"><p class="mini"># repository</p>' +
      '<a class="repo" href="' + esc(safeUrl(repo.url)) + '" target="_blank" rel="noopener">' +
        '<span class="repo-top">' + REPO_ICON +
          '<span class="repo-name">' + esc(repo.full.slice(0, cut + 1)) + "<b>" + esc(repo.full.slice(cut + 1)) + "</b></span>" +
          '<span class="repo-go">GitHub ↗</span></span>' +
        langsHTML(repo) +
        (meta.length ? '<span class="repo-meta">' + esc(meta.join(" · ")) + "</span>" : "") +
      "</a></div>";
  }

  function commitsHTML(p) {
    if (!p.commits || !p.commits.length) return "";
    var items = p.commits.map(function (c) {
      var inner = '<span class="sha">' + esc(c.sha.slice(0, 7)) + '</span><span class="msg">' + esc(c.msg) +
        "</span><time>" + esc(ago(c.date)) + "</time>";
      var u = safeUrl(c.url);
      return "<li>" + (u ? '<a href="' + esc(u) + '" target="_blank" rel="noopener">' + inner + "</a>"
        : '<span class="plain">' + inner + "</span>") + "</li>";
    }).join("");
    return '<div class="commits"><p class="mini"># recent commits</p><ol>' + items + "</ol></div>";
  }

  // The first sentence shows on its own; clicking it drops down the rest of the summary.
  // A blank line in a summary starts a new paragraph.
  function descHTML(desc) {
    var paras = String(desc || "").split(/\n\s*\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!paras.length) return "";
    var m = /^([\s\S]+?[.!?])\s+([\s\S]+)$/.exec(paras[0]);
    var lead = m ? m[1] : paras[0];
    var rest = (m ? [m[2]] : []).concat(paras.slice(1));
    if (!rest.length) return '<p class="desc">' + esc(lead) + "</p>";
    return '<details class="more"><summary class="desc">' + esc(lead) +
      ' <span class="toggle" aria-hidden="true"></span></summary>' +
      rest.map(function (s) { return '<p class="desc">' + esc(s) + "</p>"; }).join("") + "</details>";
  }

  function branchHTML(p, i) {
    var when = p.state === "active"
        ? '<span class="pulse"></span>' + (p.pushed ? "open · updated " + esc(ago(p.pushed)) : "in progress")
      : p.state === "archived" ? "archived · " + esc(monthYear(p.pushed))
      : p.pushed ? "merged · " + esc(monthYear(p.pushed)) : "";
    // The title goes to the live project if there is one, otherwise to the repository.
    // With its own linkLabel, only the labelled button goes there.
    var url = (p.linkLabel ? "" : safeUrl(p.link)) || (p.repo ? safeUrl(p.repo.url) : "");
    var title = url ? '<a href="' + esc(url) + '"' + (/^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : "") + ">" +
      esc(p.title) + "</a>" : esc(p.title);
    var img = safeUrl(p.image);
    var visit = link(p.linkLabel || "Visit project", p.link, "solid");

    return '<article class="row branch" data-state="' + (p.state === "active" ? "active" : "merged") +
      '" style="--c:var(--b' + ((i % 5) + 1) + ')">' + RAIL +
      '<div class="body">' +
        '<div class="refline"><span class="ref">' + esc(p.ref) + "</span>" +
          (p.role ? '<span class="tag">' + esc(p.role) + "</span>" : "") +
          (when ? '<span class="when">' + when + "</span>" : "") +
          '<span class="hash">' + esc(p.hash) + "</span></div>" +
        "<h2>" + title + "</h2>" +
        descHTML(p.desc) +
        (img ? '<img class="shot" src="' + esc(img) + '" alt="Screenshot of ' + esc(p.title) + '" loading="lazy">' : "") +
        (p.topics.length ? '<ul class="topics">' + p.topics.slice(0, 8).map(function (t) {
          return '<li class="tag">' + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
        (visit ? '<div class="actions">' + visit + "</div>" : "") +
        repoHTML(p.repo) +
        commitsHTML(p) +
      "</div></article>";
  }

  function ghostHTML() {
    if (!cfg.nextUp) return "";
    return '<article class="row branch ghost" data-state="active">' + RAIL +
      '<div class="body"><div class="refline"><span class="ref">next</span><span class="when">not pushed yet</span></div>' +
      "<p>" + esc(cfg.nextUp) + "</p></div></article>";
  }

  function minorHTML(r) {
    var side = [r.lang, ago(r.pushed)].filter(Boolean).join(" · ");
    return '<section class="row minor"><span class="node"></span>' +
      '<a href="' + esc(safeUrl(r.url)) + '" target="_blank" rel="noopener">' +
      '<span class="hash sha-col">' + fakeHash(r.id) + "</span>" +
      '<span><span class="name">' + esc(r.name) + "</span>" +
        (r.desc ? ' <span class="what">— ' + esc(r.desc) + "</span>" : "") + "</span>" +
      '<span class="side">' + esc(side) + "</span></a></section>";
  }

  function rootHTML(d) {
    var links = link("GitHub", d.profile.url);
    Object.keys(cfg.links || {}).forEach(function (k) { links += link(k, cfg.links[k]); });
    return '<div class="row gap"></div><section class="row root"><span class="node"></span><div class="body">' +
      '<div class="refline"><span class="ref outline">root</span><span class="hash">initial commit</span></div>' +
      "<h2>About</h2>" +
      (cfg.about ? '<p class="about">' + esc(cfg.about) + "</p>" : "") +
      '<div class="links">' + links + "</div>" +
      '<p class="end">(END)</p></div></section>';
  }

  function label(text) { return '<div class="row label"><span># ' + esc(text) + "</span></div>"; }

  function render(d) {
    var html = headHTML(d) + ghostHTML();
    if (d.projects.length) {
      var current = d.projects.filter(function (p) { return p.current; });
      var done = d.projects.filter(function (p) { return !p.current; });
      if (current.length) html += label("currently working on") + current.map(branchHTML).join("");
      if (done.length) {
        if (current.length) html += label("completed");
        html += done.map(function (p, i) {
          // Under "completed", a recently pushed project still reads as merged, not open.
          if (current.length && p.state === "active") p.state = "merged";
          return branchHTML(p, i + current.length);
        }).join("");
      }
    } else if (!d.sample) {
      html += label("no projects yet. Add one to the projects list in config.js.");
    }
    if (d.minor.length) {
      html += label("also on main") + d.minor.map(minorHTML).join("");
    }
    html += rootHTML(d);
    graph.innerHTML = html;
    if (d.missing && d.missing.length) {
      say("Could not find on GitHub: <b>" + d.missing.map(esc).join("</b>, <b>") +
        "</b>. Check the spelling in <b>config.js</b>. Private repositories cannot be attached.");
    }
    animate();
  }

  function animate() {
    var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("anim");
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -12% 0px" });
    document.querySelectorAll(".branch").forEach(function (el) { io.observe(el); });
  }

  function say(html) { notice.innerHTML = html; notice.hidden = false; }

  /* ---------- Theme switch ---------- */
  document.getElementById("theme").addEventListener("click", function () {
    var root = document.documentElement;
    var dark = root.dataset.theme ? root.dataset.theme === "dark"
      : window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches;
    root.dataset.theme = dark ? "light" : "dark";
    try { localStorage.setItem("pf-theme", root.dataset.theme); } catch (e) {}
  });

  /* ---------- Go ---------- */
  if (!user) {
    say("Sample data. Open <b>config.js</b> and set <b>githubUsername</b> to load your own repositories.");
    render(sample());
  } else if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(user)) {
    say("<b>" + esc(user) + "</b> is not a valid GitHub username. Check <b>githubUsername</b> in config.js.");
    render(sample());
  } else {
    fromGitHub().then(render).catch(function (err) {
      if (err.status === 404) {
        say("GitHub has no user called <b>" + esc(user) + "</b>. Check <b>githubUsername</b> in config.js. Sample data is shown below.");
      } else if (err.status === 403 || err.status === 429) {
        say("GitHub's hourly limit for anonymous requests is used up. Your repositories will load again within the hour. Sample data is shown below.");
      } else {
        say("Could not reach GitHub (" + esc(err.message) + "). Sample data is shown below.");
      }
      render(sample());
    });
  }
})();
