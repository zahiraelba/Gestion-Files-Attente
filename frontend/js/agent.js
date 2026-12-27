(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var A = window.Attendo;

    var state = null;
    var activeDeskNumber = null;
    var onlyMyService = false;

    A.initTheme("themeBtn");
    A.formatClock($("clock"));

    var user = A.getStoredUser();
    if (user) {
        $("authLink").textContent = "Déconnexion (" + user.username + ")";
        $("authLink").addEventListener("click", async function (e) {
            e.preventDefault();
            try { await A.api("/api/logout", { method: "POST" }); } catch (err) {}
            A.setToken(null);
            A.setStoredUser(null);
            window.location.href = "/views/login.html";
        });
    }

    function currentDesk() {
        if (!state || !state.desks.length) return null;
        return state.desks.find(function (d) { return d.n === activeDeskNumber; }) || state.desks[0];
    }

    function populateDeskSelect() {
        if (!state) return;
        if (activeDeskNumber === null) {
            if (user && user.doctorId) {
                var matching = state.desks.find(function (d) { return d.doctorId === user.doctorId; });
                if (matching) activeDeskNumber = matching.n;
            }
            if (activeDeskNumber === null && state.desks.length) {
                activeDeskNumber = state.desks[0].n;
            }
        }
        $("deskSelect").innerHTML = state.desks.map(function (d) {
            return '<option value="' + d.n + '">' +
                A.esc((d.label || ("Salle " + d.n)) + " · " + d.agent) +
            '</option>';
        }).join("");
        $("deskSelect").value = String(activeDeskNumber);
    }

    function render() {
        if (!state) return;
        populateDeskSelect();
        var desk = currentDesk();
        if (!desk) return;

        var svc = state.services.find(function (s) { return s.id === desk.serviceId; });
        var doc = state.doctors.find(function (d) { return d.id === desk.doctorId; });

        $("deskHeader").textContent = (desk.label || ("Salle " + desk.n)) + " – " + (svc ? svc.name : "Consultation");
        $("deskStateSelect").value = desk.state;
        $("agentName").textContent = doc ? doc.name : desk.agent;
        $("agentSpec").textContent = doc ? doc.speciality : (svc ? svc.name : "Cabinet");
        $("agentAv").textContent = A.initials(doc ? doc.name : desk.agent);

        var activeTicket = desk.ticket
            ? state.tickets.find(function (t) { return t.id === desk.ticket; })
            : null;

        if (activeTicket) {
            var waitM = A.waitMinutes(activeTicket.createdAt, state.now);
            $("currentPatientHead").innerHTML =
                '<div>' +
                    '<small>Patient en salle</small>' +
                    '<h3># ' + A.esc(activeTicket.id) + '</h3>' +
                    '<span class="pill">' + A.priorityLabel(activeTicket.priority) + '</span>' +
                '</div>' +
                '<div>' +
                    '<small>Patient</small>' +
                    '<div class="cl"><span class="av">' + A.initials(activeTicket.patientName) + '</span>' + A.esc(activeTicket.patientName) + '</div>' +
                '</div>';

            $("currentPatientBody").innerHTML =
                '<div style="display:grid; gap:6px; font-size:13.5px;">' +
                    '<div><b>Motif :</b> ' + A.esc(activeTicket.motif || "Consultation") + '</div>' +
                    '<div><b>Téléphone :</b> ' + A.esc(activeTicket.phone || "Non renseigné") + '</div>' +
                    '<div><b>Attente avant appel :</b> ' + waitM + ' min' +
                    (activeTicket.reservationCode ? ' · <b>RDV :</b> ' + A.esc(activeTicket.reservationCode) : '') + '</div>' +
                '</div>';
        } else {
            $("currentPatientHead").innerHTML =
                '<div><small>Patient en salle</small><h3>Aucun</h3></div>' +
                '<div><small>Statut</small><b>Prêt pour le prochain patient</b></div>';
            $("currentPatientBody").textContent = "Cliquez sur « Appeler le suivant » ou sélectionnez un patient dans la file d'attente ci-dessous.";
        }

        $("recallBtn").disabled = !activeTicket;
        $("completeBtn").disabled = !activeTicket;
        $("absentBtn").disabled = !activeTicket;

        var waiting = state.tickets.filter(function (t) { return t.status === "waiting"; });
        var mineCount = waiting.filter(function (t) {
            return t.svc === desk.serviceId || (desk.doctorId && t.doctorId === desk.doctorId);
        }).length;

        $("agentStats").innerHTML =
            '<div><small>En attente (spécialité)</small><b>' + mineCount + '</b></div>' +
            '<div><small>Total file cabinet</small><b>' + waiting.length + '</b></div>' +
            '<div><small>Servis aujourd\'hui</small><b>' + state.stats.servedToday + '</b></div>';

        $("filterMineBtn").className = onlyMyService ? "btn sm" : "btn ghost sm";
        $("filterAllBtn").className = !onlyMyService ? "btn sm" : "btn ghost sm";

        var list = onlyMyService
            ? waiting.filter(function (t) { return t.svc === desk.serviceId || (desk.doctorId && t.doctorId === desk.doctorId); })
            : waiting;

        $("agentQueueBody").innerHTML = list.length
            ? list.map(function (t, idx) {
                var w = A.waitMinutes(t.createdAt, state.now);
                var badgeCls = t.priority === "urgent" ? "off" : t.priority === "prioritaire" ? "pause" : "violet";
                var svcObj = state.services.find(function (s) { return s.id === t.svc; });
                return '<tr>' +
                    '<td><strong>' + (idx + 1) + '. # ' + A.esc(t.id) + '</strong><br><span class="tag ' + badgeCls + '">' + A.priorityLabel(t.priority) + '</span></td>' +
                    '<td><strong>' + A.esc(t.patientName) + '</strong>' + (svcObj ? '<br><small style="color:var(--muted);">' + A.esc(svcObj.name) + '</small>' : '') + (t.reservationCode ? '<br><small style="color:var(--violet);">' + A.esc(t.reservationCode) + '</small>' : '') + '</td>' +
                    '<td>' + A.esc(t.motif || "—") + '</td>' +
                    '<td>' + w + ' min</td>' +
                    '<td><button class="btn sm" data-call-id="' + A.esc(t.id) + '">Appeler</button></td>' +
                '</tr>';
            }).join("")
            : '<tr><td colspan="5" style="color:var(--muted); text-align:center;">Aucun patient en attente pour cette sélection.</td></tr>';

        var rdvs = state.reservations.filter(function (r) {
            return (!onlyMyService || !desk.doctorId || r.doctorId === desk.doctorId) && r.status !== "cancelled";
        });
        $("rdvCountBadge").textContent = rdvs.length;
        $("agentRdvList").innerHTML = rdvs.length
            ? rdvs.map(function (r) {
                var stCls = r.status === "completed" ? "on" : r.status === "checked_in" ? "violet" : "pause";
                var stTxt = r.status === "completed" ? "Terminé" : r.status === "checked_in" ? "En salle / File (" + (r.ticketId || "") + ")" : "Confirmé";
                var rDoc = state.doctors.find(function (d) { return d.id === r.doctorId; });
                return '<div style="padding:12px; border-radius:14px; background:var(--bg); border:1px solid var(--line); display:flex; justify-content:space-between; align-items:center; gap:10px;">' +
                    '<div>' +
                        '<strong>' + A.esc(r.timeSlot) + ' · ' + A.esc(r.patientName) + '</strong>' +
                        '<div style="font-size:12px; color:var(--muted);">' + A.esc(r.code) + ' · ' + A.esc(rDoc ? rDoc.shortName : "File générale") + ' · ' + A.esc(r.motif) + '</div>' +
                        '<span class="tag ' + stCls + '" style="margin-top:6px;">' + A.esc(stTxt) + '</span>' +
                    '</div>' +
                    (r.status === "confirmed"
                        ? '<button class="btn sm" data-rdv-checkin="' + A.esc(r.code) + '">Enregistrer</button>'
                        : '') +
                '</div>';
            }).join("")
            : '<p style="color:var(--muted); font-size:13px;">Aucun rendez-vous attribué.</p>';
    }

    $("deskSelect").addEventListener("change", function () {
        activeDeskNumber = Number($("deskSelect").value);
        render();
    });

    $("deskStateSelect").addEventListener("change", async function () {
        var desk = currentDesk();
        if (!desk) return;
        try {
            await A.api("/api/desks/" + desk.n, {
                method: "PATCH",
                body: { state: $("deskStateSelect").value }
            });
            A.toast("Statut de la salle mis à jour", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("filterMineBtn").addEventListener("click", function () { onlyMyService = true; render(); });
    $("filterAllBtn").addEventListener("click", function () { onlyMyService = false; render(); });

    async function callTicket(ticketId) {
        var desk = currentDesk();
        if (!desk) return;
        try {
            var res = await A.api("/api/tickets/call", {
                method: "POST",
                body: {
                    deskNumber: desk.n,
                    ticketId: ticketId || null,
                    strictService: onlyMyService
                }
            });
            A.toast("Appel du ticket " + res.ticket.id + " (" + res.ticket.patientName + ")", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    }

    $("callNextBtn").addEventListener("click", function () { callTicket(null); });

    $("agentQueueBody").addEventListener("click", function (e) {
        var btn = e.target.closest("[data-call-id]");
        if (btn) callTicket(btn.dataset.callId);
    });

    $("recallBtn").addEventListener("click", async function () {
        var desk = currentDesk();
        if (!desk || !desk.ticket) return;
        try {
            await A.api("/api/tickets/" + encodeURIComponent(desk.ticket) + "/recall", { method: "POST" });
            A.toast("Rappel sonore envoyé pour " + desk.ticket, "info");
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("completeBtn").addEventListener("click", async function () {
        var desk = currentDesk();
        if (!desk || !desk.ticket) return;
        try {
            await A.api("/api/tickets/" + encodeURIComponent(desk.ticket) + "/complete", { method: "POST" });
            A.toast("Consultation terminée", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("absentBtn").addEventListener("click", async function () {
        var desk = currentDesk();
        if (!desk || !desk.ticket) return;
        try {
            await A.api("/api/tickets/" + encodeURIComponent(desk.ticket) + "/absent", { method: "POST" });
            A.toast("Patient marqué absent", "info");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    $("agentRdvList").addEventListener("click", async function (e) {
        var btn = e.target.closest("[data-rdv-checkin]");
        if (!btn) return;
        try {
            var res = await A.api("/api/reservations/" + encodeURIComponent(btn.dataset.rdvCheckin) + "/checkin", { method: "POST" });
            A.toast("Patient enregistré : ticket " + res.ticket.id, "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    async function refresh() {
        try {
            state = await A.api("/api/state");
            render();
        } catch (err) {
            console.error(err);
        }
    }

    refresh();
    setInterval(refresh, 3000);
})();
