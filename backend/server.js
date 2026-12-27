const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { URL } = require("url");
const {
    ensureDb,
    writeDb,
    createSeedData,
    hashPassword,
    generateTicketId,
    generateRdvCode,
    todayISO
} = require("./db");

const PORT = Number(process.env.PORT) || 3000;
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

const sessions = new Map();

const MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".ico": "image/x-icon"
};

function sendJson(res, status, payload, extraHeaders = {}) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
        ...extraHeaders
    });
    res.end(body);
}

function readJsonBody(req) {
    return new Promise((resolve, reject) => {
        let data = "";
        req.on("data", (chunk) => {
            data += chunk;
            if (data.length > 1024 * 1024) {
                reject(new Error("Payload too large"));
                req.destroy();
            }
        });
        req.on("end", () => {
            if (!data.trim()) return resolve({});
            try {
                resolve(JSON.parse(data));
            } catch (e) {
                reject(new Error("Invalid JSON body"));
            }
        });
        req.on("error", reject);
    });
}

function parseCookies(req) {
    const header = req.headers.cookie || "";
    const out = {};
    header.split(";").forEach((part) => {
        const idx = part.indexOf("=");
        if (idx > 0) {
            const k = part.slice(0, idx).trim();
            const v = part.slice(idx + 1).trim();
            out[k] = decodeURIComponent(v);
        }
    });
    return out;
}

function getSessionUser(req) {
    const auth = req.headers.authorization || "";
    let token = null;
    if (auth.startsWith("Bearer ")) {
        token = auth.slice(7).trim();
    } else {
        const cookies = parseCookies(req);
        token = cookies.attendo_token || null;
    }
    if (!token || !sessions.has(token)) return null;
    return { token, user: sessions.get(token) };
}

function sanitizeState(db) {
    const waitingTickets = sortGeneralQueue(db.tickets.filter((t) => t.status === "waiting"));
    const otherTickets = db.tickets.filter((t) => t.status !== "waiting");
    const avgWait = waitingTickets.length
        ? Math.round(
            waitingTickets.reduce((sum, t) => sum + Math.max(0, Math.round((Date.now() - t.createdAt) / 60000)), 0) /
            waitingTickets.length
        )
        : 0;
    const avgService = db.stats.servedToday > 0
        ? Math.max(1, Math.round(db.stats.totalServiceMinutes / db.stats.servedToday))
        : db.settings.avgServiceMinutes;

    return {
        now: Date.now(),
        today: todayISO(),
        settings: db.settings,
        services: db.services,
        doctors: db.doctors,
        desks: db.desks,
        tickets: otherTickets.concat(waitingTickets),
        reservations: db.reservations,
        history: db.history.slice(0, 30),
        lastAnnouncement: db.lastAnnouncement,
        stats: {
            ...db.stats,
            avgWaitMinutes: avgWait,
            avgServiceMinutes: avgService,
            waitingCount: waitingTickets.length
        }
    };
}

function priorityScore(p) {
    if (p === "urgent") return 3;
    if (p === "prioritaire") return 2;
    return 1;
}

function recordServiceCompletion(db, ticket, desk, outcome = "served") {
    const now = Date.now();
    const waitMinutes = Math.max(1, Math.round(((ticket.calledAt || now) - ticket.createdAt) / 60000));
    const serviceMinutes = Math.max(2, Math.round((now - (ticket.calledAt || now)) / 60000));

    ticket.status = outcome;
    ticket.servedAt = now;

    if (ticket.reservationCode) {
        const rdv = db.reservations.find((r) => r.code === ticket.reservationCode);
        if (rdv) {
            rdv.status = outcome === "served" ? "completed" : "cancelled";
        }
    }

    if (outcome === "served") {
        db.stats.servedToday += 1;
        db.stats.totalServiceMinutes += serviceMinutes;

        const hourLabel = new Date(now).getHours() + "h";
        const hourSlot = db.stats.hourly.find((h) => h[0] === hourLabel);
        if (hourSlot) {
            hourSlot[1] += 1;
        } else if (db.stats.hourly.length) {
            db.stats.hourly[db.stats.hourly.length - 1][1] += 1;
        }
    } else if (outcome === "absent") {
        db.stats.absentToday += 1;
    }

    db.history.unshift({
        id: ticket.id,
        svc: ticket.svc,
        patientName: ticket.patientName,
        deskNumber: desk ? desk.n : ticket.deskNumber,
        doctorName: desk ? desk.agent : "—",
        status: outcome,
        servedAt: now,
        waitMinutes,
        serviceMinutes
    });
    if (db.history.length > 50) {
        db.history = db.history.slice(0, 50);
    }
}

