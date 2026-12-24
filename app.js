/* سُفرة — cart, dish viewer, map, tabs, search. No dependencies. */
(function () {
  "use strict";

  var WA_NUMBER = "201271317617";
  var STORE = "sufra_order_v1";
  var MAP_POS = [30.0038, 31.4249];

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var money = function (n) { return n.toLocaleString("en-US"); };

  var state = { items: [], name: "", note: "" };
  var els = {};

  /* ------------------------------------------------------------ store */
  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return;
      var saved = JSON.parse(raw);
      if (saved && Array.isArray(saved.items)) {
        state.items = saved.items.filter(function (it) {
          return it && it.id && it.name && typeof it.price === "number" && it.qty > 0;
        });
      }
      state.name = typeof saved.name === "string" ? saved.name : "";
      state.note = typeof saved.note === "string" ? saved.note : "";
    } catch (err) { /* storage blocked: run without it */ }
  }

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(state)); } catch (err) { /* ignore */ }
  }

  function total() { return state.items.reduce(function (s, it) { return s + it.price * it.qty; }, 0); }
  function count() { return state.items.reduce(function (s, it) { return s + it.qty; }, 0); }

  function buildMessage() {
    var lines = ["السلام عليكم، عايز أطلب من منيو سُفرة:", ""];
    state.items.forEach(function (it) {
      lines.push("• " + it.qty + " × " + it.name + " — " + money(it.price * it.qty) + " ج.م");
    });
    lines.push("");
    lines.push("الإجمالي: " + money(total()) + " ج.م");
    if (state.name.trim()) lines.push("الاسم: " + state.name.trim());
    if (state.note.trim()) lines.push("العنوان / الترابيزة: " + state.note.trim());
    return lines.join("\n");
  }

  function waHref(msg) { return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(msg); }

  /* ------------------------------------------------------------ cart render */
  function render() {
    var n = count(), sum = total();

    var prevN = render._n || 0;
    els.count.textContent = n;
    if (n !== prevN && els.cartBtn) {
      els.cartBtn.classList.remove("is-bump");
      void els.cartBtn.offsetWidth;
      els.cartBtn.classList.add("is-bump");
    }
    render._n = n;
    els.count.hidden = n === 0;
    els.count.style.display = n === 0 ? "none" : "grid";
    els.total.textContent = money(sum);
    els.obCount.textContent = n + (n === 1 ? " صنف" : " أصناف");
    els.obTotal.textContent = money(sum) + " ج.م";
    els.orderBar.hidden = n === 0;
    els.empty.hidden = n > 0;
    els.fields.hidden = n === 0;

    els.list.innerHTML = "";
    state.items.forEach(function (it) {
      var li = document.createElement("li");
      li.className = "cart-item";
      li.innerHTML =
        '<span class="thumb"><img alt="" loading="lazy" decoding="async" src="' + (it.photo || "assets/food/kofta.jpg") + '"></span>' +
        '<div class="cart-item-main"><h4></h4><span class="unit"></span></div>' +
        '<div class="qty">' +
          '<button type="button" data-dec aria-label="قلّل">−</button>' +
          '<span></span>' +
          '<button type="button" data-inc aria-label="زوّد">+</button>' +
        '</div>' +
        '<span class="line"></span>';
      $("h4", li).textContent = it.name;
      $(".unit", li).textContent = money(it.price) + " ج.م للصنف";
      $(".qty span", li).textContent = it.qty;
      $(".line", li).textContent = money(it.price * it.qty);
      $("[data-dec]", li).addEventListener("click", function () { step(it.id, -1); });
      $("[data-inc]", li).addEventListener("click", function () { step(it.id, 1); });
      els.list.appendChild(li);
    });

    if (n > 0) {
      els.send.setAttribute("href", waHref(buildMessage()));
      els.send.removeAttribute("aria-disabled");
    } else {
      els.send.setAttribute("href", "#");
      els.send.setAttribute("aria-disabled", "true");
    }
    if (document.activeElement !== els.name) els.name.value = state.name;
    if (document.activeElement !== els.note) els.note.value = state.note;
  }

  function step(id, delta) {
    var it = state.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    it.qty += delta;
    if (it.qty <= 0) state.items = state.items.filter(function (x) { return x.id !== id; });
    save(); render();
  }

  function addItem(data, btn) {
    var id = data.add || data.id;
    var existing = state.items.filter(function (x) { return x.id === id; })[0];
    if (existing) {
      existing.qty += 1;
    } else {
      var card = btn && btn.closest ? btn.closest("[data-id]") : null;
      var art = card ? card.getAttribute("data-art") : "kofta";
      var photo = card ? card.getAttribute("data-photo") : "assets/food/kofta.jpg";
      state.items.push({ id: id, name: data.name, price: Number(data.price), qty: 1, art: art, photo: photo });
    }
    save(); render();

    if (btn) {
      btn.classList.add("is-added");
      var label = $("span", btn);
      var old = label ? label.textContent : "";
      if (label) label.textContent = "اتضاف";
      window.setTimeout(function () {
        btn.classList.remove("is-added");
        if (label) label.textContent = old || "ضيف";
      }, 1100);
    }
  }

  /* ------------------------------------------------------------ cart drawer */
  var lastFocus = null;

  function openCart() {
    lastFocus = document.activeElement;
    els.cart.hidden = false;
    els.cartBtn.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
    els.close.focus();
  }

  function closeCart() {
    els.cart.hidden = true;
    els.cartBtn.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  /* ------------------------------------------------------------ dish viewer */
  var viewer = null, modulePromise = null, currentDish = null;

  function dishData(id) {
    var card = $('[data-id="' + id + '"]');
    if (!card) return null;
    return {
      id: id,
      name: card.getAttribute("data-name"),
      price: card.getAttribute("data-price"),
      art: card.getAttribute("data-art"),
      photo: card.getAttribute("data-photo"),
      desc: card.getAttribute("data-desc"),
      ing: (card.getAttribute("data-ing") || "").split("·").map(function (s) { return s.trim(); }).filter(Boolean)
    };
  }

  function openDish(id) {
    var d = dishData(id);
    if (!d) return;
    currentDish = d;

    els.dvName.textContent = d.name;
    els.dvPhoto.setAttribute("src", d.photo || "assets/food/mixed.jpg");
    els.dvPhoto.setAttribute("alt", d.name);
    els.dvDesc.textContent = d.desc;
    els.dvPrice.textContent = money(Number(d.price));
    els.dvWa.setAttribute("href", waHref("السلام عليكم، عايز أطلب: " + d.name + " (" + d.price + " ج.م) — من منيو سُفرة."));
    els.dvLoading.hidden = false;
    els.dvLabels.innerHTML = "";
    els.dvView.hidden = false;
    document.body.style.overflow = "hidden";
    els.dvClose.focus();

    if (viewer) { viewer.destroy(); viewer = null; }

    var start = function (mod) {
      if (els.dvView.hidden) return;
      els.dvLoading.hidden = true;
      try {
        viewer = mod.mount({
          canvas: els.dvCanvas,
          stage: els.dvStage,
          labelsHost: els.dvLabels,
          scene: d.art,
          photo: d.photo,
          labels: d.ing
        });
        if (!viewer) els.dvLoading.hidden = false;
      } catch (err) {
        els.dvLoading.hidden = false;
        els.dvLoading.textContent = "المتصفح مش مدعّم لعرض 3D — بس الصورة والتفاصيل موجودين.";
      }
    };

    if (!modulePromise) modulePromise = import("./dish3d.js");
    modulePromise.then(start).catch(function () {
      els.dvLoading.hidden = false;
      els.dvLoading.textContent = "مش قادر أحمّل عرض 3D دلوقتي.";
    });
  }

  function closeDish() {
    els.dvView.hidden = true;
    document.body.style.overflow = "";
    if (viewer) { viewer.destroy(); viewer = null; }
    els.dvLabels.innerHTML = "";
    currentDish = null;
  }

  /* ------------------------------------------------------------ map */
  var mapStarted = false;

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src; s.onload = resolve; s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  function startMap() {
    if (mapStarted) return;
    mapStarted = true;
    var link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "assets/leaflet/leaflet.css";
    document.head.appendChild(link);

    loadScript("assets/leaflet/leaflet.js").then(function () {
      var host = $("#map");
      if (!host || !window.L) return;
      var map = window.L.map(host, {
        center: MAP_POS, zoom: 15, scrollWheelZoom: false, zoomControl: true, attributionControl: true
      });
      window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: "&copy; OpenStreetMap"
      }).addTo(map);
      var pin = window.L.divIcon({
        className: "brand-pin",
        html: '<span class="brand-pin-ring"><span>س</span></span>',
        iconSize: [46, 46], iconAnchor: [23, 23]
      });
      window.L.marker(MAP_POS, { icon: pin, title: "سُفرة" }).addTo(map)
        .bindPopup('<b>سُفرة</b><br>١٥ شارع التسعين الشمالي، التجمع الخامس');
      map.once("click", function () { map.scrollWheelZoom.enable(); });
      host.classList.add("is-live");
      window.__sufraMap = map;
    }).catch(function () { /* static fallback stays */ });
  }

  function initMap() {
    var host = $("#map");
    if (!host) return;
    if (!("IntersectionObserver" in window)) { startMap(); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { startMap(); io.disconnect(); }
      });
    }, { rootMargin: "300px" });
    io.observe(host);
  }

  /* ------------------------------------------------------------ tabs + search */
  var tabs = [], sections = [];

  function setActive(id) {
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-target") === id;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
  }

  function goTo(id) {
    var el = document.getElementById(id);
    if (!el) return;
    var offset = ($(".site-header") ? $(".site-header").offsetHeight : 0) + ($("#tabbar") ? $("#tabbar").offsetHeight : 0) + 8;
    var top = el.getBoundingClientRect().top + window.pageYOffset - offset;
    window.scrollTo({ top: top, behavior: "smooth" });
  }

  function initTabs() {
    tabs = $$(".tab");
    sections = tabs.map(function (t) { return document.getElementById(t.getAttribute("data-target")); }).filter(Boolean);
    tabs.forEach(function (t) {
      t.addEventListener("click", function () {
        setActive(t.getAttribute("data-target"));
        goTo(t.getAttribute("data-target"));
      });
    });
    if ("IntersectionObserver" in window) {
      var spy = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) { if (e.isIntersecting) setActive(e.target.id); });
      }, { rootMargin: "-32% 0px -58% 0px", threshold: 0 });
      sections.forEach(function (s) { spy.observe(s); });
    }
  }

  function initSearch() {
    var input = $("#q");
    var noResults = $("#noResults");
    if (!input) return;
    input.addEventListener("input", function () {
      var q = input.value.trim().toLowerCase();
      var any = false;
      $$(".section").forEach(function (sec) {
        var cards = $$("[data-search]", sec);
        if (!cards.length) return;
        var shown = 0;
        cards.forEach(function (card) {
          var hay = (card.getAttribute("data-search") || "").toLowerCase();
          var hit = !q || hay.indexOf(q) !== -1;
          card.classList.toggle("is-filtered-out", !hit);
          if (hit) shown++;
        });
        sec.classList.toggle("is-filtered-out", !!q && shown === 0);
        if (shown > 0) any = true;
      });
      noResults.hidden = !(q && !any);
    });
  }

  function initReveal() {
    var items = $$(".reveal");
    if (!items.length || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -6% 0px" });
    items.forEach(function (el) { io.observe(el); });
    // safety: nothing stays invisible if the observer never fires
    window.setTimeout(function () { items.forEach(function (el) { el.classList.add("is-in"); }); }, 2500);
  }

  function initCascade() {
    var cards = $$(".dish, .fcard, .ocard");
    if (!cards.length || !("IntersectionObserver" in window)) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    document.documentElement.classList.add("js-cascade");
    cards.forEach(function (c) {
      var i = 0, sib = c;
      while ((sib = sib.previousElementSibling)) i++;
      c.style.setProperty("--d", (Math.min(i, 6) * 55) + "ms");
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); }
      });
    }, { rootMargin: "0px 0px -4% 0px", threshold: .04 });
    cards.forEach(function (c) { io.observe(c); });
    window.setTimeout(function () { cards.forEach(function (c) { c.classList.add("is-in"); }); }, 3000);
  }

  function initFooterFade() {
    var f = $(".site-footer");
    if (!f || !("IntersectionObserver" in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) { document.body.classList.toggle("at-footer", e.isIntersecting); });
    }, { threshold: 0.15 });
    io.observe(f);
  }

  function initHeader() {
    var header = $(".site-header");
    if (!header) return;
    var onScroll = function () { header.classList.toggle("is-stuck", window.scrollY > 6); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  /* ------------------------------------------------------------ boot */
  function init() {
    initCascade();
    initFooterFade();
    els.count = $("#cartCount");
    els.cart = $("#cart");
    els.cartBtn = $("#cartBtn");
    els.close = $("#cartClose");
    els.list = $("#cartList");
    els.empty = $("#cartEmpty");
    els.fields = $("#cartFields");
    els.total = $("#cartTotal");
    els.send = $("#cartSend");
    els.name = $("#fName");
    els.note = $("#fNote");
    els.orderBar = $("#orderBar");
    els.obCount = $("#obCount");
    els.obTotal = $("#obTotal");

    els.dvView = $("#dishView");
    els.dvPhoto = $("#dvPhoto");
    els.dvName = $("#dvName");
    els.dvDesc = $("#dvDesc");
    els.dvPrice = $("#dvPrice");
    els.dvWa = $("#dvWa");
    els.dvAdd = $("#dvAdd");
    els.dvStage = $("#dvStage");
    els.dvCanvas = $("#dvCanvas");
    els.dvLabels = $("#dvLabels");
    els.dvLoading = $("#dvLoading");
    els.dvClose = $(".dv-close");

    load();
    render();

    document.addEventListener("click", function (e) {
      var addBtn = e.target.closest ? e.target.closest("[data-add]") : null;
      if (addBtn) { e.preventDefault(); addItem(addBtn.dataset, addBtn); return; }
      var viewBtn = e.target.closest ? e.target.closest("[data-view]") : null;
      if (viewBtn) { e.preventDefault(); openDish(viewBtn.getAttribute("data-view")); return; }
    });

    els.cartBtn.addEventListener("click", openCart);
    $("#obOpen").addEventListener("click", openCart);
    els.close.addEventListener("click", closeCart);
    $("#cartScrim").addEventListener("click", closeCart);
    $$("[data-dv-close]").forEach(function (el) { el.addEventListener("click", closeDish); });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (!els.cart.hidden) closeCart();
      else if (!els.dvView.hidden) closeDish();
    });

    els.name.addEventListener("input", function () { state.name = els.name.value; save(); });
    els.note.addEventListener("input", function () { state.note = els.note.value; save(); });
    $("#cartClear").addEventListener("click", function () { state.items = []; save(); render(); });
    els.send.addEventListener("click", function (e) {
      if (els.send.getAttribute("aria-disabled") === "true") { e.preventDefault(); return; }
      // order goes out on WhatsApp: empty this visitor's cart once it is sent
      window.setTimeout(function () {
        state.items = [];
        save();
        render();
      }, 900);
    });

    els.dvAdd.addEventListener("click", function () {
      if (!currentDish) return;
      addItem({ id: currentDish.id, name: currentDish.name, price: currentDish.price }, els.dvAdd);
    });

    var year = $("#year");
    if (year) year.textContent = new Date().getFullYear();

    initTabs();
    initSearch();
    initReveal();
    initHeader();
    initMap();

    // deep links: jump to a section without waiting for smooth scroll
    if (location.hash.length > 1) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) {
        window.setTimeout(function () {
          var offset = ($(".site-header") ? $(".site-header").offsetHeight : 0) + ($("#tabbar") ? $("#tabbar").offsetHeight : 0) + 8;
          var root = document.documentElement;
          var prev = root.style.scrollBehavior;
          root.style.scrollBehavior = "auto";
          window.scrollTo(0, target.getBoundingClientRect().top + window.pageYOffset - offset);
          root.style.scrollBehavior = prev;
        }, 80);
      }
    }

    // hooks for automated checks
    window.__sufra = {
      openDish: openDish,
      closeDish: closeDish,
      setAngle: function (a) { if (viewer) viewer.setAngle(a); },
      viewer: function () { return viewer; }
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
