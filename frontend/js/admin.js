(function () {

    var $ = function (id) {
        return document.getElementById(id);
    };

    // Services
    var SERVICES = [
        { id: "A", name: "Opérations courantes", c: "#5B47F5" },
        { id: "B", name: "Conseil clientèle", c: "#1F9D6B" },
        { id: "C", name: "Espace entreprises", c: "#E09A2B" },
        { id: "D", name: "Réclamations", c: "#E5484D" }
    ];

    // Guichets
    var DESKS = [
        { n: 1, agent: "Salma B.", state: "on", ticket: "A042" },
        { n: 2, agent: "Youssef E.", state: "on", ticket: "B017" },
        { n: 3, agent: "Hind M.", state: "pause", ticket: null },
        { n: 4, agent: "Karim A.", state: "on", ticket: "C008" },
        { n: 5, agent: "—", state: "off", ticket: null }
    ];

    // Tickets servis par heure
    var HOURLY = [
        ["8h", 12],
        ["9h", 27],
        ["10h", 38],
        ["11h", 34],
        ["12h", 21],
        ["13h", 14],
        ["14h", 29],
        ["15h", 33],
        ["16h", 18]
    ];

    var TREND = [9, 11, 10, 13, 12, 14];

    var NAMES = [
        "Amine R.", "Nadia K.", "Omar T.", "Zineb L.",
        "Reda M.", "Imane S.", "Hamza B.", "Salwa D.",
        "Yassine F.", "Leila H."
    ];

    var seq = { A: 46, B: 20, C: 10, D: 4 };
    var tickets = [];
    var served = 211;
    var avgService = 6;
    var filter = "all";
    var selId = null;

    // Fonctions générales

    function pad(n) {
        return String(n).padStart(3, "0");
    }

    function esc(s) {
        return String(s).replace(/[&<>"]/g, function (c) {
            return {
                "&": "&amp;",
                "<": "&lt;",
                ">": "&gt;",
                '"': "&quot;"
            }[c];
        });
    }

    function svc(id) {
        return SERVICES.filter(function (s) {
            return s.id === id;
        })[0];
    }

    function init(n) {
        return n.split(" ").map(function (w) {
            return w[0];
        }).join("");
    }

    function wait(t) {
        return Math.max(
            0,
            Math.round((Date.now() - t.at) / 60000)
        );
    }

    function mk(s, min) {
        seq[s]++;

        return {
            id: s + pad(seq[s]),
            svc: s,
            at: Date.now() - min * 60000,
            name: NAMES[Math.floor(Math.random() * NAMES.length)]
        };
    }

    // Initialisation des tickets

    [
        ["A", 18],
        ["B", 14],
        ["A", 11],
        ["C", 9],
        ["D", 7],
        ["A", 5],
        ["B", 3],
        ["A", 1]
    ].forEach(function (t) {
        tickets.push(mk(t[0], t[1]));
    });


    // Horloge

    function tick() {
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

        $("clock").textContent =
            s.charAt(0).toUpperCase() + s.slice(1);
    }

    tick();

    setInterval(tick, 30000);


    // Liste des services dans le filtre

    var sel = $("svcSel");

    sel.innerHTML =
        '<option value="">Tous les services</option>' +
        SERVICES.map(function (s) {
            return '<option value="' + s.id + '">' +
                esc(s.name) +
                '</option>';
        }).join("");


    // Filtrage des tickets

    function visible() {
        return tickets.filter(function (t) {

            var w = wait(t);

            return (
                (!sel.value || t.svc === sel.value) &&
                (
                    filter === "all" ||
                    (filter === "late" && w >= 15) ||
                    (filter === "new" && w <= 5)
                )
            );

        });
    }

    function selected() {
        return tickets.filter(function (t) {
            return t.id === selId;
        })[0];
    }


    // Cartes statistiques

    function renderKpis() {

        var avg = tickets.length
            ? Math.round(
                tickets.reduce(function (a, t) {
                    return a + wait(t);
                }, 0) / tickets.length
            )
            : 0;

        var pts = TREND.concat([avg]);

        var W = 240;
        var H = 64;

        var max = Math.max.apply(null, pts) + 2;
        var min = Math.min.apply(null, pts) - 2;

        var xy = pts.map(function (v, i) {
            return [
                i * W / (pts.length - 1),
                H - (v - min) / (max - min) * H
            ];
        });

        var line = xy.map(function (p) {
            return p[0].toFixed(1) + "," + p[1].toFixed(1);
        }).join(" ");

        var dots = xy.map(function (p) {
            return '<circle cx="' + p[0] +
                '" cy="' + p[1] +
                '" r="3" fill="#fff" stroke="var(--violet)" stroke-width="2"/>';
        }).join("");

        var colors = [
            "#5B47F5",
            "#1F9D6B",
            "#E09A2B",
            "#E5484D"
        ];

        var ppl = tickets.slice(0, 5).map(function (t, i) {
            return '<i style="background:' +
                colors[i % 4] + '">' +
                init(t.name) +
                '</i>';
        }).join("");

        $("kpis").innerHTML =

            '<article class="card k1">' +
                '<div class="ch">' +
                    '<span>Clients en attente</span>' +
                    '<span class="ico">' +
                        '<svg width="13" height="13" viewBox="0 0 14 14" fill="none">' +
                            '<circle cx="7" cy="7" r="5.5" stroke="currentColor" stroke-width="1.5"/>' +
                            '<path d="M7 4v3.2l2 1.2" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
                        '</svg>' +
                    '</span>' +
                '</div>' +

                '<div class="big">' +
                    tickets.length +
                    '<small>clients</small>' +
                '</div>' +

                '<div class="foot up">▲ 8,2 % par rapport à hier</div>' +

                '<div class="people">' + ppl + '</div>' +
            '</article>' +

            '<article class="card k2">' +
                '<div class="ch"><span>Attente moyenne</span></div>' +

                '<div class="big">' +
                    avg +
                    '<small>min</small>' +
                '</div>' +

                '<div class="foot down">▼ 2 min par rapport à hier</div>' +

                '<div class="spark">' +
                    '<svg viewBox="-6 -6 252 76" role="img" aria-label="Évolution de l’attente moyenne">' +
                        '<defs>' +
                            '<linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">' +
                                '<stop offset="0" style="stop-color:var(--violet);stop-opacity:.25"/>' +
                                '<stop offset="1" style="stop-color:var(--violet);stop-opacity:0"/>' +
                            '</linearGradient>' +
                        '</defs>' +

                        '<polygon points="0,' + H + ' ' + line + ' ' + W + ',' + H + '" fill="url(#sg)"/>' +

                        '<polyline points="' + line + '" fill="none" stroke="var(--violet)" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>' +

                        dots +
                    '</svg>' +
                '</div>' +
            '</article>';
    }


    // Graphique des tickets

    function renderChart() {

        var W = 300;
        var H = 150;
        var pb = 20;
        var bw = 22;

        var gap = (W - bw * HOURLY.length) /
            (HOURLY.length - 1);

        var max = Math.max.apply(
            null,
            HOURLY.map(function (h) {
                return h[1];
            })
        );

        var o =
            '<defs>' +
                '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">' +
                    '<stop offset="0" style="stop-color:var(--violet)"/>' +
                    '<stop offset="1" style="stop-color:var(--violet2)"/>' +
                '</linearGradient>' +
            '</defs>';

        HOURLY.forEach(function (h, i) {

            var bh = (H - pb) * h[1] / max;
            var x = i * (bw + gap);

            o +=
                '<rect class="bar" x="' + x +
                '" y="' + (H - pb - bh) +
                '" width="' + bw +
                '" height="' + bh +
                '" rx="6" fill="url(#bg)">' +

                    '<title>' + h[0] +
                    ' : ' + h[1] + ' tickets</title>' +

                '</rect>' +

                '<text x="' + (x + bw / 2) +
                '" y="' + (H - 5) +
                '" text-anchor="middle">' +
                h[0] +
                '</text>';

        });

        $("chart").innerHTML =
            '<svg viewBox="0 0 ' + W + ' ' + H +
            '" role="img" aria-label="Tickets servis par heure">' +
            o +
            '</svg>';
    }


    // Services en attente

    function renderSvc() {

        $("svc").innerHTML = SERVICES.map(function (s) {

            var c = tickets.filter(function (t) {
                return t.svc === s.id;
            }).length;

            var p = tickets.length
                ? Math.round(c / tickets.length * 100)
                : 0;

            return '<div>' +

                '<div class="top2">' +
                    '<span>' + esc(s.name) + '</span>' +
                    '<span>' + c + '</span>' +
                '</div>' +

                '<div class="track">' +
                    '<i style="width:' + p + '%"></i>' +
                '</div>' +

            '</div>';

        }).join("");
    }


    // Tableau des tickets

    function renderRows() {

        var list = visible();

        $("rows").innerHTML = list.length

            ? list.map(function (t) {

                var w = wait(t);

                var cls = w >= 15
                    ? "late"
                    : w <= 5
                        ? "ok"
                        : "";

                var st = w >= 15
                    ? "Priorité"
                    : w <= 5
                        ? "Récent"
                        : "En attente";

                return '<tr data-id="' + t.id +
                    '" class="' + (t.id === selId ? "sel" : "") +
                    '" tabindex="0">' +

                    '<td>' +
                        '<div class="who">' +

                            '<i style="background:' + svc(t.svc).c + '">' +
                                t.svc +
                            '</i>' +

                            '<div># ' + t.id +
                                '<small>' + esc(t.name) + '</small>' +
                            '</div>' +

                        '</div>' +
                    '</td>' +

                    '<td>' + esc(svc(t.svc).name) + '</td>' +

                    '<td>' + w + ' min</td>' +

                    '<td><span class="pill ' + cls + '">' +
                        st +
                    '</span></td>' +

                '</tr>';

            }).join("")

            : '<tr><td class="empty">Aucun client en attente pour ce filtre.</td></tr>';

        var n = (sel.value ? 1 : 0) +
            (filter !== "all" ? 1 : 0);

        $("fcount").textContent = n;
    }


    // Détails du ticket sélectionné

    function renderDetail() {

        var t = selected();

        $("dHead").innerHTML = t

            ? '<div>' +
                '<small>Détails du ticket</small>' +
                '<h3># ' + t.id + '</h3>' +
                '<span class="pill">' + wait(t) + ' min</span>' +
              '</div>' +

              '<div>' +
                '<small>Service</small>' +
                '<b>' + esc(svc(t.svc).name) + '</b>' +
              '</div>' +

              '<div>' +
                '<small>Client</small>' +
                '<div class="cl">' +
                    '<span class="av">' + init(t.name) + '</span>' +
                    esc(t.name) +
                '</div>' +
              '</div>'

            : '<div>' +
                '<small>Détails du ticket</small>' +
                '<h3>Aucun ticket</h3>' +
              '</div>' +

              '<div><small>La file est vide.</small></div>';

        $("call").disabled = !t;
    }


    // Tableau des guichets

    function renderBoard() {

        $("board").innerHTML = DESKS.map(function (d) {

            var l = d.state === "on"
                ? "En service"
                : d.state === "pause"
                    ? "En pause"
                    : "Fermé";

            return '<div class="desk' +
                (d.ticket ? "" : " free") + '">' +

                '<div class="t">' +
                    (d.ticket || "—") +
                '</div>' +

                '<div class="n">Guichet ' +
                    d.n + ' · ' + esc(d.agent) +
                '</div>' +

                '<div class="n">' +
                    '<i class="dot ' +
                    (d.state === "on" ? "" : d.state) +
                    '"></i>' +
                    l +
                '</div>' +

            '</div>';

        }).join("");

        $("stats").innerHTML =

            '<div>' +
                '<small>Servis aujourd’hui</small>' +
                '<b>' + served + '</b>' +
            '</div>' +

            '<div>' +
                '<small>Durée moyenne</small>' +
                '<b>' + avgService + ' min</b>' +
            '</div>' +

            '<div>' +
                '<small>Guichets ouverts</small>' +
                '<b>' +
                    DESKS.filter(function (d) {
                        return d.state === "on";
                    }).length +
                    ' / ' + DESKS.length +
                '</b>' +
            '</div>';
    }


    // Actualisation générale

    function renderAll() {

        if (!selected()) {
            var v = visible();
            selId = v.length ? v[0].id : null;
        }

        renderKpis();
        renderChart();
        renderSvc();
        renderRows();
        renderDetail();
        renderBoard();
    }


    // Sélection d'un ticket

    function pick(tr) {

        if (tr && tr.dataset.id) {
            selId = tr.dataset.id;

            renderRows();
            renderDetail();
        }
    }

    $("rows").addEventListener("click", function (e) {
        pick(e.target.closest("tr"));
    });

    $("rows").addEventListener("keydown", function (e) {

        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            pick(e.target.closest("tr"));
        }

    });


    // Filtre par service

    sel.addEventListener("change", function () {
        selId = null;
        renderAll();
    });


    // Filtres par catégorie

    $("tabs").addEventListener("click", function (e) {

        var b = e.target.closest("button");

        if (!b) return;

        filter = b.dataset.f;

        [].forEach.call($("tabs").children, function (x) {
            x.classList.toggle("on", x === b);
        });

        selId = null;
        renderAll();
    });


    // Ajouter un nouveau ticket

    $("add").addEventListener("click", function () {

        var id = sel.value ||
            SERVICES[Math.floor(Math.random() * SERVICES.length)].id;

        var t = mk(id, 0);

        tickets.push(t);
        selId = t.id;

        renderAll();
    });


    // Appeler un ticket

    $("call").addEventListener("click", function () {

        var t = selected();

        var open = DESKS.filter(function (d) {
            return d.state === "on";
        });

        if (!t || !open.length) return;

        (open.filter(function (d) {
            return !d.ticket;
        })[0] || open[0]).ticket = t.id;

        tickets = tickets.filter(function (x) {
            return x !== t;
        });

        served++;
        selId = null;

        renderAll();
    });


    // Mode sombre et mode clair

    var root = document.documentElement;
    var btn = $("theme");

    function setTheme(t) {

        root.setAttribute("data-theme", t);

        btn.textContent = t === "dark"
            ? "Mode clair"
            : "Mode sombre";

        try {
            localStorage.setItem("attendo-theme", t);
        } catch (e) {}
    }

    var saved = null;

    try {
        saved = localStorage.getItem("attendo-theme");
    } catch (e) {}

    setTheme(
        saved ||
        (matchMedia("(prefers-color-scheme:dark)").matches
            ? "dark"
            : "light")
    );

    btn.addEventListener("click", function () {

        setTheme(
            root.getAttribute("data-theme") === "dark"
                ? "light"
                : "dark"
        );

    });


    // Lancement du tableau de bord

    renderAll();

    setInterval(function () {
        renderKpis();
        renderRows();
    }, 60000);

})();