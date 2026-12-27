const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const DATA_DIR = path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "database.json");

function hashPassword(password) {
    return crypto.createHash("sha256").update("attendo-salt:" + password).digest("hex");
}

function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
}

function createSeedData() {
    const now = Date.now();
    const min = 60000;
    const today = todayISO();

    return {
        settings: {
            clinicName: "Cabinet Médical Attendo",
            location: "Clinique Guéliz",
            avgServiceMinutes: 12,
            openingHours: "08:00 - 18:00"
        },
        services: [
            { id: "G", name: "File Générale", color: "#5B47F5", description: "Accueil commun — premier médecin ou salle disponible" },
            { id: "A", name: "Médecine Générale", color: "#4F46E5", description: "Consultations générales, bilans, renouvellements" },
            { id: "B", name: "Pédiatrie", color: "#1F9D6B", description: "Suivi pédiatrique, vaccinations, urgences enfant" },
            { id: "C", name: "Cardiologie", color: "#E09A2B", description: "ECG, tension artérielle, suivi cardiaque" },
            { id: "D", name: "Soins & Prélèvements", color: "#E5484D", description: "Pansements, injections, bilans sanguins" }
        ],
        doctors: [
            { id: "doc-1", name: "Dr. Salma Benali", shortName: "Dr. Salma B.", serviceId: "A", deskNumber: 1, active: true, speciality: "Médecin généraliste" },
            { id: "doc-2", name: "Dr. Youssef El Amrani", shortName: "Dr. Youssef E.", serviceId: "C", deskNumber: 2, active: true, speciality: "Cardiologue" },
            { id: "doc-3", name: "Dr. Hind Mansouri", shortName: "Dr. Hind M.", serviceId: "B", deskNumber: 3, active: true, speciality: "Pédiatre" },
            { id: "doc-4", name: "Dr. Karim Alami", shortName: "Dr. Karim A.", serviceId: "D", deskNumber: 4, active: true, speciality: "Médecin & Soins" }
        ],
        users: [
            { id: "u-admin", username: "admin", passwordHash: hashPassword("admin123"), role: "admin", name: "Administrateur", initials: "AD", doctorId: null },
            { id: "u-salma", username: "dr.salma", passwordHash: hashPassword("doc123"), role: "agent", name: "Dr. Salma Benali", initials: "SB", doctorId: "doc-1" },
            { id: "u-youssef", username: "dr.youssef", passwordHash: hashPassword("doc123"), role: "agent", name: "Dr. Youssef El Amrani", initials: "YE", doctorId: "doc-2" },
            { id: "u-hind", username: "dr.hind", passwordHash: hashPassword("doc123"), role: "agent", name: "Dr. Hind Mansouri", initials: "HM", doctorId: "doc-3" },
            { id: "u-karim", username: "dr.karim", passwordHash: hashPassword("doc123"), role: "agent", name: "Dr. Karim Alami", initials: "KA", doctorId: "doc-4" },
            { id: "u-accueil", username: "accueil", passwordHash: hashPassword("accueil123"), role: "reception", name: "Agent d'Accueil", initials: "AC", doctorId: null },
            { id: "u-visiteur", username: "visiteur", passwordHash: hashPassword("visiteur123"), role: "visiteur", name: "Visiteur", initials: "VS", doctorId: null }
        ],
        desks: [
            { n: 1, label: "Salle 1", doctorId: "doc-1", agent: "Dr. Salma B.", serviceId: "A", state: "on", ticket: "A042", ticketPatient: "Rachid T.", calledAt: now - 4 * min },
            { n: 2, label: "Salle 2", doctorId: "doc-2", agent: "Dr. Youssef E.", serviceId: "C", state: "on", ticket: "C008", ticketPatient: "Khadija M.", calledAt: now - 7 * min },
            { n: 3, label: "Salle 3", doctorId: "doc-3", agent: "Dr. Hind M.", serviceId: "B", state: "pause", ticket: null, ticketPatient: null, calledAt: null },
            { n: 4, label: "Salle 4", doctorId: "doc-4", agent: "Dr. Karim A.", serviceId: "D", state: "on", ticket: "D004", ticketPatient: "Samira L.", calledAt: now - 2 * min },
            { n: 5, label: "Salle 5", doctorId: null, agent: "—", serviceId: "A", state: "off", ticket: null, ticketPatient: null, calledAt: null }
        ],
        seq: { G: 0, A: 46, B: 20, C: 10, D: 5, rdv: 105 },
        tickets: [
            {
                id: "A043", svc: "A", patientName: "Amine Rahmani", phone: "0661-234510",
                motif: "Fièvre et consultation générale", priority: "prioritaire",
                doctorId: "doc-1", reservationCode: "RDV-101", status: "waiting",
                createdAt: now - 18 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "B018", svc: "B", patientName: "Yasmine Kabbaj (Enfant)", phone: "0662-881234",
                motif: "Contrôle pédiatrique & vaccin", priority: "normal",
                doctorId: "doc-3", reservationCode: "RDV-102", status: "waiting",
                createdAt: now - 14 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "A044", svc: "A", patientName: "Omar Tazi", phone: "0663-449012",
                motif: "Renouvellement ordonnance", priority: "normal",
                doctorId: "doc-1", reservationCode: null, status: "waiting",
                createdAt: now - 11 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "C009", svc: "C", patientName: "Zineb Lahlou", phone: "0664-775521",
                motif: "Bilan tension et ECG", priority: "prioritaire",
                doctorId: "doc-2", reservationCode: "RDV-103", status: "waiting",
                createdAt: now - 9 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "D005", svc: "D", patientName: "Reda Mansour", phone: "0665-330099",
                motif: "Prise de sang à jeun", priority: "normal",
                doctorId: "doc-4", reservationCode: null, status: "waiting",
                createdAt: now - 7 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "A045", svc: "A", patientName: "Imane Sefrioui", phone: "0666-912045",
                motif: "Douleurs articulaires", priority: "normal",
                doctorId: null, reservationCode: null, status: "waiting",
                createdAt: now - 5 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "B019", svc: "B", patientName: "Hamza Berrada (Enfant)", phone: "0667-102938",
                motif: "Toux persistante", priority: "urgent",
                doctorId: "doc-3", reservationCode: null, status: "waiting",
                createdAt: now - 3 * min, calledAt: null, servedAt: null, deskNumber: null
            },
            {
                id: "A046", svc: "A", patientName: "Salwa Darif", phone: "0668-554433",
                motif: "Certificat médical", priority: "normal",
                doctorId: null, reservationCode: null, status: "waiting",
                createdAt: now - 1 * min, calledAt: null, servedAt: null, deskNumber: null
            }
        ],
        reservations: [
            {
                id: "r-101", code: "RDV-101", patientName: "Amine Rahmani", phone: "0661-234510",
                serviceId: "A", doctorId: "doc-1", date: today, timeSlot: "10:30",
                motif: "Fièvre et consultation générale", priority: "prioritaire",
                status: "checked_in", ticketId: "A043", createdAt: now - 120 * min
            },
            {
                id: "r-102", code: "RDV-102", patientName: "Yasmine Kabbaj (Enfant)", phone: "0662-881234",
                serviceId: "B", doctorId: "doc-3", date: today, timeSlot: "11:00",
                motif: "Contrôle pédiatrique & vaccin", priority: "normal",
                status: "checked_in", ticketId: "B018", createdAt: now - 95 * min
            },
            {
                id: "r-103", code: "RDV-103", patientName: "Zineb Lahlou", phone: "0664-775521",
                serviceId: "C", doctorId: "doc-2", date: today, timeSlot: "11:30",
                motif: "Bilan tension et ECG", priority: "prioritaire",
                status: "checked_in", ticketId: "C009", createdAt: now - 80 * min
            },
            {
                id: "r-104", code: "RDV-104", patientName: "Nadia Kadiri", phone: "0669-221144",
                serviceId: "A", doctorId: "doc-1", date: today, timeSlot: "14:00",
                motif: "Suivi diabète", priority: "normal",
                status: "confirmed", ticketId: null, createdAt: now - 60 * min
            },
            {
                id: "r-105", code: "RDV-105", patientName: "Leila Hassani", phone: "0670-998877",
                serviceId: "C", doctorId: "doc-2", date: today, timeSlot: "14:30",
                motif: "Consultation cardiologie annuelle", priority: "normal",
                status: "confirmed", ticketId: null, createdAt: now - 45 * min
            }
        ],
        history: [
            { id: "A041", svc: "A", patientName: "Mohamed Fassi", deskNumber: 1, doctorName: "Dr. Salma B.", status: "served", servedAt: now - 15 * min, waitMinutes: 8, serviceMinutes: 11 },
            { id: "C007", svc: "C", patientName: "Fatima Zohra", deskNumber: 2, doctorName: "Dr. Youssef E.", status: "served", servedAt: now - 22 * min, waitMinutes: 12, serviceMinutes: 15 },
            { id: "D003", svc: "D", patientName: "Mehdi Chraibi", deskNumber: 4, doctorName: "Dr. Karim A.", status: "served", servedAt: now - 30 * min, waitMinutes: 5, serviceMinutes: 7 }
        ],
        lastAnnouncement: {
            ticket: "A042",
            patientName: "Rachid T.",
            deskNumber: 1,
            deskLabel: "Salle 1",
            doctorName: "Dr. Salma B.",
            serviceId: "A",
            timestamp: now - 4 * min
        },
        stats: {
            servedToday: 42,
            absentToday: 2,
            totalServiceMinutes: 504,
            hourly: [
                ["8h", 4],
                ["9h", 8],
                ["10h", 11],
                ["11h", 9],
                ["12h", 4],
                ["13h", 2],
                ["14h", 3],
                ["15h", 1],
                ["16h", 0]
            ],
            trend: [9, 11, 10, 13, 12, 11]
        }
    };
}