function completeDeskCurrentTicket(db, desk, outcome = "served") {
    if (!desk || !desk.ticket) return null;
    const current = db.tickets.find((t) => t.id === desk.ticket && t.status === "called");
    if (current) {
        recordServiceCompletion(db, current, desk, outcome);
    }
    desk.ticket = null;
    desk.ticketPatient = null;
    desk.calledAt = null;
    return current;
}

function sortGeneralQueue(waiting) {
    return waiting.slice().sort((a, b) => {
        const pDiff = priorityScore(b.priority) - priorityScore(a.priority);
        if (pDiff !== 0) return pDiff;
        return a.createdAt - b.createdAt;
    });
}

function sortTicketsForDesk(waiting, desk, strictService = false) {
    if (!strictService) {
        return sortGeneralQueue(waiting);
    }
    return waiting.slice().sort((a, b) => {
        // 1. Urgent first, then prioritaire, then normal
        const pDiff = priorityScore(b.priority) - priorityScore(a.priority);
        if (pDiff !== 0) return pDiff;

        // 2. Match desk doctor or service when strictService is explicitly requested
        const aDocMatch = desk && desk.doctorId && a.doctorId === desk.doctorId ? 1 : 0;
        const bDocMatch = desk && desk.doctorId && b.doctorId === desk.doctorId ? 1 : 0;
        if (bDocMatch !== aDocMatch) return bDocMatch - aDocMatch;

        const aSvcMatch = desk && desk.serviceId && a.svc === desk.serviceId ? 1 : 0;
        const bSvcMatch = desk && desk.serviceId && b.svc === desk.serviceId ? 1 : 0;
        if (bSvcMatch !== aSvcMatch) return bSvcMatch - aSvcMatch;

        // 3. Oldest createdAt first
        return a.createdAt - b.createdAt;
    });
}

