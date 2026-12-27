(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var A = window.Attendo;

    var state = null;
    var selectorsReady = false;

    A.initTheme("themeBtn");
    A.formatClock($("clock"));

    var user = A.getStoredUser();
    if (user) {
        $("accUserName").textContent = user.name;
        $("accUserAv").textContent = user.initials || A.initials(user.name);
        $("authLink").textContent = "Déconnexion (" + user.username + ")";
        $("authLink").addEventListener("click", async function (e) {
            e.preventDefault();
            try { await A.api("/api/logout", { method: "POST" }); } catch (err) {}
            A.setToken(null);
            A.setStoredUser(null);
            window.location.href = "/views/login.html";
        });
    }

    // Navigation entre onglets
    $("accTabs").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        var tab = btn.dataset.tab;
        [].forEach.call($("accTabs").children, function (b) {
            b.classList.toggle("on", b === btn);
        });
        $("tab-register").style.display = tab === "register" ? "flex" : "none";
        $("tab-rdv").style.display = tab === "rdv" ? "block" : "none";
        $("tab-rooms").style.display = tab === "rooms" ? "block" : "none";
    });

    function openRdvModal() { $("accRdvModal").classList.add("open"); }
    function closeRdvModal() { $("accRdvModal").classList.remove("open"); }
    $("accNewRdvBtn").addEventListener("click", openRdvModal);
    $("accNewRdvBtn2").addEventListener("click", openRdvModal);
    $("closeAccRdvModal").addEventListener("click", closeRdvModal);
    $("cancelAccRdvModal").addEventListener("click", closeRdvModal);

    function initSelectors() {
        if (!state || selectorsReady) return;
        selectorsReady = true;

        var svcOpts = state.services.map(function (s) {
            return '<option value="' + A.esc(s.id) + '">' + A.esc(s.name) + '</option>';
        }).join("");
        $("accService").innerHTML = svcOpts;
        $("arService").innerHTML = svcOpts;
        $("arDate").value = state.today;
        $("arDate").min = state.today;

        updateRdvDoctors();
    }

    function updateRdvDoctors() {
        if (!state) return;
        var sId = $("arService").value;
        var docs = state.doctors.filter(function (d) { return d.active && (!sId || sId === "G" || d.serviceId === sId); });
        if (!docs.length) docs = state.doctors.filter(function (d) { return d.active; });
        $("arDoctor").innerHTML =
            '<option value="any">Premier médecin disponible (File générale)</option>' +
            docs.map(function (d) {
                return '<option value="' + A.esc(d.id) + '">' + A.esc(d.name) + '</option>';
            }).join("");
    }
    $("arService").addEventListener("change", updateRdvDoctors);

    function svcName(id) {
        var s = state && state.services.find(function (x) { return x.id === id; });
        return s ? s.name : id;
    }

    function renderAll() {
        if (!state) return;
        initSelectors();

        $("accClinicName").textContent = state.settings.clinicName;
        $("accClinicSub").textContent = state.settings.location + " · Guichet d'Accueil";

        var ann = state.lastAnnouncement;
        $("accLiveTicket").textContent = ann && ann.ticket ? ann.ticket : "—";
        $("accLiveDesk").textContent = ann && ann.deskLabel ? ann.deskLabel : "Salle —";
        $("accLiveDoctor").textContent = ann && ann.doctorName ? ann.doctorName : "—";

        var waiting = state.tickets.filter(function (t) { return t.status === "waiting"; });
        $("accStatWaiting").textContent = waiting.length;
        $("accStatAvg").textContent = state.stats.avgWaitMinutes + " min";
        $("accStatServed").textContent = state.stats.servedToday;
        $("accCallNextBtn").disabled = waiting.length === 0;

        $("accDesksBoard").innerHTML = state.desks.map(function (d) {
            var label = d.state === "on" ? "En consultation" : d.state === "pause" ? "En pause" : "Fermée";
            return '<div class="desk' + (d.ticket ? "" : " free") + '">' +
                '<div class="t">' + A.esc(d.ticket || "—") + '</div>' +
                '<div class="n">' + A.esc(d.label || ("Salle " + d.n)) + ' · ' + A.esc(d.agent) + '</div>' +
                '<div class="n"><i class="dot ' + (d.state === "on" ? "" : d.state) + '"></i>' + label + '</div>' +
            '</div>';
        }).join("");

        // File générale avec recherche et changement de priorité
        var q = ($("accSearchInput").value || "").trim().toLowerCase();
        var filtered = waiting.filter(function (t) {
            if (!q) return true;
            return t.id.toLowerCase().indexOf(q) !== -1 ||
                t.patientName.toLowerCase().indexOf(q) !== -1 ||
                (t.motif || "").toLowerCase().indexOf(q) !== -1;
        });

        $("accQueueCount").textContent = waiting.length + " en attente";
        $("accQueueBody").innerHTML = filtered.length
            ? filtered.map(function (t) {
                var globalRank = waiting.findIndex(function (x) { return x.id === t.id; }) + 1;
                var w = A.waitMinutes(t.createdAt, state.now);
                var prioSelect =
                    '<select data-prio-id="' + A.esc(t.id) + '" style="min-width:120px; height:32px; font-size:12px;">' +
                        '<option value="normal"' + (t.priority === "normal" ? " selected" : "") + '>Normal</option>' +
                        '<option value="prioritaire"' + (t.priority === "prioritaire" ? " selected" : "") + '>Prioritaire</option>' +
                        '<option value="urgent"' + (t.priority === "urgent" ? " selected" : "") + '>Urgent</option>' +
                    '</select>';
                return '<tr>' +
                    '<td><strong>#' + globalRank + '</strong></td>' +
                    '<td><strong>' + A.esc(t.id) + '</strong><br><small style="color:var(--muted);">' + A.esc(svcName(t.svc)) + '</small></td>' +
                    '<td><strong>' + A.esc(t.patientName) + '</strong><br><small style="color:var(--muted);">' + A.esc(t.motif || "Consultation") + (t.phone ? " · " + A.esc(t.phone) : "") + '</small></td>' +
                    '<td>' + prioSelect + '</td>' +
                    '<td>' + w + ' min</td>' +
                    '<td style="white-space:nowrap;">' +
                        '<button class="btn sm" data-call-id="' + A.esc(t.id) + '">Appeler</button> ' +
                        '<button class="btn danger sm" data-del-id="' + A.esc(t.id) + '">✕</button>' +
                    '</td>' +
                '</tr>';
            }).join("")
            : '<tr><td colspan="6" style="color:var(--muted); text-align:center;">Aucun patient trouvé dans la file générale.</td></tr>';

        // Rendez-vous
        var rq = ($("accRdvSearch").value || "").trim().toLowerCase();
        var rdvs = state.reservations.filter(function (r) {
            if (!rq) return true;
            return r.code.toLowerCase().indexOf(rq) !== -1 || r.patientName.toLowerCase().indexOf(rq) !== -1;
        });

        $("accRdvBody").innerHTML = rdvs.length
            ? rdvs.map(function (r) {
                var doc = state.doctors.find(function (d) { return d.id === r.doctorId; });
                var stCls = r.status === "completed" ? "on" : r.status === "checked_in" ? "violet" : r.status === "cancelled" ? "off" : "pause";
                var stTxt = r.status === "completed" ? "Terminé" : r.status === "checked_in" ? ("En file (" + (r.ticketId || "") + ")") : r.status === "cancelled" ? "Annulé" : "Confirmé";
                return '<tr>' +
                    '<td><strong>' + A.esc(r.code) + '</strong></td>' +
                    '<td><strong>' + A.esc(r.patientName) + '</strong><br><small style="color:var(--muted);">' + A.esc(r.phone || "") + '</small></td>' +
                    '<td>' + A.esc(doc ? doc.shortName : "File générale") + '</td>' +
                    '<td>' + A.esc(r.date) + ' · <b>' + A.esc(r.timeSlot) + '</b></td>' +
                    '<td><span class="tag ' + stCls + '">' + A.esc(stTxt) + '</span></td>' +
                    '<td style="white-space:nowrap;">' +
                        (r.status === "confirmed" ? '<button class="btn sm" data-checkin-code="' + A.esc(r.code) + '">Check-in</button> ' : '') +
                        (r.status === "confirmed" ? '<button class="btn danger sm" data-cancel-rdv="' + A.esc(r.id) + '">Annuler</button>' : '') +
                    '</td>' +
                '</tr>';
            }).join("")
            : '<tr><td colspan="6" style="color:var(--muted);">Aucun rendez-vous trouvé.</td></tr>';

        var pendingRdvs = state.reservations.filter(function (r) { return r.status === "confirmed"; });
        $("accPendingRdvBadge").textContent = pendingRdvs.length + " à enregistrer";
        $("accUpcomingRdvList").innerHTML = pendingRdvs.length
            ? pendingRdvs.slice(0, 4).map(function (r) {
                var doc = state.doctors.find(function (d) { return d.id === r.doctorId; });
                return '<div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:10px 12px; background:var(--bg); border-radius:12px; border:1px solid var(--line);">' +
                    '<div><strong>' + A.esc(r.code) + ' · ' + A.esc(r.patientName) + '</strong>' +
                    '<div style="font-size:12px; color:var(--muted);">' + A.esc(r.timeSlot) + ' · ' + A.esc(doc ? doc.shortName : "File générale") + '</div></div>' +
                    '<button type="button" class="btn sm" data-checkin-code="' + A.esc(r.code) + '">Check-in</button>' +
                '</div>';
            }).join("")
            : '<p style="color:var(--muted); font-size:13px;">Tous les rendez-vous du jour sont déjà enregistrés.</p>';

        // Salles
        $("accRoomsBody").innerHTML = state.desks.map(function (d) {
            var stCls = d.state === "on" ? "on" : d.state === "pause" ? "pause" : "off";
            var stTxt = d.state === "on" ? "En consultation" : d.state === "pause" ? "En pause" : "Fermée";
            return '<tr>' +
                '<td><strong>' + A.esc(d.label || ("Salle " + d.n)) + '</strong></td>' +
                '<td>' + A.esc(d.agent) + '</td>' +
                '<td>' + A.esc(svcName(d.serviceId)) + '</td>' +
                '<td>' + (d.ticket ? '<b>' + A.esc(d.ticket) + '</b> (' + A.esc(d.ticketPatient || "") + ')' : 'Libre') + '</td>' +
                '<td><span class="tag ' + stCls + '">' + stTxt + '</span></td>' +
            '</tr>';
        }).join("");
    }

    $("accSearchInput").addEventListener("input", renderAll);
    $("accRdvSearch").addEventListener("input", renderAll);

    $("accWalkinForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
            var res = await A.api("/api/tickets", {
                method: "POST",
                body: {
                    patientName: $("accPatientName").value.trim(),
                    phone: $("accPhone").value.trim(),
                    svc: $("accService").value || "G",
                    priority: $("accPriority").value,
                    motif: $("accMotif").value.trim() || "Accueil / Consultation générale"
                }
            });
            $("accWalkinForm").reset();
            $("accLastTicketHint").innerHTML = 'Dernier ticket émis : <b>' + A.esc(res.ticket.id) + '</b> (position #' + res.position + ' · ~' + res.estimatedWaitMinutes + ' min)';
            A.toast("Ticket " + res.ticket.id + " délivré à " + res.ticket.patientName, "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("accCallNextBtn").addEventListener("click", async function () {
        try {
            var res = await A.api("/api/tickets/call", {
                method: "POST",
                body: { strictService: false }
            });
            A.toast("Ticket " + res.ticket.id + " orienté vers " + (res.desk.label || ("Salle " + res.desk.n)), "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("accQueueBody").addEventListener("change", async function (e) {
        var sel = e.target.closest("[data-prio-id]");
        if (!sel) return;
        try {
            await A.api("/api/tickets/" + encodeURIComponent(sel.dataset.prioId), {
                method: "PATCH",
                body: { priority: sel.value }
            });
            A.toast("Priorité mise à jour pour " + sel.dataset.prioId, "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    document.addEventListener("click", async function (e) {
        var callBtn = e.target.closest("[data-call-id]");
        if (callBtn) {
            try {
                var c = await A.api("/api/tickets/call", {
                    method: "POST",
                    body: { ticketId: callBtn.dataset.callId }
                });
                A.toast("Ticket " + c.ticket.id + " appelé en Salle " + c.desk.n, "success");
                refresh();
            } catch (err) { A.toast(err.message, "error"); }
            return;
        }

        var delBtn = e.target.closest("[data-del-id]");
        if (delBtn) {
            try {
                await A.api("/api/tickets/" + encodeURIComponent(delBtn.dataset.delId), { method: "DELETE" });
                A.toast("Ticket retiré de la file", "info");
                refresh();
            } catch (err) { A.toast(err.message, "error"); }
            return;
        }

        var chkBtn = e.target.closest("[data-checkin-code]");
        if (chkBtn) {
            try {
                var r = await A.api("/api/reservations/" + encodeURIComponent(chkBtn.dataset.checkinCode) + "/checkin", { method: "POST" });
                A.toast("Check-in validé : ticket " + r.ticket.id, "success");
                refresh();
            } catch (err) { A.toast(err.message, "error"); }
            return;
        }

        var cancelBtn = e.target.closest("[data-cancel-rdv]");
        if (cancelBtn) {
            try {
                await A.api("/api/reservations/" + encodeURIComponent(cancelBtn.dataset.cancelRdv), {
                    method: "PATCH",
                    body: { status: "cancelled" }
                });
                A.toast("Rendez-vous annulé", "info");
                refresh();
            } catch (err) { A.toast(err.message, "error"); }
        }
    });

    $("accQuickCheckinForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        var code = $("accQuickCheckinCode").value.trim();
        if (!code) return;
        try {
            var res = await A.api("/api/reservations/" + encodeURIComponent(code) + "/checkin", { method: "POST" });
            $("accQuickCheckinCode").value = "";
            A.toast("Patient enregistré : ticket " + res.ticket.id, "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("accRdvForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        try {
            var res = await A.api("/api/reservations", {
                method: "POST",
                body: {
                    patientName: $("arPatient").value.trim(),
                    phone: $("arPhone").value.trim(),
                    serviceId: $("arService").value,
                    doctorId: $("arDoctor").value,
                    date: $("arDate").value,
                    timeSlot: $("arSlot").value,
                    motif: $("arMotif").value.trim() || "Consultation médicale"
                }
            });
            $("accRdvForm").reset();
            $("arDate").value = state.today;
            closeRdvModal();
            A.toast("Rendez-vous " + res.reservation.code + " créé", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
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
