(function (global) {
    "use strict";

    function esc(s) {
        return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
            return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
        });
    }

    function initials(name) {
        return String(name || "?")
            .replace(/^Dr\.?\s*/i, "")
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map(function (w) { return w[0] ? w[0].toUpperCase() : ""; })
            .join("") || "?";
    }

    function waitMinutes(createdAt, now) {
        var ref = now || Date.now();
        return Math.max(0, Math.round((ref - createdAt) / 60000));
    }

    function getToken() {
        try { return localStorage.getItem("attendo_token"); } catch (e) { return null; }
    }

    function setToken(token) {
        try {
            if (token) localStorage.setItem("attendo_token", token);
            else localStorage.removeItem("attendo_token");
        } catch (e) {}
    }

    function getStoredUser() {
        try {
            var raw = localStorage.getItem("attendo_user");
            return raw ? JSON.parse(raw) : null;
        } catch (e) { return null; }
    }

    function setStoredUser(user) {
        try {
            if (user) localStorage.setItem("attendo_user", JSON.stringify(user));
            else localStorage.removeItem("attendo_user");
        } catch (e) {}
    }

    async function api(url, options) {
        var opts = options || {};
        var headers = Object.assign({ "Content-Type": "application/json" }, opts.headers || {});
        var token = getToken();
        if (token) headers["Authorization"] = "Bearer " + token;

        var fetchOpts = {
            method: opts.method || "GET",
            headers: headers
        };
        if (opts.body !== undefined) {
            fetchOpts.body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body);
        }

        var res = await fetch(url, fetchOpts);
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
            var err = new Error(data.error || data.message || ("Erreur HTTP " + res.status));
            err.status = res.status;
            err.data = data;
            throw err;
        }
        return data;
    }

    function initTheme(buttonId) {
        var root = document.documentElement;
        var btn = buttonId ? document.getElementById(buttonId) : null;

        function apply(t) {
            root.setAttribute("data-theme", t);
            if (btn) btn.textContent = t === "dark" ? "Mode clair" : "Mode sombre";
            try { localStorage.setItem("attendo-theme", t); } catch (e) {}
        }

        var saved = null;
        try { saved = localStorage.getItem("attendo-theme"); } catch (e) {}
        apply(saved || (window.matchMedia && window.matchMedia("(prefers-color-scheme:dark)").matches ? "dark" : "light"));

        if (btn) {
            btn.addEventListener("click", function () {
                apply(root.getAttribute("data-theme") === "dark" ? "light" : "dark");
            });
        }
    }

    function toast(message, type) {
        var host = document.getElementById("attendo-toast-host");
        if (!host) {
            host = document.createElement("div");
            host.id = "attendo-toast-host";
            host.className = "toast-host";
            document.body.appendChild(host);
        }
        var el = document.createElement("div");
        el.className = "toast-item " + (type || "info");
        el.textContent = message;
        host.appendChild(el);
        setTimeout(function () {
            el.classList.add("hide");
            setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 250);
        }, 3200);
    }

    function formatClock(el) {
        if (!el) return;
        function update() {
            var d = new Date();
            var s = d.toLocaleDateString("fr-FR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric"
            }) + " · " + d.toLocaleTimeString("fr-FR", {
                hour: "2-digit",
                minute: "2-digit"
            });
            el.textContent = s.charAt(0).toUpperCase() + s.slice(1);
        }
        update();
        return setInterval(update, 15000);
    }

    function priorityLabel(p) {
        if (p === "urgent") return "Urgent";
        if (p === "prioritaire") return "Prioritaire";
        return "Normal";
    }

    function priorityClass(p, waitMin) {
        if (p === "urgent") return "late";
        if (p === "prioritaire") return "warn";
        if (waitMin >= 15) return "late";
        if (waitMin <= 5) return "ok";
        return "";
    }

    function playChime() {
        try {
            var AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) return;
            var ctx = new AudioCtx();
            var notes = [523.25, 659.25, 783.99];
            notes.forEach(function (freq, idx) {
                var osc = ctx.createOscillator();
                var gain = ctx.createGain();
                osc.type = "sine";
                osc.frequency.value = freq;
                var start = ctx.currentTime + idx * 0.14;
                gain.gain.setValueAtTime(0.001, start);
                gain.gain.exponentialRampToValueAtTime(0.14, start + 0.03);
                gain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + 0.36);
            });
        } catch (e) {}
    }

    global.Attendo = {
        esc: esc,
        initials: initials,
        waitMinutes: waitMinutes,
        getToken: getToken,
        setToken: setToken,
        getStoredUser: getStoredUser,
        setStoredUser: setStoredUser,
        api: api,
        initTheme: initTheme,
        toast: toast,
        formatClock: formatClock,
        priorityLabel: priorityLabel,
        priorityClass: priorityClass,
        playChime: playChime
    };
})(window);