async function handleApi(req, res, urlObj) {
    const pathname = urlObj.pathname;
    const method = req.method.toUpperCase();
    const db = ensureDb();

    // GET /api/state
    if (method === "GET" && pathname === "/api/state") {
        return sendJson(res, 200, sanitizeState(db));
    }

    // GET /api/me
    if (method === "GET" && pathname === "/api/me") {
        const sess = getSessionUser(req);
        if (!sess) return sendJson(res, 200, { authenticated: false, user: null });
        return sendJson(res, 200, { authenticated: true, user: sess.user });
    }

    // POST /api/login
    if (method === "POST" && pathname === "/api/login") {
        const body = await readJsonBody(req);
        const username = String(body.username || "").trim().toLowerCase();
        const password = String(body.password || "");
        const user = db.users.find((u) => u.username.toLowerCase() === username);
        if (!user || user.passwordHash !== hashPassword(password)) {
            return sendJson(res, 401, { success: false, message: "Identifiant ou mot de passe incorrect." });
        }
        const token = crypto.randomBytes(24).toString("hex");
        const publicUser = {
            id: user.id,
            username: user.username,
            role: user.role,
            name: user.name,
            initials: user.initials,
            doctorId: user.doctorId
        };
        sessions.set(token, publicUser);
        return sendJson(
            res,
            200,
            { success: true, token, user: publicUser },
            { "Set-Cookie": `attendo_token=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax` }
        );
    }

    // POST /api/logout
    if (method === "POST" && pathname === "/api/logout") {
        const sess = getSessionUser(req);
        if (sess) sessions.delete(sess.token);
        return sendJson(
            res,
            200,
            { success: true },
            { "Set-Cookie": "attendo_token=; Path=/; Max-Age=0; SameSite=Lax" }
        );
    }

    // POST /api/tickets (Create walk-in ticket in general queue by default)
    if (method === "POST" && pathname === "/api/tickets") {
        const body = await readJsonBody(req);
        const svcId = String(body.svc || body.serviceId || "G").trim().toUpperCase();
        const service = db.services.find((s) => s.id === svcId) || db.services.find((s) => s.id === "G");
        if (!service) {
            return sendJson(res, 400, { success: false, error: "File ou spécialité invalide." });
        }
        const patientName = String(body.patientName || "Patient").trim() || "Patient";
        const phone = String(body.phone || "").trim();
        const motif = String(body.motif || "Accueil / Consultation générale").trim();
        const priority = ["normal", "prioritaire", "urgent"].includes(body.priority) ? body.priority : "normal";
        const doctorId = body.doctorId || null;

        const id = generateTicketId(db, service.id);
        const ticket = {
            id,
            svc: service.id,
            patientName,
            phone,
            motif,
            priority,
            doctorId,
            reservationCode: null,
            status: "waiting",
            createdAt: Date.now(),
            calledAt: null,
            servedAt: null,
            deskNumber: null
        };
        db.tickets.push(ticket);
        writeDb(db);

        const orderedWaiting = sortGeneralQueue(db.tickets.filter((t) => t.status === "waiting"));
        const globalPos = Math.max(1, orderedWaiting.findIndex((t) => t.id === ticket.id) + 1);
        const openDesks = Math.max(1, db.desks.filter((d) => d.state === "on").length);
        return sendJson(res, 201, {
            success: true,
            ticket,
            position: globalPos,
            estimatedWaitMinutes: Math.max(1, Math.round((globalPos * db.settings.avgServiceMinutes) / openDesks))
        });
    }

    // POST /api/tickets/call
    if (method === "POST" && pathname === "/api/tickets/call") {
        const body = await readJsonBody(req);
        const requestedDesk = body.deskNumber ? Number(body.deskNumber) : null;
        const requestedTicketId = body.ticketId ? String(body.ticketId).trim() : null;

        const waiting = db.tickets.filter((t) => t.status === "waiting");
        if (!waiting.length) {
            return sendJson(res, 400, { success: false, error: "Aucun patient en attente." });
        }

        let desk = null;
        if (requestedDesk) {
            desk = db.desks.find((d) => d.n === requestedDesk);
        }
        if (!desk) {
            const openDesks = db.desks.filter((d) => d.state === "on");
            if (!openDesks.length) {
                return sendJson(res, 400, { success: false, error: "Aucune salle de consultation n'est ouverte." });
            }
            // Prefer matching free desk for the requested ticket, or any free open desk
            if (requestedTicketId) {
                const target = waiting.find((t) => t.id === requestedTicketId);
                if (target) {
                    desk = openDesks.find((d) => !d.ticket && d.doctorId && d.doctorId === target.doctorId)
                        || openDesks.find((d) => !d.ticket && d.serviceId === target.svc)
                        || openDesks.find((d) => !d.ticket)
                        || openDesks.find((d) => d.serviceId === target.svc)
                        || openDesks[0];
                }
            }
            if (!desk) {
                desk = openDesks.find((d) => !d.ticket) || openDesks[0];
            }
        }

        if (desk.state !== "on") {
            desk.state = "on";
        }

        // Complete any ticket currently active on that desk
        if (desk.ticket) {
            completeDeskCurrentTicket(db, desk, "served");
        }

        let ticket = null;
        if (requestedTicketId) {
            ticket = waiting.find((t) => t.id === requestedTicketId);
            if (!ticket) {
                return sendJson(res, 404, { success: false, error: "Ticket introuvable ou déjà appelé." });
            }
        } else {
            // General waiting queue by default; filter only when strictService is true
            const strict = Boolean(body.strictService);
            let pool = waiting;
            if (strict && desk.serviceId && desk.serviceId !== "G") {
                const svcMatches = waiting.filter((t) => t.svc === desk.serviceId || (desk.doctorId && t.doctorId === desk.doctorId));
                if (svcMatches.length) pool = svcMatches;
            }
            ticket = sortTicketsForDesk(pool, desk, strict)[0];
        }

        const now = Date.now();
        ticket.status = "called";
        ticket.calledAt = now;
        ticket.deskNumber = desk.n;

        desk.ticket = ticket.id;
        desk.ticketPatient = ticket.patientName;
        desk.calledAt = now;

        db.lastAnnouncement = {
            ticket: ticket.id,
            patientName: ticket.patientName,
            deskNumber: desk.n,
            deskLabel: desk.label || ("Salle " + desk.n),
            doctorName: desk.agent,
            serviceId: ticket.svc,
            timestamp: now
        };

        writeDb(db);
        return sendJson(res, 200, { success: true, ticket, desk, announcement: db.lastAnnouncement });
    }

    // POST /api/tickets/:id/recall
    const recallMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/recall$/);
    if (method === "POST" && recallMatch) {
        const id = decodeURIComponent(recallMatch[1]);
        const ticket = db.tickets.find((t) => t.id === id && t.status === "called");
        if (!ticket) {
            return sendJson(res, 404, { success: false, error: "Ticket en cours introuvable." });
        }
        const desk = db.desks.find((d) => d.ticket === ticket.id) || db.desks.find((d) => d.n === ticket.deskNumber);
        db.lastAnnouncement = {
            ticket: ticket.id,
            patientName: ticket.patientName,
            deskNumber: desk ? desk.n : ticket.deskNumber,
            deskLabel: desk ? (desk.label || ("Salle " + desk.n)) : ("Salle " + ticket.deskNumber),
            doctorName: desk ? desk.agent : "Médecin",
            serviceId: ticket.svc,
            timestamp: Date.now()
        };
        writeDb(db);
        return sendJson(res, 200, { success: true, announcement: db.lastAnnouncement });
    }

    // POST /api/tickets/:id/complete or /absent
    const outcomeMatch = pathname.match(/^\/api\/tickets\/([^/]+)\/(complete|absent)$/);
    if (method === "POST" && outcomeMatch) {
        const id = decodeURIComponent(outcomeMatch[1]);
        const action = outcomeMatch[2];
        const outcome = action === "complete" ? "served" : "absent";
        const ticket = db.tickets.find((t) => t.id === id);
        if (!ticket) {
            return sendJson(res, 404, { success: false, error: "Ticket introuvable." });
        }
        const desk = db.desks.find((d) => d.ticket === ticket.id);
        if (desk) {
            completeDeskCurrentTicket(db, desk, outcome);
        } else {
            recordServiceCompletion(db, ticket, null, outcome);
        }
        writeDb(db);
        return sendJson(res, 200, { success: true, ticket });
    }

    // PATCH /api/tickets/:id (Update priority, service, name or motif from reception)
    const patchTicketMatch = pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (method === "PATCH" && patchTicketMatch) {
        const id = decodeURIComponent(patchTicketMatch[1]);
        const body = await readJsonBody(req);
        const ticket = db.tickets.find((t) => t.id === id);
        if (!ticket) {
            return sendJson(res, 404, { success: false, error: "Ticket introuvable." });
        }
        if (body.priority && ["normal", "prioritaire", "urgent"].includes(body.priority)) {
            ticket.priority = body.priority;
        }
        if (body.svc) {
            const svcId = String(body.svc).trim().toUpperCase();
            if (db.services.some((s) => s.id === svcId)) {
                ticket.svc = svcId;
            }
        }
        if (body.patientName !== undefined && String(body.patientName).trim()) {
            ticket.patientName = String(body.patientName).trim();
        }
        if (body.motif !== undefined) {
            ticket.motif = String(body.motif).trim() || ticket.motif;
        }
        writeDb(db);
        return sendJson(res, 200, { success: true, ticket });
    }

    // DELETE /api/tickets/:id
    const deleteTicketMatch = pathname.match(/^\/api\/tickets\/([^/]+)$/);
    if (method === "DELETE" && deleteTicketMatch) {
        const id = decodeURIComponent(deleteTicketMatch[1]);
        const idx = db.tickets.findIndex((t) => t.id === id);
        if (idx === -1) {
            return sendJson(res, 404, { success: false, error: "Ticket introuvable." });
        }
        const [removed] = db.tickets.splice(idx, 1);
        const desk = db.desks.find((d) => d.ticket === id);
        if (desk) {
            desk.ticket = null;
            desk.ticketPatient = null;
            desk.calledAt = null;
        }
        writeDb(db);
        return sendJson(res, 200, { success: true, removed });
    }

    // GET /api/reservations
    if (method === "GET" && pathname === "/api/reservations") {
        return sendJson(res, 200, { reservations: db.reservations });
    }

    // POST /api/reservations
    if (method === "POST" && pathname === "/api/reservations") {
        const body = await readJsonBody(req);
        const patientName = String(body.patientName || "").trim();
        const phone = String(body.phone || "").trim();
        const serviceId = String(body.serviceId || "G").trim().toUpperCase();
        const rawDoctorId = String(body.doctorId || "").trim();
        const doctorId = (!rawDoctorId || rawDoctorId === "any") ? null : rawDoctorId;
        const date = String(body.date || todayISO()).trim();
        const timeSlot = String(body.timeSlot || "").trim();
        const motif = String(body.motif || "Consultation médicale").trim();
        const priority = ["normal", "prioritaire", "urgent"].includes(body.priority) ? body.priority : "normal";

        if (!patientName || !serviceId || !timeSlot) {
            return sendJson(res, 400, { success: false, error: "Veuillez remplir le nom, le service et le créneau horaire." });
        }

        if (doctorId) {
            const doctor = db.doctors.find((d) => d.id === doctorId);
            if (!doctor) {
                return sendJson(res, 400, { success: false, error: "Médecin sélectionné invalide." });
            }

            const conflict = db.reservations.find(
                (r) => r.doctorId === doctorId && r.date === date && r.timeSlot === timeSlot && (r.status === "confirmed" || r.status === "checked_in")
            );
            if (conflict) {
                return sendJson(res, 409, { success: false, error: `Le créneau ${timeSlot} avec ${doctor.shortName} est déjà réservé.` });
            }
        }

        const code = generateRdvCode(db);
        const reservation = {
            id: "r-" + Date.now(),
            code,
            patientName,
            phone,
            serviceId,
            doctorId,
            date,
            timeSlot,
            motif,
            priority,
            status: "confirmed",
            ticketId: null,
            createdAt: Date.now()
        };
        db.reservations.unshift(reservation);
        writeDb(db);
        return sendJson(res, 201, { success: true, reservation });
    }

    // POST /api/reservations/:code/checkin
    const checkinMatch = pathname.match(/^\/api\/reservations\/([^/]+)\/checkin$/);
    if (method === "POST" && checkinMatch) {
        const key = decodeURIComponent(checkinMatch[1]).trim().toUpperCase();
        const rdv = db.reservations.find(
            (r) => r.code.toUpperCase() === key || r.id.toUpperCase() === key
        );
        if (!rdv) {
            return sendJson(res, 404, { success: false, error: "Code de réservation introuvable." });
        }
        if (rdv.status === "cancelled") {
            return sendJson(res, 400, { success: false, error: "Cette réservation a été annulée." });
        }
        if (rdv.status === "checked_in" && rdv.ticketId) {
            const existingTicket = db.tickets.find((t) => t.id === rdv.ticketId);
            return sendJson(res, 200, { success: true, alreadyCheckedIn: true, reservation: rdv, ticket: existingTicket });
        }

        const ticketId = generateTicketId(db, rdv.serviceId);
        const ticketPriority = rdv.priority === "urgent" ? "urgent" : "prioritaire";
        const ticket = {
            id: ticketId,
            svc: rdv.serviceId,
            patientName: rdv.patientName,
            phone: rdv.phone,
            motif: `[RDV ${rdv.timeSlot}] ${rdv.motif}`,
            priority: ticketPriority,
            doctorId: rdv.doctorId,
            reservationCode: rdv.code,
            status: "waiting",
            createdAt: Date.now(),
            calledAt: null,
            servedAt: null,
            deskNumber: null
        };
        db.tickets.push(ticket);
        rdv.status = "checked_in";
        rdv.ticketId = ticket.id;
        writeDb(db);
        return sendJson(res, 200, { success: true, reservation: rdv, ticket });
    }

    // PATCH /api/reservations/:id
    const patchRdvMatch = pathname.match(/^\/api\/reservations\/([^/]+)$/);
    if (method === "PATCH" && patchRdvMatch) {
        const id = decodeURIComponent(patchRdvMatch[1]);
        const body = await readJsonBody(req);
        const rdv = db.reservations.find((r) => r.id === id || r.code === id);
        if (!rdv) {
            return sendJson(res, 404, { success: false, error: "Réservation introuvable." });
        }
        if (body.status && ["confirmed", "checked_in", "completed", "cancelled"].includes(body.status)) {
            rdv.status = body.status;
        }
        writeDb(db);
        return sendJson(res, 200, { success: true, reservation: rdv });
    }

    // PATCH /api/desks/:n
    const deskMatch = pathname.match(/^\/api\/desks\/(\d+)$/);
    if (method === "PATCH" && deskMatch) {
        const n = Number(deskMatch[1]);
        const body = await readJsonBody(req);
        const desk = db.desks.find((d) => d.n === n);
        if (!desk) {
            return sendJson(res, 404, { success: false, error: "Salle / Guichet introuvable." });
        }
        if (body.state && ["on", "pause", "off"].includes(body.state)) {
            desk.state = body.state;
        }
        if (body.doctorId !== undefined) {
            if (body.doctorId === null || body.doctorId === "") {
                desk.doctorId = null;
                desk.agent = "—";
            } else {
                const doc = db.doctors.find((d) => d.id === body.doctorId);
                if (doc) {
                    desk.doctorId = doc.id;
                    desk.agent = doc.shortName;
                    desk.serviceId = doc.serviceId;
                    doc.deskNumber = desk.n;
                }
            }
        }
        if (body.serviceId) {
            desk.serviceId = body.serviceId;
        }
        if (body.releaseTicket) {
            completeDeskCurrentTicket(db, desk, "served");
        }
        writeDb(db);
        return sendJson(res, 200, { success: true, desk });
    }

    // POST /api/desks
    if (method === "POST" && pathname === "/api/desks") {
        const body = await readJsonBody(req);
        const nextN = db.desks.reduce((m, d) => Math.max(m, d.n), 0) + 1;
        const doc = body.doctorId ? db.doctors.find((d) => d.id === body.doctorId) : null;
        const desk = {
            n: nextN,
            label: String(body.label || ("Salle " + nextN)).trim(),
            doctorId: doc ? doc.id : null,
            agent: doc ? doc.shortName : "—",
            serviceId: doc ? doc.serviceId : (body.serviceId || "A"),
            state: doc ? "on" : "off",
            ticket: null,
            ticketPatient: null,
            calledAt: null
        };
        if (doc) doc.deskNumber = nextN;
        db.desks.push(desk);
        writeDb(db);
        return sendJson(res, 201, { success: true, desk });
    }

    // POST /api/doctors
    if (method === "POST" && pathname === "/api/doctors") {
        const body = await readJsonBody(req);
        const name = String(body.name || "").trim();
        const serviceId = String(body.serviceId || "A").trim().toUpperCase();
        const speciality = String(body.speciality || "Médecin").trim();
        if (!name) {
            return sendJson(res, 400, { success: false, error: "Le nom du médecin est requis." });
        }
        const parts = name.replace(/^Dr\.?\s*/i, "").trim().split(/\s+/);
        const shortName = parts.length > 1 ? `Dr. ${parts[0]} ${parts[1][0]}.` : `Dr. ${parts[0]}`;
        const id = "doc-" + Date.now();
        const deskNumber = body.deskNumber ? Number(body.deskNumber) : null;

        const doctor = {
            id,
            name: name.startsWith("Dr") ? name : "Dr. " + name,
            shortName,
            serviceId,
            deskNumber,
            active: true,
            speciality
        };
        db.doctors.push(doctor);

        if (deskNumber) {
            const desk = db.desks.find((d) => d.n === deskNumber);
            if (desk) {
                desk.doctorId = doctor.id;
                desk.agent = doctor.shortName;
                desk.serviceId = doctor.serviceId;
                if (desk.state === "off") desk.state = "on";
            }
        }

        writeDb(db);
        return sendJson(res, 201, { success: true, doctor });
    }

    // PATCH /api/doctors/:id
    const patchDocMatch = pathname.match(/^\/api\/doctors\/([^/]+)$/);
    if (method === "PATCH" && patchDocMatch) {
        const id = decodeURIComponent(patchDocMatch[1]);
        const body = await readJsonBody(req);
        const doctor = db.doctors.find((d) => d.id === id);
        if (!doctor) {
            return sendJson(res, 404, { success: false, error: "Médecin introuvable." });
        }
        if (typeof body.active === "boolean") doctor.active = body.active;
        if (body.serviceId) doctor.serviceId = body.serviceId;
        if (body.speciality) doctor.speciality = body.speciality;
        writeDb(db);
        return sendJson(res, 200, { success: true, doctor });
    }

    // PATCH /api/settings
    if (method === "PATCH" && pathname === "/api/settings") {
        const body = await readJsonBody(req);
        if (body.clinicName) db.settings.clinicName = String(body.clinicName).trim();
        if (body.location) db.settings.location = String(body.location).trim();
        if (body.openingHours) db.settings.openingHours = String(body.openingHours).trim();
        if (body.avgServiceMinutes) db.settings.avgServiceMinutes = Math.max(1, Number(body.avgServiceMinutes) || 12);
        writeDb(db);
        return sendJson(res, 200, { success: true, settings: db.settings });
    }

    // POST /api/reset
    if (method === "POST" && pathname === "/api/reset") {
        const fresh = createSeedData();
        writeDb(fresh);
        return sendJson(res, 200, { success: true, state: sanitizeState(fresh) });
    }

    return sendJson(res, 404, { success: false, error: "Endpoint API introuvable." });
}

