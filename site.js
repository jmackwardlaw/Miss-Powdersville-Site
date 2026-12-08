/* Hydrates the public page from /api/content.
   The HTML already contains the real copy, so if this fails for any reason
   the visitor still sees a complete, correct page. */
(function () {
  "use strict";

  // ponytail: admins are allowlisted, but this page carries a donation QR —
  // stored content is sanitized so a compromised editor account can't inject script.
  var ALLOWED = { STRONG: 1, B: 1, EM: 1, I: 1, BR: 1, A: 1 };

  function clean(html) {
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html");
    var root = doc.body.firstChild;
    (function walk(node) {
      var kids = Array.prototype.slice.call(node.childNodes);
      kids.forEach(function (child) {
        if (child.nodeType === 3) return; // text
        if (child.nodeType !== 1 || !ALLOWED[child.tagName]) {
          // unwrap: keep the text, drop the element
          while (child.firstChild) node.insertBefore(child.firstChild, child);
          node.removeChild(child);
          return;
        }
        var href = child.tagName === "A" ? child.getAttribute("href") : null;
        Array.prototype.slice.call(child.attributes).forEach(function (a) {
          child.removeAttribute(a.name);
        });
        if (href && /^(https?:|mailto:|tel:|#|\/)/i.test(href.trim())) {
          child.setAttribute("href", href.trim());
          child.setAttribute("rel", "noopener");
        }
        walk(child);
      });
    })(root);
    return root.innerHTML;
  }

  function applyText(content) {
    var text = content.text || {};
    document.querySelectorAll("[data-edit]").forEach(function (el) {
      var val = text[el.dataset.edit];
      if (typeof val !== "string" || !val.trim()) return;
      if (el.hasAttribute("data-list")) {
        el.innerHTML = val
          .split("\n")
          .map(function (line) { return line.trim(); })
          .filter(Boolean)
          .map(function (line) { return "<li>" + clean(line) + "</li>"; })
          .join("");
      } else {
        el.innerHTML = clean(val);
      }
    });

    document.querySelectorAll("[data-edit-href]").forEach(function (el) {
      var val = text[el.dataset.editHref];
      if (typeof val !== "string" || !val.trim()) return;
      var href = (el.dataset.hrefPrefix || "") + val.trim() + (el.dataset.hrefSuffix || "");
      if (/^(https?:|mailto:|tel:)/i.test(href)) el.setAttribute("href", href);
    });
  }

  function formatDate(iso) {
    var parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    if (!parts) return iso || "";
    var d = new Date(+parts[1], +parts[2] - 1, +parts[3]);
    return d.toLocaleDateString("en-US", {
      weekday: "long", month: "long", day: "numeric", year: "numeric"
    });
  }

  function applyAppearances(content) {
    var host = document.getElementById("appearance-list");
    if (!host) return;
    var items = Array.isArray(content.appearances) ? content.appearances : [];

    // Past dates drop off on their own, so nobody has to prune the list by hand.
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    var upcoming = items
      .filter(function (a) {
        var p = /^(\d{4})-(\d{2})-(\d{2})$/.exec(a && a.date);
        return p && new Date(+p[1], +p[2] - 1, +p[3]) >= today;
      })
      .sort(function (a, b) { return a.date < b.date ? -1 : 1; });

    if (!upcoming.length) return; // keep the "nothing scheduled" message in the HTML

    host.innerHTML = "";
    upcoming.forEach(function (a) {
      var card = document.createElement("article");
      card.className = "appearance";

      var when = document.createElement("p");
      when.className = "appearance-date";
      when.textContent = formatDate(a.date) + (a.time ? " · " + a.time : "");

      var what = document.createElement("h3");
      what.textContent = a.event || "Appearance";

      card.appendChild(when);
      card.appendChild(what);

      if (a.location) {
        var where = document.createElement("p");
        where.className = "appearance-where";
        where.textContent = a.location;
        card.appendChild(where);
      }
      if (a.note) {
        var note = document.createElement("p");
        note.className = "appearance-note";
        note.textContent = a.note;
        card.appendChild(note);
      }
      host.appendChild(card);
    });
  }

  // Photo slots stay empty until real photos are dropped into images/.
  // Show a deliberate placeholder rather than the browser's broken-image icon.
  document.querySelectorAll(".hero-photo img, .about-photo img").forEach(function (img) {
    function placeholder() {
      var box = img.parentNode;
      if (!box || box.querySelector(".photo-pending")) return;
      img.remove();
      var span = document.createElement("span");
      span.className = "photo-pending";
      span.textContent = "Photo coming soon";
      box.appendChild(span);
    }
    if (img.complete && img.naturalWidth === 0) placeholder();
    img.addEventListener("error", placeholder);
  });

  // Photos uploaded through /admin replace whatever is in images/.
  function applyPhotos(content) {
    var photos = (content && content.photos) || {};
    [
      ["hero", ".hero-photo", "Mattison Broome, Miss Powdersville 2027"],
      ["about", ".about-photo", "Mattison Broome"]
    ].forEach(function (slot) {
      var url = photos[slot[0]];
      if (typeof url !== "string" || !/^https:\/\//.test(url)) return;
      var box = document.querySelector(slot[1]);
      if (!box) return;
      box.innerHTML = "";                 // clears the "Photo coming soon" placeholder
      var img = document.createElement("img");
      img.alt = slot[2];
      img.src = url;
      box.appendChild(img);
    });
  }

  fetch("/api/content", { headers: { accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (content) {
      if (!content || typeof content !== "object") return;
      applyText(content);
      applyAppearances(content);
      applyPhotos(content);
    })
    .catch(function () { /* defaults in the HTML stand */ });
})();
