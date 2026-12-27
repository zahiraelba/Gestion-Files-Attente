(function () {
    "use strict";

    var $ = function (id) { return document.getElementById(id); };
    var A = window.Attendo;

    var TIME_SLOTS = [
        "08:30", "09:00", "09:30", "10:00", "10:30", "11:00", "11:30",
        "14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00"
    ];

    var state = null;
    var selectedSlot = null;
    var bookInitialized = false;

    A.initTheme("themeBtn");
    A.formatClock($("clock"));

    // Navigation entre les 3 modes de la borne
    $("kioskTabs").addEventListener("click", function (e) {
        var btn = e.target.closest("button");
        if (!btn) return;
        var tab = btn.dataset.tab;
        [].forEach.call($("kioskTabs").children, function (b) {
            b.classList.toggle("on", b === btn);
        });
        ["walkin", "book", "checkin"].forEach(function (t) {
            $("tab-" + t).style.display = t === tab ? "block" : "none";
        });
    });

    function showModal(title, subtitle, code, detailsHtml) {
        $("modalTitle").textContent = title;
        $("modalSubtitle").textContent = subtitle;
        $("modalBigCode").textContent = code;
        $("modalDetails").innerHTML = detailsHtml;
        $("resultModal").classList.add("open");
    }

    function closeModal() {
        $("resultModal").classList.remove("open");
    }

    $("closeResultModal").addEventListener("click", closeModal);
    $("modalOkBtn").addEventListener("click", closeModal);

    function renderServices() {
        if (!state) return;
        var totalWaiting = state.tickets.filter(function (t) { return t.status === "waiting"; }).length;
        $("quickGeneralTicketBtn").textContent = "Prendre un ticket (File générale · " + totalWaiting + " en attente)";

        var optionalSvcs = state.services.filter(function (s) { return s.id !== "G"; });
        $("serviceGrid").innerHTML = optionalSvcs.map(function (s) {
            var waitingInSvc = state.tickets.filter(function (t) {
                return t.status === "waiting" && t.svc === s.id;
            }).length;

            return '<button type="button" class="service-card-btn" data-svc="' + A.esc(s.id) + '">' +
                '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                    '<span class="tag" style="background:' + A.esc(s.color) + '22; color:' + A.esc(s.color) + ';">Catégorie ' + A.esc(s.id) + '</span>' +
                    '<span style="font-size:12px; color:var(--muted);">' + waitingInSvc + ' en file</span>' +
                '</div>' +
                '<strong style="font-size:17px;">' + A.esc(s.name) + '</strong>' +
                '<span style="font-size:12px; color:var(--muted);">' + A.esc(s.description) + '</span>' +
                '<span style="font-size:12px; font-weight:600; color:var(--violet);">Toutes salles disponibles</span>' +
            '</button>';
        }).join("");
    }

    async function createWalkinTicket(svc) {
        var patientName = $("walkinName").value.trim() || "Patient";
        var priority = $("walkinPriority").value;
        var motif = $("walkinMotif").value.trim() || "Accueil / Consultation générale";

        try {
            var res = await A.api("/api/tickets", {
                method: "POST",
                body: { svc: svc, patientName: patientName, priority: priority, motif: motif }
            });
            $("walkinName").value = "";
            $("walkinMotif").value = "";
            var svcObj = state && state.services.find(function (s) { return s.id === svc; });
            showModal(
                "Votre ticket est prêt",
                svcObj ? svcObj.name : "File Générale",
                res.ticket.id,
                "<b>Patient :</b> " + A.esc(res.ticket.patientName) +
                "<br><b>Position (file générale) :</b> #" + res.position +
                "<br><b>Attente estimée :</b> ~" + res.estimatedWaitMinutes + " min"
            );
            A.toast("Ticket " + res.ticket.id + " ajouté à la file générale", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    }

    $("quickGeneralTicketBtn").addEventListener("click", function () {
        createWalkinTicket("G");
    });

    $("serviceGrid").addEventListener("click", function (e) {
        var btn = e.target.closest("[data-svc]");
        if (!btn) return;
        createWalkinTicket(btn.dataset.svc);
    });

    function initBookSelectors() {
        if (!state || bookInitialized) return;
        bookInitialized = true;

        $("bookService").innerHTML = state.services.map(function (s) {
            return '<option value="' + A.esc(s.id) + '">' + A.esc(s.name) + '</option>';
        }).join("");

        $("bookDate").value = state.today;
        $("bookDate").min = state.today;

        updateDoctorDropdown();
        renderSlots();
    }

    function updateDoctorDropdown() {
        if (!state) return;
        var svcId = $("bookService").value;
        var docs = state.doctors.filter(function (d) {
            return d.active && (!svcId || svcId === "G" || d.serviceId === svcId);
        });
        if (!docs.length) {
            docs = state.doctors.filter(function (d) { return d.active; });
        }
        $("bookDoctor").innerHTML =
            '<option value="any">Premier médecin disponible (File générale)</option>' +
            docs.map(function (d) {
                return '<option value="' + A.esc(d.id) + '">' + A.esc(d.name) + ' (' + A.esc(d.speciality) + ')</option>';
            }).join("");
        renderSlots();
    }

    function renderSlots() {
        if (!state) return;
        var doctorId = $("bookDoctor").value;
        var date = $("bookDate").value || state.today;
        var taken = doctorId === "any"
            ? []
            : state.reservations
                .filter(function (r) {
                    return r.doctorId === doctorId && r.date === date && (r.status === "confirmed" || r.status === "checked_in");
                })
                .map(function (r) { return r.timeSlot; });

        if (!selectedSlot || taken.indexOf(selectedSlot) !== -1) {
            selectedSlot = TIME_SLOTS.find(function (s) { return taken.indexOf(s) === -1; }) || null;
        }

        $("slotGrid").innerHTML = TIME_SLOTS.map(function (slot) {
            var isTaken = taken.indexOf(slot) !== -1;
            var cls = "slot-btn" + (selectedSlot === slot && !isTaken ? " selected" : "");
            return '<button type="button" class="' + cls + '" data-slot="' + slot + '"' + (isTaken ? " disabled" : "") + '>' + slot + '</button>';
        }).join("");
    }

    $("bookService").addEventListener("change", updateDoctorDropdown);
    $("bookDoctor").addEventListener("change", renderSlots);
    $("bookDate").addEventListener("change", renderSlots);

    $("slotGrid").addEventListener("click", function (e) {
        var btn = e.target.closest("[data-slot]");
        if (!btn || btn.disabled) return;
        selectedSlot = btn.dataset.slot;
        renderSlots();
    });

    $("bookForm").addEventListener("submit", async function (e) {
        e.preventDefault();
        if (!selectedSlot) {
            A.toast("Veuillez choisir un créneau horaire disponible.", "error");
            return;
        }
        var payload = {
            serviceId: $("bookService").value,
            doctorId: $("bookDoctor").value,
            date: $("bookDate").value,
            timeSlot: selectedSlot,
            patientName: $("bookName").value.trim(),
            phone: $("bookPhone").value.trim(),
            motif: $("bookMotif").value.trim() || "Consultation médicale",
            priority: $("bookPriority").value
        };

        try {
            var res = await A.api("/api/reservations", { method: "POST", body: payload });
            var doc = state.doctors.find(function (d) { return d.id === payload.doctorId; });
            $("bookForm").reset();
            $("bookDate").value = state.today;
            showModal(
                "Rendez-vous confirmé",
                "Conservez ce code pour votre arrivée au cabinet",
                res.reservation.code,
                "<b>Patient :</b> " + A.esc(res.reservation.patientName) +
                "<br><b>Médecin :</b> " + A.esc(doc ? doc.name : "Premier médecin disponible") +
                "<br><b>Date & Heure :</b> " + A.esc(res.reservation.date) + " à " + A.esc(res.reservation.timeSlot)
            );
            A.toast("Réservation " + res.reservation.code + " enregistrée", "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    });

    function renderCheckinList() {
        if (!state) return;
        var confirmed = state.reservations.filter(function (r) { return r.status === "confirmed"; });
        if (!confirmed.length) {
            $("todayRdvList").innerHTML = '<p style="color:var(--muted); font-size:13px;">Aucun rendez-vous en attente d\'enregistrement.</p>';
            return;
        }
        $("todayRdvList").innerHTML = confirmed.map(function (r) {
            var doc = state.doctors.find(function (d) { return d.id === r.doctorId; });
            return '<div style="display:flex; justify-content:space-between; align-items:center; gap:12px; padding:12px 14px; background:var(--bg); border-radius:14px; border:1px solid var(--line);">' +
                '<div>' +
                    '<strong>' + A.esc(r.code) + ' · ' + A.esc(r.patientName) + '</strong>' +
                    '<div style="font-size:12px; color:var(--muted);">' +
                        A.esc(r.date) + ' à ' + A.esc(r.timeSlot) + ' · ' + A.esc(doc ? doc.shortName : "File générale (1er dispo)") +
                    '</div>' +
                '</div>' +
                '<button type="button" class="btn sm" data-checkin="' + A.esc(r.code) + '">Enregistrer</button>' +
            '</div>';
        }).join("");
    }

    async function doCheckin(code) {
        try {
            var res = await A.api("/api/reservations/" + encodeURIComponent(code) + "/checkin", { method: "POST" });
            var doc = state.doctors.find(function (d) { return d.id === res.reservation.doctorId; });
            showModal(
                "Arrivée enregistrée",
                "Votre ticket prioritaire a été émis",
                res.ticket.id,
                "<b>Code RDV :</b> " + A.esc(res.reservation.code) +
                "<br><b>Patient :</b> " + A.esc(res.reservation.patientName) +
                "<br><b>Médecin :</b> " + A.esc(doc ? doc.name : "—")
            );
            $("checkinCode").value = "";
            A.toast("Check-in validé : ticket " + res.ticket.id, "success");
            refresh();
        } catch (err) {
            A.toast(err.message, "error");
        }
    }

    $("checkinForm").addEventListener("submit", function (e) {
        e.preventDefault();
        var code = $("checkinCode").value.trim();
        if (code) doCheckin(code);
    });

    $("todayRdvList").addEventListener("click", function (e) {
        var btn = e.target.closest("[data-checkin]");
        if (btn) doCheckin(btn.dataset.checkin);
    });

    function renderLiveStatus() {
        if (!state) return;
        $("clinicTitle").textContent = state.settings.clinicName;
        $("clinicSub").textContent = state.settings.location + " · Borne d'accueil";

        var ann = state.lastAnnouncement;
        $("liveTicket").textContent = ann && ann.ticket ? ann.ticket : "—";
        $("liveDesk").textContent = ann && ann.deskLabel ? ann.deskLabel : "Salle —";
        $("liveDoctor").textContent = ann && ann.doctorName ? ann.doctorName : "—";

        $("liveWaiting").textContent = state.stats.waitingCount;
        $("liveWaitAvg").textContent = state.stats.avgWaitMinutes + " min";
        var openCount = state.desks.filter(function (d) { return d.state === "on"; }).length;
        $("liveOpenDesks").textContent = openCount + " / " + state.desks.length;

        $("liveDesksBoard").innerHTML = state.desks.map(function (d) {
            var label = d.state === "on" ? "En consultation" : d.state === "pause" ? "En pause" : "Fermé";
            return '<div class="desk' + (d.ticket ? "" : " free") + '">' +
                '<div class="t">' + A.esc(d.ticket || "—") + '</div>' +
                '<div class="n">' + A.esc(d.label || ("Salle " + d.n)) + ' · ' + A.esc(d.agent) + '</div>' +
                '<div class="n"><i class="dot ' + (d.state === "on" ? "" : d.state) + '"></i>' + label + '</div>' +
            '</div>';
        }).join("");

        var nextQueue = state.tickets.filter(function (t) { return t.status === "waiting"; }).slice(0, 4);
        $("liveGeneralQueue").innerHTML = nextQueue.length
            ? nextQueue.map(function (t, idx) {
                return '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 12px; border-radius:10px; background:rgba(255,255,255,.12); font-size:12.5px;">' +
                    '<span><b>#' + (idx + 1) + ' · ' + A.esc(t.id) + '</b> — ' + A.esc(t.patientName) + '</span>' +
                    '<span style="color:#E4E0FF; font-size:11px;">' + A.esc(A.priorityLabel(t.priority)) + '</span>' +
                '</div>';
            }).join("")
            : '<div style="font-size:12px; color:#D5D0FF;">Aucun patient en attente.</div>';
    }

    async function refresh() {
        try {
            state = await A.api("/api/state");
            initBookSelectors();
            renderServices();
            renderSlots();
            renderCheckinList();
            renderLiveStatus();
        } catch (err) {
            console.error(err);
        }
    }

    refresh();
    setInterval(refresh, 3000);
})();
