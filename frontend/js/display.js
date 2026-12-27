(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var A = window.Attendo;

    var soundEnabled = true;
    var lastTimestamp = null;

    A.formatClock($("dispClock"));

    $("soundToggle").addEventListener("click", function () {
        soundEnabled = !soundEnabled;
        $("soundToggle").textContent = "Son : " + (soundEnabled ? "Activé" : "Muet");
        if (soundEnabled) A.playChime();
    });

    function render(state) {
        $("dispClinic").textContent = state.settings.clinicName;

        var ann = state.lastAnnouncement;
        if (ann && ann.ticket) {
            $("heroTicket").textContent = ann.ticket;
            $("heroPatient").textContent = ann.patientName || "Patient";
            $("heroDesk").textContent = ann.deskLabel || ("Salle " + ann.deskNumber);
            $("heroDoctor").textContent = ann.doctorName || "Médecin";

            if (lastTimestamp !== null && ann.timestamp !== lastTimestamp) {
                var hero = $("heroCard");
                hero.classList.add("flash");
                setTimeout(function () { hero.classList.remove("flash"); }, 1800);
                if (soundEnabled) A.playChime();
            }
            lastTimestamp = ann.timestamp;
        } else {
            $("heroTicket").textContent = "—";
            $("heroPatient").textContent = "Aucun appel en cours";
            $("heroDesk").textContent = "Salle —";
            $("heroDoctor").textContent = "—";
        }

        $("dispSummary").textContent = state.stats.servedToday + " patients servis aujourd'hui · Attente moy. " + state.stats.avgWaitMinutes + " min";
        $("dispWaitBadge").textContent = state.stats.waitingCount + " en attente";

        $("dispDesks").innerHTML = state.desks.map(function (d) {
            var label = d.state === "on" ? "En cours" : d.state === "pause" ? "Pause" : "Fermée";
            return '<div class="desk' + (d.ticket ? "" : " free") + '">' +
                '<div class="t">' + A.esc(d.ticket || "—") + '</div>' +
                '<div class="n">' + A.esc(d.label || ("Salle " + d.n)) + ' · ' + A.esc(d.agent) + '</div>' +
                '<div class="n"><i class="dot ' + (d.state === "on" ? "" : d.state) + '"></i>' + label + '</div>' +
            '</div>';
        }).join("");

        var waiting = state.tickets.filter(function (t) { return t.status === "waiting"; }).slice(0, 7);
        $("dispQueue").innerHTML = waiting.length
            ? waiting.map(function (t, idx) {
                var svc = state.services.find(function (s) { return s.id === t.svc; });
                var w = A.waitMinutes(t.createdAt, state.now);
                var badge = t.priority === "urgent"
                    ? '<span class="pill late">Urgent</span>'
                    : t.priority === "prioritaire"
                        ? '<span class="pill warn">Prioritaire</span>'
                        : '<span class="pill">' + w + ' min</span>';
                return '<div class="display-row">' +
                    '<div>' +
                        '<strong style="font-size:17px;">' + (idx + 1) + '. # ' + A.esc(t.id) + ' · ' + A.esc(t.patientName) + '</strong>' +
                        '<div style="font-size:12px; color:#B7B9D6;">' + A.esc(svc ? svc.name : t.svc) + (t.reservationCode ? ' · ' + A.esc(t.reservationCode) : '') + '</div>' +
                    '</div>' +
                    badge +
                '</div>';
            }).join("")
            : '<div style="color:#B7B9D6; font-size:14px;">Aucun patient en attente pour le moment.</div>';

        var upcomingRdv = state.reservations.filter(function (r) { return r.status === "confirmed"; }).slice(0, 4);
        $("dispRdv").innerHTML = upcomingRdv.length
            ? upcomingRdv.map(function (r) {
                var doc = state.doctors.find(function (d) { return d.id === r.doctorId; });
                return '<div class="display-row" style="padding:10px 14px;">' +
                    '<div><strong>' + A.esc(r.timeSlot) + ' · ' + A.esc(r.patientName) + '</strong>' +
                    '<div style="font-size:11.5px; color:#B7B9D6;">' + A.esc(doc ? doc.shortName : "File générale") + '</div></div>' +
                    '<span class="pill ok">' + A.esc(r.code) + '</span>' +
                '</div>';
            }).join("")
            : '<div style="color:#B7B9D6; font-size:13px;">Tous les rendez-vous confirmés sont enregistrés.</div>';
    }

    async function refresh() {
        try {
            var state = await A.api("/api/state");
            render(state);
        } catch (err) {
            console.error(err);
        }
    }

    refresh();
    setInterval(refresh, 2500);
})();
