(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var A = window.Attendo;

    var state = null;
    var trackedCode = "";
    var lastAlertStatus = null;
    var servicesReady = false;

    try { trackedCode = localStorage.getItem("attendo_tracked_ticket") || ""; } catch (e) {}

    A.initTheme("themeBtn");
    A.formatClock($("clock"));

    var user = A.getStoredUser();
    if (user) {
        $("visUserName").textContent = user.name;
        $("visUserAv").textContent = user.initials || A.initials(user.name);
        $("authLink").textContent = "Déconnexion (" + user.username + ")";
        $("authLink").addEventListener("click", async function (e) {
            e.preventDefault();
            try { await A.api("/api/logout", { method: "POST" }); } catch (err) {}
            A.setToken(null);
            A.setStoredUser(null);
            window.location.href = "/views/login.html";
        });
    }

    if (trackedCode) {
        $("trackInput").value = trackedCode;
    }

    // Navigation entre les 3 onglets visiteur
    $("visTabs").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        var tab = btn.dataset.tab;
        [].forEach.call($("visTabs").children, function (b) {
            b.classList.toggle("on", b === btn);
        });
        ["track", "queue", "info"].forEach(function (t) {
            $("tab-" + t).style.display = t === tab ? "block" : "none";
        });
        $("visMiniQueueCard").style.display = tab === "track" ? "block" : "none";
    });

    function openTicketModal() {
        $("visTicketModal").classList.add("open");
    }
    function closeTicketModal() {
        $("visTicketModal").classList.remove("open");
    }
    $("visQuickTicketBtn").addEventListener("click", openTicketModal);
    $("closeVisModal").addEventListener("click", closeTicketModal);
    $("cancelVisModal").addEventListener("click", closeTicketModal);

    function setTracked(code) {
        trackedCode = String(code || "").trim().toUpperCase();
        $("trackInput").value = trackedCode;
        lastAlertStatus = null;
        try {
            if (trackedCode) localStorage.setItem("attendo_tracked_ticket", trackedCode);
            else localStorage.removeItem("attendo_tracked_ticket");
        } catch (e) {}
        renderTracked();
    }

    $("trackForm").addEventListener("submit", function (e) {
        e.preventDefault();
        setTracked($("trackInput").value);
    });

    $("clearTrackBtn").addEventListener("click", function () {
        setTracked("");
    });

    function renderTracked() {
        var box = $("trackResultBox");
        $("clearTrackBtn").style.display = trackedCode ? "inline-block" : "none";

        if (!state || !trackedCode) {
            box.innerHTML =
                '<div style="padding:18px; border-radius:16px; background:var(--chip); text-align:center; color:var(--muted);">' +
                    'Saisissez votre numéro de ticket (ex : <b>B019</b>, <b>A044</b>, <b>G001</b>) ou cliquez sur un ticket ci-dessous pour le suivre en direct.' +
                '</div>';
            return;
        }

        var waiting = state.tickets.filter(function (t) { return t.status === "waiting"; });
        var ticket = state.tickets.find(function (t) { return t.id.toUpperCase() === trackedCode; });
        var rdv = state.reservations.find(function (r) { return r.code.toUpperCase() === trackedCode; });

        if (!ticket && rdv) {
            if (rdv.ticketId) {
                ticket = state.tickets.find(function (t) { return t.id === rdv.ticketId; });
            } else {
                var rDoc = state.doctors.find(function (d) { return d.id === rdv.doctorId; });
                box.innerHTML =
                    '<div style="padding:18px; border-radius:16px; background:var(--chip); border:1px solid var(--line);">' +
                        '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">' +
                            '<div><span class="tag pause">RDV ' + A.esc(rdv.status === "confirmed" ? "Confirmé" : rdv.status) + '</span>' +
                            '<h2 style="margin:8px 0 4px;">' + A.esc(rdv.code) + ' · ' + A.esc(rdv.patientName) + '</h2>' +
                            '<div style="font-size:13px; color:var(--muted);">' + A.esc(rdv.date) + ' à ' + A.esc(rdv.timeSlot) + ' · ' + A.esc(rDoc ? rDoc.name : "Premier médecin disponible") + '</div></div>' +
                            (rdv.status === "confirmed" ? '<button type="button" class="btn" id="visCheckinBtn" data-code="' + A.esc(rdv.code) + '">Signaler mon arrivée</button>' : '') +
                        '</div>' +
                    '</div>';
                return;
            }
        }

        if (!ticket) {
            box.innerHTML =
                '<div style="padding:16px; border-radius:14px; background:rgba(229,72,77,.12); color:var(--bad); font-weight:600;">' +
                    'Aucun ticket ou rendez-vous trouvé pour « ' + A.esc(trackedCode) + ' ».' +
                '</div>';
            return;
        }

        var svc = state.services.find(function (s) { return s.id === ticket.svc; });
        var svcName = svc ? svc.name : "File Générale";

        if (ticket.status === "called") {
            if (lastAlertStatus !== "called") {
                A.playChime();
                lastAlertStatus = "called";
            }
            var desk = state.desks.find(function (d) { return d.ticket === ticket.id || d.n === ticket.deskNumber; });
            box.innerHTML =
                '<div style="padding:22px; border-radius:18px; background:linear-gradient(145deg, #1F9D6B, #167A52); color:#fff;">' +
                    '<span class="tag" style="background:rgba(255,255,255,.22); color:#fff;">C\'EST VOTRE TOUR !</span>' +
                    '<div style="font-size:44px; font-weight:800; line-height:1.1; margin:10px 0;"># ' + A.esc(ticket.id) + '</div>' +
                    '<div style="font-size:17px; font-weight:700;">' + A.esc(ticket.patientName) + '</div>' +
                    '<div style="margin-top:10px; font-size:15px;">Veuillez vous présenter à la <b>' + A.esc(desk ? (desk.label || ("Salle " + desk.n)) : ("Salle " + ticket.deskNumber)) + '</b> (' + A.esc(desk ? desk.agent : "Médecin") + ')</div>' +
                '</div>';
            return;
        }

        if (ticket.status === "waiting") {
            lastAlertStatus = "waiting";
            var pos = waiting.findIndex(function (t) { return t.id === ticket.id; }) + 1;
            var openDesks = Math.max(1, state.desks.filter(function (d) { return d.state === "on"; }).length);
            var estWait = Math.max(1, Math.round((pos * state.settings.avgServiceMinutes) / openDesks));
            var pct = waiting.length > 1 ? Math.max(12, Math.round(((waiting.length - pos + 1) / waiting.length) * 100)) : 95;

            box.innerHTML =
                '<div style="padding:20px; border-radius:18px; background:var(--chip); border:1px solid var(--line);">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">' +
                        '<div>' +
                            '<span class="tag violet">En attente · ' + A.esc(A.priorityLabel(ticket.priority)) + '</span>' +
                            '<h2 style="margin:8px 0 2px; font-size:26px; font-weight:800;"># ' + A.esc(ticket.id) + ' · ' + A.esc(ticket.patientName) + '</h2>' +
                            '<div style="font-size:13px; color:var(--muted);">' + A.esc(svcName) + ' · ' + A.esc(ticket.motif || "Consultation") + '</div>' +
                        '</div>' +
                        '<div style="text-align:right;">' +
                            '<div style="font-size:12px; color:var(--muted);">Position file générale</div>' +
                            '<div style="font-size:34px; font-weight:800; color:var(--violet);">#' + pos + ' <small style="font-size:14px; color:var(--muted);">/ ' + waiting.length + '</small></div>' +
                        '</div>' +
                    '</div>' +
                    '<div class="track" style="height:10px; margin-bottom:10px;"><i style="width:' + pct + '%"></i></div>' +
                    '<div style="display:flex; justify-content:space-between; font-size:12.5px; color:var(--muted);">' +
                        '<span>Patients devant vous : <b>' + Math.max(0, pos - 1) + '</b></span>' +
                        '<span>Attente estimée : <b>~' + estWait + ' min</b></span>' +
                    '</div>' +
                '</div>';
            return;
        }

        box.innerHTML =
            '<div style="padding:18px; border-radius:16px; background:var(--chip); border:1px solid var(--line);">' +
                '<span class="tag ' + (ticket.status === "served" ? "on" : "off") + '">' + (ticket.status === "served" ? "Consultation terminée" : "Absent") + '</span>' +
                '<h3 style="margin:8px 0 4px;"># ' + A.esc(ticket.id) + ' · ' + A.esc(ticket.patientName) + '</h3>' +
                '<div style="font-size:13px; color:var(--muted);">Ce ticket a déjà été traité.</div>' +
            '</div>';
    }

    $("trackResultBox").addEventListener("click", async function (e) {
        var btn = e.target.closest("#visCheckinBtn");
        if (!btn) return;
        try {
            var res = await A.api("/api/reservations/" + encodeURIComponent(btn.dataset.code) + "/checkin", { method: "POST" });
            A.toast("Arrivée enregistrée : ticket " + res.ticket.id, "success");
            setTracked(res.ticket.id);
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("visTicketForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
            var res = await A.api("/api/tickets", {
                method: "POST",
                body: {
                    patientName: $("vtName").value.trim(),
                    svc: $("vtService").value || "G",
                    priority: $("vtPriority").value,
                    motif: $("vtMotif").value.trim() || "Accueil / Consultation générale"
                }
            });
            $("visTicketForm").reset();
            closeTicketModal();
            A.toast("Ticket " + res.ticket.id + " créé (position #" + res.position + ")", "success");
            setTracked(res.ticket.id);
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    function renderAll() {
        if (!state) return;

        if (!servicesReady) {
            servicesReady = true;
            $("vtService").innerHTML = state.services.map(function (s) {
                return '<option value="' + A.esc(s.id) + '">' + A.esc(s.name) + '</option>';
            }).join("");
        }

        $("visClinicName").textContent = state.settings.clinicName;
        $("visClinicSub").textContent = state.settings.location + " · Portail Visiteur";
        $("visHours").textContent = state.settings.openingHours || "08:00 - 18:00";

        var ann = state.lastAnnouncement;
        $("visHeroTicket").textContent = ann && ann.ticket ? ann.ticket : "—";
        $("visHeroDesk").textContent = ann && ann.deskLabel ? ann.deskLabel : "Salle —";
        $("visHeroDoctor").textContent = ann && ann.doctorName ? ann.doctorName : "—";

        var waiting = state.tickets.filter(function (t) { return t.status === "waiting"; });
        $("visWaiting").textContent = waiting.length;
        $("visWaitAvg").textContent = state.stats.avgWaitMinutes + " min";
        var openCount = state.desks.filter(function (d) { return d.state === "on"; }).length;
        $("visOpenDesks").textContent = openCount + " / " + state.desks.length;

        $("visDesksBoard").innerHTML = state.desks.map(function (d) {
            var label = d.state === "on" ? "En consultation" : d.state === "pause" ? "En pause" : "Fermée";
            return '<div class="desk' + (d.ticket ? "" : " free") + '">' +
                '<div class="t">' + A.esc(d.ticket || "—") + '</div>' +
                '<div class="n">' + A.esc(d.label || ("Salle " + d.n)) + ' · ' + A.esc(d.agent) + '</div>' +
                '<div class="n"><i class="dot ' + (d.state === "on" ? "" : d.state) + '"></i>' + label + '</div>' +
            '</div>';
        }).join("");

        renderTracked();

        $("visMiniBadge").textContent = waiting.length + " en attente";
        $("visMiniList").innerHTML = waiting.length
            ? waiting.slice(0, 5).map(function (t, idx) {
                var svc = state.services.find(function (s) { return s.id === t.svc; });
                return '<div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; background:var(--bg); border-radius:12px; border:1px solid var(--line);">' +
                    '<div><strong>#' + (idx + 1) + ' · ' + A.esc(t.id) + '</strong> — ' + A.esc(t.patientName) +
                    '<div style="font-size:12px; color:var(--muted);">' + A.esc(svc ? svc.name : "File Générale") + ' · ' + A.priorityLabel(t.priority) + '</div></div>' +
                    '<button type="button" class="btn ghost sm" data-track-pick="' + A.esc(t.id) + '">Suivre</button>' +
                '</div>';
            }).join("")
            : '<p style="color:var(--muted); font-size:13px;">Aucun patient en attente.</p>';

        $("visQueueBadge").textContent = waiting.length + " en attente";
        $("visQueueBody").innerHTML = waiting.length
            ? waiting.map(function (t, idx) {
                var svc = state.services.find(function (s) { return s.id === t.svc; });
                var w = A.waitMinutes(t.createdAt, state.now);
                var cls = t.priority === "urgent" ? "off" : t.priority === "prioritaire" ? "pause" : "violet";
                return '<tr>' +
                    '<td><b>#' + (idx + 1) + '</b></td>' +
                    '<td><strong># ' + A.esc(t.id) + '</strong><br><small style="color:var(--muted);">' + A.esc(t.patientName) + '</small></td>' +
                    '<td>' + A.esc(svc ? svc.name : "File Générale") + '</td>' +
                    '<td><span class="tag ' + cls + '">' + A.priorityLabel(t.priority) + '</span></td>' +
                    '<td>' + w + ' min</td>' +
                    '<td><button type="button" class="btn ghost sm" data-track-pick="' + A.esc(t.id) + '">Suivre</button></td>' +
                '</tr>';
            }).join("")
            : '<tr><td colspan="6" style="color:var(--muted);">La file d\'attente est vide.</td></tr>';

        $("visDoctorsList").innerHTML = state.doctors.map(function (doc) {
            var s = state.services.find(function (x) { return x.id === doc.serviceId; });
            return '<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 14px; background:var(--bg); border-radius:14px; border:1px solid var(--line);">' +
                '<div>' +
                    '<strong>' + A.esc(doc.name) + '</strong>' +
                    '<div style="font-size:12px; color:var(--muted);">' + A.esc(doc.speciality) + ' · ' + A.esc(s ? s.name : "Cabinet") + '</div>' +
                '</div>' +
                '<span class="tag ' + (doc.active ? "on" : "off") + '">' + (doc.active ? (doc.deskNumber ? "Salle " + doc.deskNumber : "Disponible") : "Indisponible") + '</span>' +
            '</div>';
        }).join("");
    }

    document.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-track-pick]");
        if (!btn) return;
        setTracked(btn.dataset.trackPick);
        var trackBtn = $("visTabs").querySelector('[data-tab="track"]');
        if (trackBtn) trackBtn.click();
    });

    async function refresh() {
        try {
            state = await A.api("/api/state");
            renderAll();
        } catch (err) {
            console.error(err);
        }
    }

    refresh();
    setInterval(refresh, 3000);
})();
