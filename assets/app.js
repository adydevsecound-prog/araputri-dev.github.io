/* Portfolio — React 18 (UMD/CDN) + htm. No build step, no eval.
   Display content lives in assets/data.json; the GitHub REST API provides the
   profile photo + public repos, with data.json as the offline fallback. */
(() => {
  "use strict";

  const boot = document.getElementById("root");
  if (!boot) return;

  const depsReady = typeof React !== "undefined"
    && typeof ReactDOM !== "undefined"
    && typeof htm !== "undefined";
  if (!depsReady) {
    boot.textContent = "Could not load app dependencies. Please refresh.";
    return;
  }

  const { useState, useEffect, useCallback } = React;
  const html = htm.bind(React.createElement);

  /* ---------------- constants ---------------- */
  const GITHUB_USER = "adydevsecound-prog"; // profile photo + GitHub API
  const GITHUB = "https://github.com";
  const API = "https://api.github.com";
  const REL = "noopener noreferrer";
  const NO_DESC = "No description.";
  const CACHE_KEY = `gh:${GITHUB_USER}`;
  const CACHE_TTL = 30 * 60 * 1000; // 30 min; trims unauthenticated rate-limit usage
  const REPOS_PER_PAGE = 6;
  const DEFAULT_LEVEL = 80;

  /* Keys that assets/data.json is allowed to override. */
  const CONTENT_KEYS = [
    "title", "name", "role", "bio", "location", "email", "linkedin",
    "about", "skills", "otherSoftware", "languages", "experience", "projects",
  ];

  /* Fallback content, used until/unless data.json loads. */
  const CONFIG = {
    username: GITHUB_USER,
    title: "Ara Putri",
    name: "Ara Putri",
    role: "Data Analyst & Business Intelligence Enthusiast",
    bio: "Environmental Engineering graduate transitioning into Data Analysis & Business Intelligence.",
    location: "",
    email: "",
    linkedin: "",
    about: [],
    skills: [],
    otherSoftware: [],
    languages: [],
    experience: [],
    projects: [],
  };

  const ICONS = {
    github: "M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.1 4.7 18 5 18 5c.7 1.7.3 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z",
    mail: "M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4.2-8 5-8-5V6l8 5 8-5v2.2Z",
    star: "M12 2l2.9 6.3 6.6.7-4.9 4.5 1.4 6.5L12 16.9 6 20l1.4-6.5-4.9-4.5 6.6-.7L12 2Z",
    repo: "M3 3h18v4H3V3Zm0 7h18v4H3v-4Zm0 7h18v4H3v-4Z",
    users: "M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-8 1a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm8 2c-2.7 0-8 1.3-8 4v2h16v-2c0-2.7-5.3-4-8-4Zm-8 .9c-2.3 0-6 1.1-6 3.2V21h4v-2c0-1.2.6-2.3 1.6-3.1a9.5 9.5 0 0 0-0.6 0Z",
    linkedin: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065zm1.782 13.019H3.555V9h3.564v11.452z",
    check: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 15-5-5 1.4-1.4L11 14.2l6.6-6.6L19 9l-8 8Z",
    arrowUp: "M12 4l-8 8h5v8h6v-8h5l-8-8Z",
  };

  /* ---------------- helpers ---------------- */
  const nf = new Intl.NumberFormat("en-US");

  const asArray = (value) => (Array.isArray(value) ? value : []);

  const clampPercent = (value) => Math.max(0, Math.min(100, Number(value) || 0));

  const isSafeUrl = (value) => typeof value === "string" && /^(https?:\/\/|mailto:)/i.test(value.trim());

  const safeUrl = (value, fallback = "#") => (isSafeUrl(value) ? value.trim() : fallback);

  const safeEmail = (value) => (
    typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()) ? value.trim() : ""
  );

  const githubUrl = (username) => `${GITHUB}/${encodeURIComponent(String(username))}`;

  const avatarUrl = (username) => `${githubUrl(username)}.png?size=460`;

  const mailto = (email) => `mailto:${safeEmail(email)}`;

  const totalStars = (repos) => asArray(repos).reduce((sum, repo) => sum + (repo.stargazers_count || 0), 0);

  const prefersReducedMotion = () => (
    typeof window !== "undefined"
    && typeof window.matchMedia === "function"
    && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );

  /* ---------------- content loading ---------------- */
  function loadContent(data) {
    if (!data || typeof data !== "object") return;
    for (const key of CONTENT_KEYS) {
      const value = data[key];
      if (Array.isArray(value) || typeof value === "string") CONFIG[key] = value;
    }
  }

  /* ---------------- GitHub data layer ---------------- */
  function readCache() {
    try {
      const raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      const { at, data } = JSON.parse(raw);
      return Date.now() - at < CACHE_TTL ? data : null;
    } catch {
      return null; // unreadable cache is treated as a miss
    }
  }

  function writeCache(data) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), data }));
    } catch {
      // storage unavailable (private mode / quota) — caching is best-effort
    }
  }

  async function fetchJson(url, signal) {
    const res = await fetch(url, {
      signal,
      headers: { Accept: "application/vnd.github+json" },
      referrerPolicy: "strict-origin-when-cross-origin",
      cache: "default",
    });
    if (!res.ok) throw new Error(`GitHub API ${res.status}`);
    return res.json();
  }

  function useGithub() {
    const [state, setState] = useState(() => {
      const cached = readCache();
      return cached ? { ...cached, status: "ready" } : { status: "loading", user: null, repos: [] };
    });

    const load = useCallback(async (signal) => {
      try {
        const [user, repos] = await Promise.all([
          fetchJson(`${API}/users/${GITHUB_USER}`, signal),
          fetchJson(`${API}/users/${GITHUB_USER}/repos?sort=updated&per_page=${REPOS_PER_PAGE}`, signal),
        ]);
        const data = { user, repos: asArray(repos) };
        writeCache(data);
        setState({ ...data, status: "ready" });
      } catch (err) {
        if (err.name === "AbortError") return;
        setState((prev) => (prev.status === "ready" ? prev : { status: "fallback", user: null, repos: [] }));
      }
    }, []);

    useEffect(() => {
      if (state.status === "ready") return undefined;
      const ctrl = new AbortController();
      load(ctrl.signal);
      return () => ctrl.abort();
    }, [load, state.status]);

    return state;
  }

  /* Reveal sections as they scroll into view (native IntersectionObserver). */
  function useReveal() {
    useEffect(() => {
      if (typeof window === "undefined" || typeof document.querySelectorAll !== "function") return undefined;
      const els = [...document.querySelectorAll("[data-reveal]")];
      if (!("IntersectionObserver" in window)) {
        els.forEach((el) => el.classList.add("in"));
        return undefined;
      }
      const io = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        });
      }, { threshold: 0, rootMargin: "0px 0px -8% 0px" });
      els.forEach((el) => io.observe(el));
      return () => io.disconnect();
    }, []);
  }

  /* ---------------- small pieces ---------------- */
  const Icon = ({ name }) => html`
    <svg class="icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false">
      <path d=${ICONS[name] || ""} />
    </svg>`;

  const ChipGroup = ({ title, items }) => {
    const list = asArray(items).filter((item) => item && item.name);
    if (!list.length) return null;
    return html`
      <div class="skill-group">
        <h3 class="skill-group__title">${title}</h3>
        <ul class="chips">
          ${list.map((item) => html`
            <li class="chip" key=${item.name}>
              ${item.name}${item.level ? html` <span class="chip__level">${item.level}</span>` : null}
            </li>`)}
        </ul>
      </div>`;
  };

  const ProjectCard = ({ project }) => html`
    <article class="card">
      ${project.lang ? html`<span class="tag">${project.lang}</span>` : null}
      <h3><a href=${project.url} target="_blank" rel=${REL}>${project.name}</a></h3>
      <p>${project.description}</p>
      <div class="card__meta">
        <span><${Icon} name="star" /> ${nf.format(project.stars || 0)}</span>
        <span><${Icon} name="repo" /> ${nf.format(project.forks || 0)}</span>
        ${project.home ? html`<span><a href=${project.home} target="_blank" rel=${REL}>Demo</a></span>` : null}
      </div>
    </article>`;

  /* ---------------- sections ---------------- */
  const Header = () => html`
    <header class="header">
      <div class="wrap header__in">
        <a class="brand" href="#top">
          <span class="brand__mark" aria-hidden="true">A</span>
          <span>${CONFIG.name}</span>
        </a>
        <nav class="nav" aria-label="Main navigation">
          <a href="#about">About</a>
          <a href="#projects">Projects</a>
          <a href="#skills">Skills</a>
          <a href="#contact">Contact</a>
        </nav>
      </div>
    </header>`;

  const Hero = ({ user }) => {
    const name = (user && user.name) || CONFIG.name;
    const bio = (user && user.bio) || CONFIG.bio;
    const email = safeEmail(CONFIG.email);
    const linkedin = safeUrl(CONFIG.linkedin, "");
    return html`
      <section class="hero wrap" id="top" data-reveal>
        <div class="hero__grid">
          <div>
            <p class="eyebrow">Available for projects</p>
            <h1>Hi, I'm <span>${name}</span></h1>
            <p class="role">${CONFIG.role}</p>
            <p class="bio">${bio}</p>
            <div class="cta">
              <a class="btn btn--solid" href=${githubUrl(CONFIG.username)} target="_blank" rel=${REL}>
                <${Icon} name="github" /> View GitHub
              </a>
              ${email ? html`<a class="btn" href=${mailto(email)}><${Icon} name="mail" /> Email</a>` : null}
              ${linkedin ? html`<a class="btn" href=${linkedin} target="_blank" rel=${REL}><${Icon} name="linkedin" /> LinkedIn</a>` : null}
            </div>
          </div>
          <div class="avatar">
            <img src=${(user && user.avatar_url) || avatarUrl(CONFIG.username)}
                 alt=${`Profile photo of ${name}`} width="460" height="460" loading="eager" decoding="async"
                 referrerPolicy="no-referrer" />
            <span class="avatar__badge" role="img" aria-label="Verified GitHub account" title="Verified GitHub account">
              <${Icon} name="check" />
            </span>
          </div>
        </div>
      </section>`;
  };

  const Stats = ({ user, repos, status }) => {
    const items = [
      { icon: "repo", value: user ? nf.format(user.public_repos) : "—", label: "Public repositories" },
      { icon: "users", value: user ? nf.format(user.followers) : "—", label: "Followers" },
      { icon: "star", value: user ? nf.format(totalStars(repos)) : "—", label: "Total stars" },
      { icon: "check", value: status === "ready" ? "Active" : "Ready", label: "Profile status" },
    ];
    return html`
      <section class="wrap" aria-label="Profile summary" data-reveal>
        <div class="stats">
          ${items.map((item) => html`
            <div class="stat" key=${item.label}>
              <b><${Icon} name=${item.icon} /> ${item.value}</b>
              <small>${item.label}</small>
            </div>`)}
        </div>
      </section>`;
  };

  const ExperienceItem = ({ entry }) => html`
    <li class="exp__item">
      <span class="exp__dot" aria-hidden="true"></span>
      <div class="exp__body">
        <div class="exp__top">
          <h4 class="exp__role">${entry.role}</h4>
          ${entry.period ? html`<span class="exp__period">${entry.period}</span>` : null}
        </div>
        ${entry.company ? html`<p class="exp__company">${entry.company}</p>` : null}
        ${asArray(entry.points).length ? html`
          <ul class="exp__points">
            ${asArray(entry.points).map((point, index) => html`<li key=${index}>${point}</li>`)}
          </ul>` : null}
      </div>
    </li>`;

  const About = () => {
    const paragraphs = asArray(CONFIG.about).filter(Boolean);
    const experience = asArray(CONFIG.experience).filter((entry) => entry && (entry.role || entry.company));
    if (!paragraphs.length && !experience.length) return null;
    return html`
      <section class="section wrap" id="about" data-reveal>
        <div class="section__head">
          <h2>About</h2>
        </div>
        ${paragraphs.length ? html`<div class="about">
          ${paragraphs.map((text, index) => html`<p key=${index}>${text}</p>`)}
        </div>` : null}
        ${experience.length ? html`
          <div class="exp">
            <h3 class="exp__title">Experience</h3>
            <ol class="exp__list">
              ${experience.map((entry, index) => html`<${ExperienceItem} entry=${entry} key=${index} />`)}
            </ol>
          </div>` : null}
      </section>`;
  };

  const Projects = ({ repos, status }) => {
    const curated = asArray(CONFIG.projects).map((project, index) => ({
      id: `curated-${index}`,
      name: project.name,
      url: safeUrl(project.url),
      description: project.description || NO_DESC,
      lang: project.language,
      stars: project.stars,
      forks: project.forks,
      home: safeUrl(project.demo, ""),
    }));
    // GitHub repos, minus the site repo itself (e.g. *.github.io).
    const fromGithub = status === "ready"
      ? asArray(repos)
          .filter((repo) => !String(repo.name).endsWith(".github.io"))
          .map((repo) => ({
            id: `gh-${repo.id}`,
            name: repo.name,
            url: safeUrl(repo.html_url),
            description: repo.description || NO_DESC,
            lang: repo.language,
            stars: repo.stargazers_count,
            forks: repo.forks_count,
            home: safeUrl(repo.homepage, ""),
          }))
      : [];
    const list = [...curated, ...fromGithub];
    const loading = status === "loading" && !curated.length;
    const subtitle = status === "ready"
      ? "Curated work plus public repos from GitHub, sorted by most recent update."
      : "Offline mode: showing sample projects. GitHub data is unavailable right now.";

    return html`
      <section class="section wrap" id="projects" data-reveal>
        <div class="section__head">
          <h2>Featured projects</h2>
          <p>${subtitle}</p>
        </div>
        ${loading
          ? html`<div class="grid">${[0, 1, 2].map((index) => html`<div class="skeleton" key=${index}></div>`)}</div>`
          : html`<div class="grid">
              ${list.map((project) => html`<${ProjectCard} project=${project} key=${project.id} />`)}
            </div>`}
      </section>`;
  };

  const Skills = () => {
    const list = asArray(CONFIG.skills)
      .map((skill) => (typeof skill === "string" ? { name: skill, level: DEFAULT_LEVEL } : skill))
      .filter((skill) => skill && skill.name);
    const software = asArray(CONFIG.otherSoftware);
    const languages = asArray(CONFIG.languages);
    if (!list.length && !software.length && !languages.length) return null;
    return html`
      <section class="section wrap" id="skills" data-reveal>
        <div class="section__head">
          <h2>Skills</h2>
          <p>The tools and technologies I use every day.</p>
        </div>
        <ul class="skills">
          ${list.map((skill) => {
            const level = clampPercent(skill.level);
            return html`
              <li class="skill" key=${skill.name}>
                <div class="skill__top">
                  <span>${skill.name}</span>
                  <span class="skill__pct">${level}%</span>
                </div>
                <div class="skill__track" role="progressbar" aria-valuenow=${level} aria-valuemin="0" aria-valuemax="100" aria-label=${skill.name}>
                  <span class="skill__bar" style=${{ width: `${level}%` }}></span>
                </div>
              </li>`;
          })}
        </ul>
        <${ChipGroup} title="Other Software" items=${software} />
        <${ChipGroup} title="Languages" items=${languages} />
      </section>`;
  };

  const Footer = ({ user }) => {
    const email = safeEmail(CONFIG.email);
    const location = CONFIG.location || (user && user.location) || "";
    const linkedin = safeUrl(CONFIG.linkedin, "");
    return html`
      <footer class="footer" id="contact" data-reveal>
        <div class="wrap footer__in">
          <div>
            <strong>${CONFIG.name}</strong>
            ${location ? html`<p class="footer__loc">${location}</p>` : null}
            <p class="footer__line">
              ${email ? html`<a href=${mailto(email)}>${email}</a>` : "Open to collaboration."}
            </p>
          </div>
          <nav class="socials" aria-label="Social links">
            <a href=${githubUrl(CONFIG.username)} target="_blank" rel=${REL} aria-label="GitHub">
              <${Icon} name="github" />
            </a>
            ${linkedin ? html`<a href=${linkedin} target="_blank" rel=${REL} aria-label="LinkedIn"><${Icon} name="linkedin" /></a>` : null}
            ${email ? html`<a href=${mailto(email)} aria-label="Email"><${Icon} name="mail" /></a>` : null}
          </nav>
        </div>
        <div class="wrap note">© ${new Date().getFullYear()} ${CONFIG.name}. Built with React 18 + htm via CDN.</div>
      </footer>`;
  };

  const ScrollTop = () => {
    const [visible, setVisible] = useState(false);
    useEffect(() => {
      if (typeof window === "undefined") return undefined;
      const onScroll = () => setVisible(window.scrollY > 400);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
      return () => window.removeEventListener("scroll", onScroll);
    }, []);
    if (!visible) return null;
    const toTop = () => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    return html`
      <button class="to-top" type="button" aria-label="Scroll back to top" onClick=${toTop}>
        <${Icon} name="arrowUp" />
      </button>`;
  };

  const App = () => {
    const state = useGithub();
    useReveal();
    return html`
      <${React.Fragment}>
        <${Header} />
        <main id="main">
          <${Hero} user=${state.user} />
          <${Stats} user=${state.user} repos=${state.repos} status=${state.status} />
          <${About} />
          <${Projects} repos=${state.repos} status=${state.status} />
          <${Skills} />
        </main>
        <${Footer} user=${state.user} />
        <${ScrollTop} />
      <//>`;
  };

  /* ---------------- bootstrap ---------------- */
  const root = ReactDOM.createRoot(boot);
  fetch("assets/data.json", { cache: "no-cache" })
    .then((res) => (res.ok ? res.json() : null))
    .then(loadContent)
    .catch(() => {
      // data.json is optional — keep the built-in fallback content
    })
    .then(() => {
      document.title = String(CONFIG.title || CONFIG.name || document.title);
      root.render(html`<${App} />`);
    });
})();
