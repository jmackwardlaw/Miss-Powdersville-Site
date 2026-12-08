/* Admin editor. Reads the field list straight out of index.html, so the page
   itself is the single source of truth for what is editable and what it's called. */
(function () {
  "use strict";

  var SECTION_NAMES = {
    top: "Top of the page",
    help: "Help / crisis numbers",
    why: "My Why",
    platform: "The Platform",
    numbers: "The Facts",
    appearances: "Appearances heading",
    partner: "Partner With Me",
    about: "About Mattison",
    support: "Support / Donate"
  };

  var state = {
    token: null, role: null, email: null,
    fields: [], defaults: {}, appearances: [], admins: [], photos: {}, dirty: false
  };

  var $ = function (id) { return document.getElementById(id); };

  // ── tiny sanitizer, mirrors the one on the public page ──
  var ALLOWED = { STRONG: 1, B: 1, EM: 1, I: 1, BR: 1, A: 1 };
  function clean(html) {
    var doc = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html");
    var root = doc.body.firstChild;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (child) {
        if (child.nodeType === 3) return;
        if (child.nodeType !== 1 || !ALLOWED[child.tagName]) {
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
        }
        walk(child);
      });
    })(root);
    return root.innerHTML.trim();
  }
  function stripTags(html) {
    var d = document.createElement("div");
    d.innerHTML = html;
    return (d.textContent || "").trim();
  }

  function markDirty() {
    state.dirty = true;
    setMsg("", "");
    $("save").disabled = false;
  }
  function setMsg(text, kind) {
    var el = $("save-msg");
    el.textContent = text;
    el.className = "save-msg " + (kind || "");
  }

  // ── read the editable fields out of the live page ──
  function readFields(html) {
    var doc = new DOMParser().parseFromString(html, "text/html");
    var fields = [];
    var seen = {};

    doc.querySelectorAll("[data-edit]").forEach(function (el) {
      var key = el.dataset.edit;
      if (!key || seen[key]) return;
      seen[key] = 1;
      var isList = el.hasAttribute("data-list");
      var raw = isList
        ? Array.prototype.slice.call(el.querySelectorAll("li"))
            .map(function (li) { return stripTags(li.innerHTML); })
            .join("\n")
        : el.innerHTML.trim();
      var section = el.closest("section");
      var group = section
        ? SECTION_NAMES[section.id] || section.id || "Page"
        : (el.closest("footer") ? "Footer" : "Page");
      var plain = !isList && !/<[a-z]/i.test(raw) && raw.length <= 60;
      fields.push({
        key: key,
        label: el.dataset.label || key,
        group: group,
        kind: isList ? "list" : (plain ? "plain" : "rich"),
        ph: el.dataset.placeholder || "",
        def: raw
      });
    });

    doc.querySelectorAll("[data-edit-href]").forEach(function (el) {
      var key = el.dataset.editHref;
      if (!key || seen[key]) return;
      if (!el.dataset.label) return; // one labelled element per link key
      seen[key] = 1;
      var href = el.getAttribute("href") || "";
      var pre = el.dataset.hrefPrefix || "";
      var suf = el.dataset.hrefSuffix || "";
      if (pre && href.indexOf(pre) === 0) href = href.slice(pre.length);
      if (suf && href.slice(-suf.length) === suf) href = href.slice(0, -suf.length);
      fields.push({
        key: key, label: el.dataset.label, group: "Contact links",
        kind: "plain", def: href
      });
    });

    return fields;
  }

  // ── build the wording form ──
  function buildText() {
    var host = $("text-groups");
    host.innerHTML = "";
    var groups = [];
    var byName = {};
    state.fields.forEach(function (f) {
      if (!byName[f.group]) { byName[f.group] = []; groups.push(f.group); }
      byName[f.group].push(f);
    });

    groups.forEach(function (name, i) {
      var box = document.createElement("details");
      box.className = "group";
      if (i === 0) box.open = true;
      var sum = document.createElement("summary");
      sum.textContent = name;
      box.appendChild(sum);

      var body = document.createElement("div");
      body.className = "group-body";
      byName[name].forEach(function (f) { body.appendChild(fieldEl(f)); });
      box.appendChild(body);
      host.appendChild(box);
    });
  }

  function fieldEl(f) {
    var wrap = document.createElement("div");
    wrap.className = "field";
    var current = state.defaults[f.key] != null ? state.defaults[f.key] : f.def;

    if (f.kind === "rich") {
      var lab = document.createElement("span");
      lab.className = "lab";
      lab.textContent = f.label;
      wrap.appendChild(lab);

      var bar = document.createElement("div");
      bar.className = "richbar";
      [["B", "bold", ""], ["I", "italic", "i"]].forEach(function (b) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = b[0];
        btn.className = b[2];
        btn.title = b[1] === "bold" ? "Bold the selected text" : "Italicise the selected text";
        btn.addEventListener("mousedown", function (e) { e.preventDefault(); });
        btn.addEventListener("click", function () {
          ed.focus();
          // ponytail: execCommand is deprecated but is the only one-liner that
          // still works everywhere for bold/italic in a contenteditable.
          document.execCommand(b[1], false, null);
          markDirty();
        });
        bar.appendChild(btn);
      });
      wrap.appendChild(bar);

      var ed = document.createElement("div");
      ed.className = "rich";
      ed.contentEditable = "true";
      ed.dataset.key = f.key;
      ed.dataset.kind = "rich";
      ed.innerHTML = clean(current);
      ed.addEventListener("input", markDirty);
      wrap.appendChild(ed);
      return wrap;
    }

    var id = "f_" + f.key.replace(/\W/g, "_");
    var label = document.createElement("label");
    label.setAttribute("for", id);
    label.textContent = f.label;
    wrap.appendChild(label);

    var input;
    if (f.kind === "list") {
      input = document.createElement("textarea");
      input.rows = Math.max(4, current.split("\n").length + 1);
    } else {
      input = document.createElement("input");
      input.type = "text";
    }
    input.id = id;
    input.dataset.key = f.key;
    input.dataset.kind = f.kind;
    if (f.ph) input.placeholder = f.ph;
    input.value = current;
    input.addEventListener("input", markDirty);
    wrap.appendChild(input);
    return wrap;
  }

  // ── appearances ──
  function buildAppearances() {
    var host = $("appearances");
    host.innerHTML = "";
    if (!state.appearances.length) {
      var p = document.createElement("p");
      p.className = "empty";
      p.textContent = "Nothing scheduled yet. Use the button below to add the first one.";
      host.appendChild(p);
      return;
    }
    state.appearances.forEach(function (a, i) { host.appendChild(appearanceRow(a, i)); });
  }

  function appearanceRow(a, index) {
    var row = document.createElement("div");
    row.className = "row";

    var head = document.createElement("div");
    head.className = "row-head";
    var title = document.createElement("span");
    title.className = "row-title";
    title.textContent = "Appearance " + (index + 1);
    var del = document.createElement("button");
    del.type = "button";
    del.className = "btn-del";
    del.textContent = "Remove";
    del.addEventListener("click", function () {
      if (!confirm("Remove this appearance?\n\n" + (a.event || "(no name yet)"))) return;
      state.appearances.splice(index, 1);
      buildAppearances();
      markDirty();
    });
    head.appendChild(title);
    head.appendChild(del);
    row.appendChild(head);

    var grid = document.createElement("div");
    grid.className = "row-grid";

    function add(labelText, key, type, wide, placeholder) {
      var f = document.createElement("div");
      f.className = "field" + (wide ? " wide" : "");
      f.style.margin = "0";
      var id = "a" + index + "_" + key;
      var l = document.createElement("label");
      l.setAttribute("for", id);
      l.textContent = labelText;
      var i = type === "textarea" ? document.createElement("textarea") : document.createElement("input");
      if (type !== "textarea") i.type = type;
      if (type === "textarea") i.rows = 2;
      i.id = id;
      i.value = a[key] || "";
      if (placeholder) i.placeholder = placeholder;
      i.addEventListener("input", function () { a[key] = i.value; markDirty(); });
      f.appendChild(l);
      f.appendChild(i);
      grid.appendChild(f);
    }

    add("Date", "date", "date", false);
    add("Time (optional)", "time", "text", false, "6:00 pm");
    add("Event name", "event", "text", true, "Anderson County Fall Festival");
    add("Where", "location", "text", true, "Civic Center, Anderson SC");
    add("Extra note (optional)", "note", "textarea", true, "Free to attend, bring the family");

    row.appendChild(grid);
    return row;
  }

  // ── photos ──
  var PHOTO_SLOTS = [
    { key: "hero", label: "Main photo", hint: "Top of the page, beside her name. A tall (portrait) photo looks best." },
    { key: "about", label: "About photo", hint: "Next to her biography. A square-ish photo looks best." }
  ];

  /* Shrink in the browser before uploading: keeps phone photos well under the
     request size limit and means the website never serves an 8MB image. */
  function shrink(file, maxEdge) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth, h = img.naturalHeight;
        if (!w || !h) return reject(new Error("That image had no size."));
        var scale = Math.min(1, maxEdge / Math.max(w, h));
        w = Math.round(w * scale);
        h = Math.round(h * scale);
        var c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error(
          "The browser could not open that file. iPhone .HEIC photos often do this — " +
          "in the Photos app choose Share, then Options, then turn on Most Compatible, " +
          "or send yourself a JPG copy."
        ));
      };
      img.src = url;
    });
  }

  function buildPhotos() {
    var host = $("photos");
    host.innerHTML = "";
    PHOTO_SLOTS.forEach(function (slot) {
      var row = document.createElement("div");
      row.className = "row photo-row";

      var head = document.createElement("div");
      head.className = "row-head";
      var t = document.createElement("span");
      t.className = "row-title";
      t.textContent = slot.label;
      head.appendChild(t);
      row.appendChild(head);

      var hint = document.createElement("p");
      hint.className = "photo-hint";
      hint.textContent = slot.hint;
      row.appendChild(hint);

      var frame = document.createElement("div");
      frame.className = "photo-frame";
      var current = state.photos[slot.key];
      if (current) {
        var img = document.createElement("img");
        img.src = current;
        img.alt = slot.label;
        frame.appendChild(img);
      } else {
        var none = document.createElement("span");
        none.className = "photo-none";
        none.textContent = "No photo yet";
        frame.appendChild(none);
      }
      row.appendChild(frame);

      var pick = document.createElement("label");
      pick.className = "photo-pick";
      pick.textContent = current ? "Choose a different photo" : "Choose a photo";
      var input = document.createElement("input");
      input.type = "file";
      input.accept = "image/*";
      input.className = "visually-hidden";
      pick.appendChild(input);
      row.appendChild(pick);

      var status = document.createElement("p");
      status.className = "photo-status";
      row.appendChild(status);

      input.addEventListener("change", function () {
        var file = input.files && input.files[0];
        if (!file) return;
        status.className = "photo-status busy";
        status.textContent = "Shrinking photo…";
        shrink(file, 1600)
          .then(function (dataUrl) {
            status.textContent = "Uploading…";
            return fetch("/api/upload", {
              method: "POST",
              headers: {
                "content-type": "application/json",
                authorization: "Bearer " + state.token
              },
              body: JSON.stringify({ slot: slot.key, dataUrl: dataUrl })
            });
          })
          .then(function (r) {
            return r.json().then(function (d) { return { ok: r.ok, data: d }; });
          })
          .then(function (res) {
            if (!res.ok) throw new Error(res.data && res.data.error ? res.data.error : "Upload failed.");
            state.photos[slot.key] = res.data.url;
            buildPhotos();
            var fresh = $("photos").querySelectorAll(".photo-status")[
              PHOTO_SLOTS.indexOf(slot)
            ];
            if (fresh) {
              fresh.className = "photo-status ok";
              fresh.textContent = "Done — it's on the website now.";
            }
          })
          .catch(function (err) {
            status.className = "photo-status bad";
            status.textContent = err.message || "Upload failed.";
            input.value = "";
          });
      });

      host.appendChild(row);
    });
  }

  // ── editors ──
  function buildPeople() {
    var host = $("people");
    host.innerHTML = "";
    if (!state.admins.length) {
      var p = document.createElement("p");
      p.className = "empty";
      p.textContent = "No extra editors yet.";
      host.appendChild(p);
    }
    state.admins.forEach(function (email, i) {
      var row = document.createElement("div");
      row.className = "row";
      var head = document.createElement("div");
      head.className = "row-head";
      var t = document.createElement("span");
      t.className = "row-title";
      t.textContent = "Editor " + (i + 1);
      var del = document.createElement("button");
      del.type = "button";
      del.className = "btn-del";
      del.textContent = "Remove";
      del.addEventListener("click", function () {
        if (!confirm("Remove " + (email || "this person") + "?")) return;
        state.admins.splice(i, 1);
        buildPeople();
        markDirty();
      });
      head.appendChild(t);
      head.appendChild(del);
      row.appendChild(head);

      var inp = document.createElement("input");
      inp.type = "email";
      inp.value = email;
      inp.placeholder = "name@example.com";
      inp.addEventListener("input", function () { state.admins[i] = inp.value; markDirty(); });
      row.appendChild(inp);
      host.appendChild(row);
    });
  }

  // ── save ──
  function collectText() {
    var out = {};
    document.querySelectorAll("#text-groups [data-key]").forEach(function (el) {
      var key = el.dataset.key;
      var val = el.dataset.kind === "rich" ? clean(el.innerHTML) : el.value.trim();
      var field = state.fields.filter(function (f) { return f.key === key; })[0];
      var def = field ? field.def : "";
      var stored = state.defaults[key];
      // Only store what actually differs from the page's built-in copy,
      // so untouched wording keeps rendering straight from the HTML.
      if (val === def && stored == null) return;
      out[key] = val;
    });
    return out;
  }

  function save() {
    var btn = $("save");
    btn.disabled = true;
    setMsg("Saving…", "busy");

    var body = { text: collectText(), appearances: state.appearances };
    if (state.role === "superadmin") {
      body.admins = state.admins.filter(function (e) { return e && e.trim(); });
    }

    fetch("/api/content", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: "Bearer " + state.token
      },
      body: JSON.stringify(body)
    })
      .then(function (r) {
        return r.json().then(function (d) { return { ok: r.ok, data: d }; });
      })
      .then(function (res) {
        if (!res.ok) throw new Error(res.data && res.data.error ? res.data.error : "Save failed.");
        state.dirty = false;
        state.defaults = body.text;
        setMsg("Saved. The website is updated.", "ok");
      })
      .catch(function (err) {
        btn.disabled = false;
        setMsg(err.message || "Save failed.", "bad");
      });
  }

  // ── sign in ──
  function showGateMessage(text) {
    $("gate-msg").textContent = text;
  }

  function afterSignIn(credential) {
    state.token = credential;
    Promise.all([
      fetch("/api/content", { headers: { authorization: "Bearer " + credential } })
        .then(function (r) { return r.json(); }),
      fetch("/index.html", { cache: "no-store" }).then(function (r) { return r.text(); })
    ])
      .then(function (both) {
        var data = both[0];
        if (!data || !data.role) {
          showGateMessage("That account is not on the approved list for this site.");
          return;
        }
        state.role = data.role;
        state.email = data.email;
        state.defaults = data.text || {};
        state.appearances = Array.isArray(data.appearances) ? data.appearances.slice() : [];
        state.admins = Array.isArray(data.admins) ? data.admins.slice() : [];
        state.photos = data.photos && typeof data.photos === "object" ? data.photos : {};
        state.fields = readFields(both[1]);

        $("who").textContent = data.email + (data.role === "superadmin" ? " · superadmin" : "");
        if (data.role === "superadmin") {
          $("tab-people").hidden = false;
          buildPeople();
        }
        buildAppearances();
        buildText();
        buildPhotos();

        $("gate").hidden = true;
        $("app").hidden = false;
        $("save").disabled = true;

        if (data.storageReady === false) {
          setMsg("Storage is not connected yet — saving will fail until it is.", "bad");
        }
      })
      .catch(function () {
        showGateMessage("Could not load the site content. Try again in a moment.");
      });
  }

  function initGoogle(clientId) {
    if (!clientId) {
      showGateMessage("Sign-in is not configured yet (GOOGLE_CLIENT_ID is missing on the server).");
      return;
    }
    var tries = 0;
    (function waitForGoogle() {
      if (window.google && window.google.accounts && window.google.accounts.id) {
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: function (resp) { afterSignIn(resp.credential); }
        });
        window.google.accounts.id.renderButton($("gsi-button"), {
          theme: "outline", size: "large", text: "signin_with", shape: "pill", width: 260
        });
        return;
      }
      if (++tries > 60) {
        showGateMessage("Google sign-in did not load. Check your connection and refresh.");
        return;
      }
      setTimeout(waitForGoogle, 100);
    })();
  }

  // ── wiring ──
  document.querySelectorAll(".tab").forEach(function (tab) {
    tab.addEventListener("click", function () {
      document.querySelectorAll(".tab").forEach(function (t) { t.classList.remove("is-on"); });
      document.querySelectorAll(".panel").forEach(function (p) { p.classList.remove("is-on"); });
      tab.classList.add("is-on");
      document.querySelector('.panel[data-panel="' + tab.dataset.tab + '"]').classList.add("is-on");
    });
  });

  $("add-appearance").addEventListener("click", function () {
    state.appearances.push({ date: "", time: "", event: "", location: "", note: "" });
    buildAppearances();
    markDirty();
    var rows = $("appearances").querySelectorAll(".row");
    if (rows.length) rows[rows.length - 1].scrollIntoView({ behavior: "smooth", block: "center" });
  });

  $("add-person").addEventListener("click", function () {
    state.admins.push("");
    buildPeople();
    markDirty();
  });

  $("save").addEventListener("click", save);

  $("signout").addEventListener("click", function () {
    if (state.dirty && !confirm("You have unsaved changes. Sign out anyway?")) return;
    if (window.google && window.google.accounts) window.google.accounts.id.disableAutoSelect();
    location.reload();
  });

  window.addEventListener("beforeunload", function (e) {
    if (!state.dirty) return;
    e.preventDefault();
    e.returnValue = "";
  });

  fetch("/api/content")
    .then(function (r) { return r.json(); })
    .then(function (d) { initGoogle(d && d.googleClientId); })
    .catch(function () {
      showGateMessage("Could not reach the server. Refresh to try again.");
    });
})();