function ensureDb() {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DB_PATH)) {
        const seed = createSeedData();
        writeDb(seed);
        return seed;
    }
    try {
        const raw = fs.readFileSync(DB_PATH, "utf8");
        const parsed = JSON.parse(raw);
        let changed = false;
        if (Array.isArray(parsed.services) && !parsed.services.some((s) => s.id === "G")) {
            parsed.services.unshift({
                id: "G",
                name: "File Générale",
                color: "#5B47F5",
                description: "Accueil commun — premier médecin ou salle disponible"
            });
            parsed.seq = parsed.seq || {};
            if (typeof parsed.seq.G !== "number") parsed.seq.G = 0;
            changed = true;
        }
        if (Array.isArray(parsed.users)) {
            if (!parsed.users.some((u) => u.username === "accueil")) {
                parsed.users.push({ id: "u-accueil", username: "accueil", passwordHash: hashPassword("accueil123"), role: "reception", name: "Agent d'Accueil", initials: "AC", doctorId: null });
                changed = true;
            }
            if (!parsed.users.some((u) => u.username === "visiteur")) {
                parsed.users.push({ id: "u-visiteur", username: "visiteur", passwordHash: hashPassword("visiteur123"), role: "visiteur", name: "Visiteur", initials: "VS", doctorId: null });
                changed = true;
            }
        }
        if (changed) writeDb(parsed);
        return parsed;
    } catch (err) {
        const seed = createSeedData();
        writeDb(seed);
        return seed;
    }
}

function writeDb(data) {
    if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpPath = DB_PATH + ".tmp";
    fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
    fs.renameSync(tmpPath, DB_PATH);
}

function pad3(n) {
    return String(n).padStart(3, "0");
}

function generateTicketId(db, serviceId) {
    if (!db.seq[serviceId]) db.seq[serviceId] = 0;
    db.seq[serviceId] += 1;
    return serviceId + pad3(db.seq[serviceId]);
}

function generateRdvCode(db) {
    if (!db.seq.rdv) db.seq.rdv = 100;
    db.seq.rdv += 1;
    return "RDV-" + db.seq.rdv;
}

module.exports = {
    ensureDb,
    writeDb,
    createSeedData,
    hashPassword,
    generateTicketId,
    generateRdvCode,
    todayISO
};