function resolveStaticPath(pathname) {
    const aliases = {
        "/": "/index.html",
        "/index.php": "/index.html",
        "/kiosk": "/index.html",
        "/login": "/views/login.html",
        "/login.html": "/views/login.html",
        "/display": "/views/display.html",
        "/display.html": "/views/display.html",
        "/agent": "/views/agent.html",
        "/admin": "/views/admin.html",
        "/accueil": "/views/accueil.html",
        "/accueil.html": "/views/accueil.html",
        "/visiteur": "/views/visiteur.html",
        "/visiteur.html": "/views/visiteur.html"
    };
    const mapped = aliases[pathname] || pathname;
    const safeRel = path.normalize(mapped).replace(/^(\.\.[/\\])+/, "");
    return path.join(FRONTEND_DIR, safeRel);
}

const server = http.createServer(async (req, res) => {
    try {
        const urlObj = new URL(req.url, `http://${req.headers.host || "localhost"}`);
        if (urlObj.pathname.startsWith("/api/")) {
            await handleApi(req, res, urlObj);
            return;
        }

        const filePath = resolveStaticPath(urlObj.pathname);
        if (filePath !== FRONTEND_DIR && !filePath.startsWith(FRONTEND_DIR + path.sep)) {
            res.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
            return res.end("Accès refusé");
        }

        fs.stat(filePath, (err, stat) => {
            if (err || !stat.isFile()) {
                res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
                return res.end("Page non trouvée : " + urlObj.pathname);
            }
            const ext = path.extname(filePath).toLowerCase();
            res.writeHead(200, {
                "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
                "Cache-Control": "no-cache"
            });
            fs.createReadStream(filePath).pipe(res);
        });
    } catch (err) {
        console.error("Server error:", err);
        sendJson(res, 500, { success: false, error: err.message || "Erreur interne du serveur" });
    }
});

ensureDb();

server.listen(PORT, "127.0.0.1", () => {
    console.log(`Attendo Médical démarré sur http://127.0.0.1:${PORT}`);
    console.log(`- Borne Patient & RDV   : http://127.0.0.1:${PORT}/`);
    console.log(`- Espace Visiteur       : http://127.0.0.1:${PORT}/views/visiteur.html`);
    console.log(`- Agent d'Accueil       : http://127.0.0.1:${PORT}/views/accueil.html`);
    console.log(`- Écran Salle d'Attente : http://127.0.0.1:${PORT}/views/display.html`);
    console.log(`- Espace Médecin        : http://127.0.0.1:${PORT}/views/agent.html`);
    console.log(`- Administration        : http://127.0.0.1:${PORT}/views/admin.html`);
    console.log(`- Connexion             : http://127.0.0.1:${PORT}/views/login.html`);
    console.log(`Astuce VS Code : maintenez Ctrl + Clic sur un lien ci-dessus pour l'ouvrir dans le navigateur.`);
});
