/* Mikano Motors homepage: progressive enhancement only.
   Everything renders and works without this file. */
(function () {
  "use strict";

  document.documentElement.classList.add("js");

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------- Hero entrance ---------- */
  function revealHero() {
    var hero = document.querySelector(".hero");
    if (!hero) return;
    // Two frames so the initial hidden state is painted before transitioning.
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { hero.classList.add("is-ready"); });
    });
  }

  /* ---------- Background videos ----------
     Autoplay muted, honour reduced motion, pause when off screen,
     and expose a pause/play control (WCAG 2.2.2). */
  function initVideos() {
    var videos = document.querySelectorAll("[data-bg-video]");

    videos.forEach(function (video) {
      var section = video.closest("section");
      var toggle = section && section.querySelector("[data-video-toggle]");
      var label = toggle && toggle.querySelector("[data-video-toggle-label]");
      var userPaused = false;
      var hasVideo = true;

      function setToggle(paused) {
        if (!toggle) return;
        toggle.setAttribute("aria-pressed", paused ? "true" : "false");
        var text = paused ? "Play background video" : "Pause background video";
        toggle.setAttribute("aria-label", text);
        if (label) label.textContent = text;
      }

      // Optional pacing, set per video in the HTML:
      //   data-hold="1200"       show the still (poster) this long before the first play
      //   data-start="1.5"       begin from this time, so the still flows into the motion
      //   data-slow-until="4.3"  play the opening up to this time slowed down...
      //   data-slow-rate="0.5"   ...at this speed, then carry on at normal speed
      var holdMs = parseInt(video.getAttribute("data-hold") || "0", 10);
      //   data-poster-portrait / data-start-portrait   used when a phone held upright gets
      //   the portrait file (picked by the <source media> query)
      var portrait = window.matchMedia("(max-width: 720px) and (orientation: portrait)").matches;
      var portraitPoster = video.getAttribute("data-poster-portrait");
      if (portrait && portraitPoster) video.poster = portraitPoster;
      var startAt = parseFloat(video.getAttribute("data-start") || "0");
      if (portrait && video.hasAttribute("data-start-portrait")) startAt = parseFloat(video.getAttribute("data-start-portrait")) || 0;
      var slowUntil = parseFloat(video.getAttribute("data-slow-until") || "0");
      var slowRate = parseFloat(video.getAttribute("data-slow-rate") || "1");
      //   data-rate="0.7"        overall playback speed (1 = normal)
      var baseRate = parseFloat(video.getAttribute("data-rate") || "1");
      var started = false;
      var holdTimer = null;

      function syncRate() {
        if (!slowUntil && baseRate === 1) return;
        var rate = slowUntil && video.currentTime < slowUntil ? slowRate : baseRate;
        if (video.playbackRate !== rate) video.playbackRate = rate;
      }
      if (baseRate !== 1) video.defaultPlaybackRate = baseRate;
      if (slowUntil) {
        // Check every frame where supported, so the switch to normal speed is exact.
        if ("requestVideoFrameCallback" in video) {
          var onFrame = function () { syncRate(); video.requestVideoFrameCallback(onFrame); };
          video.requestVideoFrameCallback(onFrame);
        }
        video.addEventListener("timeupdate", syncRate);
        video.addEventListener("seeked", syncRate);
      }

      function play() {
        syncRate();
        var p = video.play();
        if (p && typeof p.catch === "function") p.catch(function () { setToggle(true); });
      }

      var waitingForIntro = false;
      function tryPlay() {
        if (!hasVideo || userPaused || reduceMotion.matches) return;
        if (document.documentElement.classList.contains("is-intro")) {
          // Hold the video still until the intro screen has gone.
          if (!waitingForIntro) {
            waitingForIntro = true;
            document.addEventListener("intro:done", function () { waitingForIntro = false; tryPlay(); }, { once: true });
          }
          return;
        }
        if (started) { play(); return; }
        if (holdTimer) return;
        holdTimer = setTimeout(function () {
          holdTimer = null;
          if (userPaused || reduceMotion.matches) return;
          started = true;
          if (!startAt) { play(); return; }
          // Seek first (once the file's timing is known), then play from there.
          var seekThenPlay = function () {
            video.addEventListener("seeked", play, { once: true });
            try { video.currentTime = startAt; } catch (e) { play(); }
          };
          if (video.readyState >= 1) seekThenPlay();
          else video.addEventListener("loadedmetadata", seekThenPlay, { once: true });
        }, holdMs);
      }

      function cancelHold() {
        if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
      }

      // If the file is missing or fails, keep the poster and hide the control.
      // Only the last <source> failing means no file could play: a skipped source
      // (such as the portrait file on a desktop screen) also fires "error".
      var sources = video.querySelectorAll("source");
      var source = sources[sources.length - 1];
      (source || video).addEventListener("error", function () {
        hasVideo = false;
        if (toggle) toggle.hidden = true;
      });

      video.addEventListener("playing", function () {
        if (toggle) toggle.hidden = false;
        setToggle(false);
      });
      video.addEventListener("pause", function () { setToggle(true); });

      if (reduceMotion.matches) {
        video.removeAttribute("autoplay");
        video.pause();
        // Still offer play so people can opt in.
        video.addEventListener("loadeddata", function () { if (hasVideo && toggle) toggle.hidden = false; }, { once: true });
        setToggle(true);
      }

      if (toggle) {
        toggle.addEventListener("click", function () {
          if (video.paused) {
            userPaused = false;
            cancelHold();
            started = true;
            play();
          } else {
            userPaused = true;
            video.pause();
          }
        });
      }

      // Save battery: pause when scrolled away, resume when back.
      if ("IntersectionObserver" in window) {
        new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) tryPlay();
            else { cancelHold(); if (!video.paused) video.pause(); }
          });
        }, { threshold: 0.1 }).observe(video);
      } else {
        tryPlay();
      }

      reduceMotion.addEventListener && reduceMotion.addEventListener("change", function (e) {
        if (e.matches) video.pause(); else tryPlay();
      });
    });
  }

  /* ---------- Scroll reveal ---------- */
  function initReveal() {
    var items = document.querySelectorAll("[data-reveal]");
    if (!items.length) return;

    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-visible");
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });

    items.forEach(function (el) { io.observe(el); });

    // Items near the very end of the page can sit inside the -10% margin even
    // when fully scrolled, so reveal whatever is on screen once the bottom is reached.
    function revealAtBottom() {
      var doc = document.documentElement;
      if (window.innerHeight + window.scrollY < doc.scrollHeight - 4) return;
      items.forEach(function (el) {
        if (el.classList.contains("is-visible")) return;
        if (el.getBoundingClientRect().top < window.innerHeight) {
          el.classList.add("is-visible");
          io.unobserve(el);
        }
      });
    }
    window.addEventListener("scroll", revealAtBottom, { passive: true });
  }

  /* ---------- Menu drawer ---------- */
  /* Our story: awards accordion. One open at a time; the photo follows it. */
  function initAwards() {
    var list = document.querySelector("[data-awards]");
    var media = document.querySelector("[data-story-media]");
    if (!list || !media) return;

    var toggles = list.querySelectorAll("[data-award]");
    var images = media.querySelectorAll("[data-story-img]");

    function showImage(key) {
      images.forEach(function (img) {
        var on = img.getAttribute("data-story-img") === key;
        img.classList.toggle("is-active", on);
        if (on && img.loading === "lazy") img.loading = "eager";
      });
    }

    function setOpen(toggle, open) {
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
      toggle.closest(".award").classList.toggle("is-open", open);
    }

    toggles.forEach(function (toggle) {
      toggle.addEventListener("click", function () {
        var opening = toggle.getAttribute("aria-expanded") !== "true";
        toggles.forEach(function (t) { setOpen(t, false); });
        if (opening) setOpen(toggle, true);
        showImage(opening ? toggle.getAttribute("data-award") : "default");
      });
    });

    // Warm the award photos once the section is near, so the swap is instant.
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (entries) {
        if (!entries[0].isIntersecting) return;
        images.forEach(function (img) { img.loading = "eager"; });
        io.disconnect();
      }, { rootMargin: "400px 0px" });
      io.observe(media);
    }
  }

  /* Footer newsletter: checks the address and confirms on screen.
     Not connected to a mailing list yet; wire the submit to Mikano's provider. */
  function initNewsletter() {
    var form = document.querySelector("[data-newsletter]");
    if (!form) return;
    var input = form.querySelector('input[type="email"]');
    var status = form.querySelector(".newsletter__status");

    function say(msg, type) {
      status.textContent = msg;
      status.classList.toggle("is-error", type === "error");
      status.classList.toggle("is-success", type === "success");
    }

    input.addEventListener("input", function () {
      if (input.getAttribute("aria-invalid") === "true" && input.validity.valid) {
        input.removeAttribute("aria-invalid");
        say("", null);
      }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      input.value = input.value.trim();
      if (!input.value || !input.validity.valid) {
        input.setAttribute("aria-invalid", "true");
        say(input.value ? "Enter a valid email address, like name@example.com." : "Enter your email address to subscribe.", "error");
        input.focus();
        return;
      }
      input.removeAttribute("aria-invalid");
      say("Thanks. You're on the list, look out for our next update.", "success");
      form.reset();
    });
  }

  function initMenu() {
    var toggle = document.querySelector("[data-menu-toggle]");
    var menu = document.querySelector("[data-menu]");
    if (!toggle || !menu) return;

    var label = toggle.querySelector("span");
    var panel = menu.querySelector(".menu__panel");

    function open() {
      menu.hidden = false;
      // Allow the display change to apply before animating.
      requestAnimationFrame(function () { menu.classList.add("is-open"); });
      toggle.setAttribute("aria-expanded", "true");
      if (label) label.textContent = "Close";
      document.body.classList.add("menu-open");
      var first = menu.querySelector("a");
      if (first) first.focus();
    }

    function close(returnFocus) {
      menu.classList.remove("is-open");
      toggle.setAttribute("aria-expanded", "false");
      if (label) label.textContent = "Menu";
      document.body.classList.remove("menu-open");
      var done = function () { menu.hidden = true; };
      if (reduceMotion.matches) done(); else setTimeout(done, 400);
      if (returnFocus) toggle.focus();
    }

    toggle.addEventListener("click", function () {
      toggle.getAttribute("aria-expanded") === "true" ? close(false) : open();
    });

    // Click on the backdrop (outside the panel) closes.
    menu.addEventListener("click", function (e) {
      if (!panel.contains(e.target)) close(true);
    });

    // Close after following an in-page link.
    menu.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener("click", function () { close(false); });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") close(true);
    });
  }

  /* ---------- Page theme ----------
     While a [data-theme="dark"] section crosses the middle of the screen,
     the whole page fades to dark; it fades back to light once it leaves. */
  function initTheme() {
    var darkSections = document.querySelectorAll('[data-theme="dark"]');
    if (!darkSections.length || !("IntersectionObserver" in window)) return;
    var root = document.documentElement;
    var active = new Set();

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) active.add(entry.target);
        else active.delete(entry.target);
      });
      root.classList.toggle("theme-dark", active.size > 0);
    }, { rootMargin: "-45% 0px -45% 0px" });

    darkSections.forEach(function (s) { io.observe(s); });
  }

  /* Vehicle page: highlight tabs (arrow keys move between tabs, as ARIA tabs expect). */
  function initTabs() {
    document.querySelectorAll("[data-tabs]").forEach(function (list) {
      var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));

      function select(tab, focus) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute("aria-selected", on ? "true" : "false");
          t.tabIndex = on ? 0 : -1;
          var panel = document.getElementById(t.getAttribute("aria-controls"));
          if (!panel) return;
          panel.hidden = !on;
          if (on && !reduceMotion.matches) {
            panel.classList.remove("is-entering");
            void panel.offsetWidth; // restart the entrance animation
            panel.classList.add("is-entering");
          }
        });
        if (focus) tab.focus();
      }

      tabs.forEach(function (tab, i) {
        tab.addEventListener("click", function () { select(tab, false); });
        tab.addEventListener("keydown", function (e) {
          var next = null;
          if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
          else if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
          else if (e.key === "Home") next = tabs[0];
          else if (e.key === "End") next = tabs[tabs.length - 1];
          if (next) { e.preventDefault(); select(next, true); }
        });
      });
    });
  }

  /* Full-screen photo viewer. Returns open(photos, index, opener). */
  function makeLightbox() {
    var dialog = document.querySelector("[data-lightbox]");
    if (!dialog || typeof dialog.showModal !== "function") return null;
    var img = dialog.querySelector("[data-lightbox-img]");
    var count = dialog.querySelector("[data-lightbox-count]");
    var photos = [];
    var index = 0;
    var opener = null;

    function show(i) {
      index = (i + photos.length) % photos.length;
      img.src = photos[index].src;
      img.alt = photos[index].alt || "";
      count.textContent = "Photo " + (index + 1) + " of " + photos.length;
    }
    dialog.querySelector("[data-lightbox-prev]").addEventListener("click", function () { show(index - 1); });
    dialog.querySelector("[data-lightbox-next]").addEventListener("click", function () { show(index + 1); });
    dialog.querySelector("[data-lightbox-close]").addEventListener("click", function () { dialog.close(); });
    dialog.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); show(index + 1); }
      if (e.key === "ArrowLeft") { e.preventDefault(); show(index - 1); }
    });
    dialog.addEventListener("click", function (e) { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener("close", function () {
      document.documentElement.style.overflow = "";
      if (opener) opener.focus();
    });

    return function open(list, i, from) {
      photos = list;
      opener = from || null;
      var multi = photos.length > 1;
      dialog.querySelector("[data-lightbox-prev]").hidden = !multi;
      dialog.querySelector("[data-lightbox-next]").hidden = !multi;
      show(i || 0);
      dialog.showModal();
      document.documentElement.style.overflow = "hidden";
    };
  }

  /* Vehicle page: every Changan model, with exterior colours, interior and engine photos. */
  function initRanges() {
    var openLightbox = makeLightbox();
    document.querySelectorAll("[data-range]").forEach(function (root) { initRange(root, openLightbox); });
  }

  function initRange(root, openLightbox) {
    var dataEl = root.querySelector("[data-range-data]");
    if (!dataEl) return;
    var models = JSON.parse(dataEl.textContent);
    var byKey = {};
    models.forEach(function (m) { byKey[m.key] = m; });

    var rail = root.querySelector("[data-range-rail]");
    var cards = rail ? Array.prototype.slice.call(rail.querySelectorAll("[data-model]")) : [];
    var filters = Array.prototype.slice.call(root.querySelectorAll("[data-filter]"));
    var progress = root.querySelector("[data-range-progress]");
    var prevRail = root.querySelector("[data-range-prev]");
    var nextRail = root.querySelector("[data-range-next]");
    var mainBtn = root.querySelector("[data-viewer-open]");
    var mainImg = root.querySelector("[data-viewer-img]");
    var count = root.querySelector("[data-viewer-count]");
    var side = root.querySelector("[data-viewer-side]");
    var tabs = Array.prototype.slice.call(root.querySelectorAll("[data-view]"));
    var options = root.querySelector("[data-viewer-options]");
    var cta = root.querySelector("[data-viewer-cta]");
    var status = root.querySelector("[data-viewer-status]");
    var viewer = root.querySelector(".viewer");
    var LABELS = { exterior: "Exterior", interior: "Interior", wheels: "Wheels", engine: "Engine" };

    var state = { model: null, view: "exterior", colour: 0, index: 0 };

    function setOf(m, view, colour) {
      if (view === "exterior") return m.colours[colour].images;
      return m[view] || [];
    }
    function current() { return setOf(state.model, state.view, state.colour); }
    function isCutout(src) { return /\.png$/i.test(src); }

    function setImg(el, photo) {
      el.src = photo.src;
      el.alt = photo.alt || "";
      el.width = photo.w;
      el.height = photo.h;
      el.classList.toggle("is-cutout", isCutout(photo.src));
    }

    /* Crossfade: the new photo loads, then fades in over the old one (about 0.28s),
       so a colour change reads as the car changing rather than a jump. */
    function crossfade(box, photo, animate) {
      var imgs = box.querySelectorAll("img");
      var old = imgs[imgs.length - 1];
      if (old && old.getAttribute("src") === photo.src) return;
      if (!old || !animate || reduceMotion.matches) {
        for (var k = 0; k < imgs.length - 1; k++) box.removeChild(imgs[k]);
        if (!old) { old = document.createElement("img"); box.insertBefore(old, box.firstChild); }
        setImg(old, photo);
        if (old === mainImg) old.alt = photo.alt || "";
        return;
      }
      var token = (box._xfade || 0) + 1;
      box._xfade = token;
      var next = document.createElement("img");
      setImg(next, photo);
      next.alt = old.alt === "" ? "" : (photo.alt || "");
      next.classList.add("is-entering");
      var show = function () {
        if (box._xfade !== token) return; // a newer change has started
        old.insertAdjacentElement("afterend", next);
        requestAnimationFrame(function () {
          requestAnimationFrame(function () {
            next.classList.remove("is-entering");
            // A cutout has a see-through background, so fade the old photo out beneath it.
            if (isCutout(photo.src)) old.classList.add("is-leaving");
          });
        });
        setTimeout(function () {
          if (box._xfade !== token) return;
          box.querySelectorAll("img").forEach(function (im) { if (im !== next) box.removeChild(im); });
        }, 320);
      };
      if (next.decode) next.decode().then(show, show); else { next.onload = show; next.onerror = show; }
    }

    function renderMain(animate) {
      var list = current();
      var photo = list[state.index];
      count.textContent = (state.index + 1) + " / " + list.length;
      root.querySelector(".viewer__pager").hidden = list.length < 2;
      crossfade(mainBtn, photo, animate);
    }

    /* The two side tiles show the next photos of the same car, colour and view.
       Clicking one moves it into the large frame. */
    function renderSide(animate) {
      var list = current();
      var picks = [];
      for (var i = 1; i < list.length && picks.length < 2; i++) picks.push((state.index + i) % list.length);
      viewer.classList.toggle("is-single", picks.length === 0);
      viewer.classList.toggle("is-pair", picks.length === 1);
      var tiles = side.querySelectorAll(".viewer__thumb");
      // Keep the tiles when the count is unchanged, so their photos can crossfade.
      if (tiles.length !== picks.length) {
        side.innerHTML = "";
        picks.forEach(function () {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "viewer__thumb";
          b.addEventListener("click", function () { go(parseInt(b.getAttribute("data-index"), 10)); });
          side.appendChild(b);
        });
        tiles = side.querySelectorAll(".viewer__thumb");
        animate = false;
      }
      picks.forEach(function (j, n) {
        var b = tiles[n];
        b.setAttribute("data-index", j);
        b.setAttribute("aria-label", "Show photo " + (j + 1) + " of " + list.length);
        var cur = b.querySelector("img");
        if (cur) cur.alt = "";
        crossfade(b, { src: list[j].src, w: list[j].w, h: list[j].h, alt: "" }, animate);
      });
      side.hidden = !picks.length;
    }

    function go(i) {
      state.index = i;
      renderMain(true);
      renderSide(true);
      renderOptions();
    }

    function renderTabs() {
      tabs.forEach(function (t) {
        var v = t.getAttribute("data-view");
        var has = setOf(state.model, v, state.colour).length > 0;
        t.hidden = !has;
        var on = v === state.view;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
      });
    }

    function renderOptions() {
      var m = state.model;
      options.innerHTML = "";
      var chips = document.createElement("div");
      chips.className = "viewer__chips";
      var caption = document.createElement("p");
      caption.className = "viewer__caption";

      if (state.view === "exterior") {
        chips.setAttribute("role", "radiogroup");
        chips.setAttribute("aria-label", "Colour");
        m.colours.forEach(function (c, i) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "swatch";
          b.setAttribute("role", "radio");
          b.setAttribute("aria-checked", i === state.colour ? "true" : "false");
          b.setAttribute("aria-label", c.name);
          b.title = c.name;
          b.tabIndex = i === state.colour ? 0 : -1;
          b.style.setProperty("--swatch", c.hex);
          b.appendChild(document.createElement("span"));
          b.addEventListener("click", function () { pickColour(i, false); });
          b.addEventListener("keydown", function (e) {
            var n = null;
            if (e.key === "ArrowRight" || e.key === "ArrowDown") n = (i + 1) % m.colours.length;
            if (e.key === "ArrowLeft" || e.key === "ArrowUp") n = (i - 1 + m.colours.length) % m.colours.length;
            if (n !== null) { e.preventDefault(); pickColour(n, true); }
          });
          chips.appendChild(b);
        });
        var c = m.colours[state.colour];
        caption.innerHTML = "<strong></strong>";
        caption.firstChild.textContent = c.name;
        caption.appendChild(document.createTextNode(m.colours.length > 1
          ? " · " + m.colours.length + " colours"
          : ""));
      } else {
        var list = current();
        if (state.view === "wheels") chips.classList.add("viewer__chips--wheels");
        list.forEach(function (p, i) {
          var b = document.createElement("button");
          b.type = "button";
          b.className = "mini" + (isCutout(p.src) ? " is-cutout" : "");
          b.setAttribute("aria-label", LABELS[state.view] + " photo " + (i + 1) + " of " + list.length);
          if (i === state.index) b.setAttribute("aria-current", "true");
          var im = document.createElement("img");
          im.loading = "lazy";
          im.src = p.src;
          im.alt = "";
          b.appendChild(im);
          b.addEventListener("click", function () { go(i); });
          chips.appendChild(b);
        });
        caption.innerHTML = "<strong></strong>";
        caption.firstChild.textContent = LABELS[state.view];
        caption.appendChild(document.createTextNode(" · " + list.length + (list.length === 1 ? " photo" : " photos")));
      }
      options.appendChild(chips);
      options.appendChild(caption);
    }

    function pickColour(i, focus) {
      state.colour = i;
      state.index = 0;
      renderMain(true);
      renderSide(true);
      renderOptions();
      status.textContent = state.model.full + " in " + state.model.colours[i].name;
      if (focus) options.querySelectorAll(".swatch")[i].focus();
    }

    function renderCta() {
      if (!cta) return;
      var m = state.model;
      cta.querySelector("span").textContent = "Test drive the " + m.name;
    }

    function renderAll(animate) {
      renderTabs();
      renderMain(animate);
      renderSide(animate);
      renderOptions();
      renderCta();
    }

    function selectModel(key, animate) {
      state.model = byKey[key];
      state.view = "exterior";
      state.colour = 0;
      state.index = 0;
      cards.forEach(function (c) {
        var on = c.getAttribute("data-model") === key;
        c.classList.toggle("is-current", on);
        c.setAttribute("aria-pressed", on ? "true" : "false");
      });
      renderAll(animate);
      if (animate) status.textContent = "Now viewing the " + state.model.full;
    }

    cards.forEach(function (c) {
      c.addEventListener("click", function () {
        selectModel(c.getAttribute("data-model"), true);
        var top = root.querySelector(".viewer").getBoundingClientRect().top;
        if (top > window.innerHeight * 0.6) {
          root.querySelector(".viewer").scrollIntoView({ behavior: reduceMotion.matches ? "auto" : "smooth", block: "center" });
        }
      });
    });

    tabs.forEach(function (t, i) {
      t.addEventListener("click", function () { state.view = t.getAttribute("data-view"); state.index = 0; renderAll(true); });
      t.addEventListener("keydown", function (e) {
        var visible = tabs.filter(function (x) { return !x.hidden; });
        var k = visible.indexOf(t);
        var n = null;
        if (e.key === "ArrowRight") n = visible[(k + 1) % visible.length];
        if (e.key === "ArrowLeft") n = visible[(k - 1 + visible.length) % visible.length];
        if (n) { e.preventDefault(); n.click(); n.focus(); }
      });
    });

    root.querySelector("[data-viewer-prev]").addEventListener("click", function () {
      var n = current().length; go((state.index - 1 + n) % n);
    });
    root.querySelector("[data-viewer-next]").addEventListener("click", function () {
      var n = current().length; go((state.index + 1) % n);
    });
    mainBtn.addEventListener("click", function () {
      if (openLightbox) openLightbox(current(), state.index, mainBtn);
    });

    /* Body-type filter */
    filters.forEach(function (f) {
      f.addEventListener("click", function () {
        var type = f.getAttribute("data-filter");
        filters.forEach(function (x) { x.setAttribute("aria-pressed", x === f ? "true" : "false"); });
        cards.forEach(function (c) {
          var li = c.parentNode;
          li.hidden = type !== "All" && li.getAttribute("data-type") !== type;
        });
        rail.scrollLeft = 0;
        updateRail();
      });
    });

    if (!rail) { selectModel(models[0].key, false); return; }

    /* Rail progress bar and arrows */
    function updateRail() {
      var max = rail.scrollWidth - rail.clientWidth;
      var ratio = rail.scrollWidth ? rail.clientWidth / rail.scrollWidth : 1;
      progress.style.width = Math.min(100, ratio * 100) + "%";
      var pos = max > 0 ? rail.scrollLeft / max : 0;
      progress.style.transform = "translateX(" + (pos * (1 / Math.min(1, ratio) - 1) * 100) + "%)";
      prevRail.disabled = rail.scrollLeft <= 2;
      nextRail.disabled = rail.scrollLeft >= max - 2;
    }
    function step(dir) {
      var card = rail.querySelector(".model-card-wrap:not([hidden])");
      var w = card ? card.getBoundingClientRect().width + 16 : 280;
      rail.scrollBy({ left: dir * w * Math.max(1, Math.floor(rail.clientWidth / w)), behavior: reduceMotion.matches ? "auto" : "smooth" });
    }
    prevRail.addEventListener("click", function () { step(-1); });
    nextRail.addEventListener("click", function () { step(1); });
    rail.addEventListener("scroll", updateRail, { passive: true });
    window.addEventListener("resize", updateRail);

    selectModel(cards[0].getAttribute("data-model"), false);
    // Start the rail with the current model in view.
    var currentCard = rail.querySelector(".is-current");
    if (currentCard) rail.scrollLeft = currentCard.parentNode.offsetLeft - rail.offsetLeft - 2;
    updateRail();
  }

  /* Vehicle page: the sticky bar underlines the section you are reading. */
  function initVbar() {
    var links = document.querySelectorAll("[data-vbar-link]");
    if (!links.length || !("IntersectionObserver" in window)) return;
    var byId = {};
    links.forEach(function (a) { byId[a.getAttribute("href").slice(1)] = a; });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        links.forEach(function (a) { a.classList.remove("is-active"); a.removeAttribute("aria-current"); });
        var link = byId[entry.target.id];
        if (link) { link.classList.add("is-active"); link.setAttribute("aria-current", "true"); }
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Object.keys(byId).forEach(function (id) {
      var section = document.getElementById(id);
      if (section) io.observe(section);
    });
  }

  /* Homepage intro: black screen with the logo for about 3 seconds, then the page. */
  function runIntro(then) {
    var root = document.documentElement;
    var intro = document.querySelector("[data-intro]");
    if (!intro || !root.classList.contains("is-intro")) { then(); return; }
    var hold = reduceMotion.matches ? 1200 : 2700; // logo fades in, holds, fades out
    setTimeout(function () {
      intro.classList.add("is-done");
      root.classList.remove("is-intro");
      document.dispatchEvent(new CustomEvent("intro:done"));
      then();
      setTimeout(function () { if (intro.parentNode) intro.parentNode.removeChild(intro); }, 700);
    }, hold);
  }

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initVideos();
    initReveal();
    initMenu();
    initAwards();
    initNewsletter();
    initTabs();
    initRanges();
    initVbar();
    runIntro(revealHero);
  });
})();
