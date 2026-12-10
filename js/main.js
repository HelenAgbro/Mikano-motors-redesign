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
        if (label) label.textContent = paused ? "Play background video" : "Pause background video";
      }

      // Optional pacing, set per video in the HTML:
      //   data-hold="1200"       show the still (poster) this long before the first play
      //   data-start="1.5"       begin from this time, so the still flows into the motion
      //   data-slow-until="4.3"  play the opening up to this time slowed down...
      //   data-slow-rate="0.5"   ...at this speed, then carry on at normal speed
      var holdMs = parseInt(video.getAttribute("data-hold") || "0", 10);
      var startAt = parseFloat(video.getAttribute("data-start") || "0");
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

      function tryPlay() {
        if (!hasVideo || userPaused || reduceMotion.matches) return;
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
      var source = video.querySelector("source");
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

  document.addEventListener("DOMContentLoaded", function () {
    initTheme();
    initVideos();
    initReveal();
    initMenu();
    initAwards();
    initNewsletter();
    revealHero();
  });
})();
