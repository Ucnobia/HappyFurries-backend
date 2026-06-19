const express = require("express");
const cors = require("cors");
const Database = require("better-sqlite3");
const path = require("path");

const app = express();
const PORT = 3000;

// DB_PATH apunta al fichero happyfurries.db en la misma carpeta.
// SQLite gestiona la persistencia de forma más robusta que JSON.
const DB_PATH = path.join(__dirname, "happyfurries.db");

// Middleware
app.use(cors());
app.use(express.json());

// LOGGER — registra método, ruta y fecha/hora de cada petición
function requestLogger(req, res, next) {
    const timestamp = new Date().toLocaleString("es-ES");
    console.log(`[${timestamp}] ${req.method} ${req.url}`);
    next();
}

app.use(requestLogger);

// BASE DE DATOS — conexión y creación de tablas al arrancar.
// CREATE TABLE IF NOT EXISTS garantiza que solo se crean una vez.
const db = new Database(DB_PATH);

db.exec(`
    CREATE TABLE IF NOT EXISTS pets (
        id              INTEGER PRIMARY KEY AUTOINCREMENT,
        name            TEXT    NOT NULL,
        species         TEXT    NOT NULL,
        breed           TEXT,
        colorHex        TEXT    DEFAULT '#4CAF50',
        weightKg        REAL    DEFAULT 0,
        foodBrand       TEXT,
        foodBagWeightKg REAL,
        dailyFoodGrams  INTEGER,
        notes           TEXT
    );

    CREATE TABLE IF NOT EXISTS events (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        petId       INTEGER NOT NULL,
        title       TEXT    NOT NULL,
        date        TEXT    NOT NULL,
        time        TEXT    NOT NULL,
        description TEXT,
        FOREIGN KEY (petId) REFERENCES pets(id)
    );
`);


// VALIDACIONES

function isValidDate(date) {
    return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

function isValidTime(time) {
    return /^\d{2}:\d{2}$/.test(time);
}

function validateRequired(fields) {
    return Object.entries(fields)
        .filter(([_, value]) => !value)
        .map(([key]) => key);
}


// RUTAS DE MASCOTAS


// GET /pets — Devuelve todas las mascotas, filtro opcional por nombre
app.get("/pets", (req, res) => {
    const { search } = req.query;

    let query = "SELECT * FROM pets WHERE 1=1";
    const params = [];

    // Filtro por nombre
    if (search) { query += " AND name LIKE ?"; params.push(`%${search}%`); }

    const pets = db.prepare(query).all(...params);
    res.json(pets);
});

// GET /pets/:id — Devuelve una mascota por ID
app.get("/pets/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(id);
    if (!pet) return res.status(404).json({ error: "Pet not found" });
    res.json(pet);
});

// POST /pets — Crea una nueva mascota
// Obligatorios: name, species
app.post("/pets", (req, res) => {
    const { name, species, breed, colorHex,
        weightKg, foodBrand, foodBagWeightKg, dailyFoodGrams, notes
    } = req.body;

    if (!name || !species) {
        return res.status(400).json({ error: "name and species are required" });
    }

    const result = db.prepare(`
        INSERT INTO pets (name, species, breed, colorHex, weightKg, foodBrand, foodBagWeightKg, dailyFoodGrams, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        name,
        species,
        breed           ?? null,
        colorHex        ?? "#4CAF50",
        weightKg        ?? 0,
        foodBrand       ?? null,
        foodBagWeightKg ?? null,
        dailyFoodGrams  ?? null,
        notes           ?? null
    );

    const newPet = db.prepare("SELECT * FROM pets WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json(newPet);
});

// PUT /pets/:id — Actualiza una mascota
app.put("/pets/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(id);
    if (!pet) return res.status(404).json({ error: "Pet not found" });

    const { name, species, breed, colorHex,
        weightKg, foodBrand, foodBagWeightKg, dailyFoodGrams, notes
    } = req.body;

    db.prepare(`
        UPDATE pets SET
            name            = ?,
            species         = ?,
            breed           = ?,
            colorHex        = ?,
            weightKg        = ?,
            foodBrand       = ?,
            foodBagWeightKg = ?,
            dailyFoodGrams  = ?,
            notes           = ?
        WHERE id = ?
    `).run(
        name            ?? pet.name,
        species         ?? pet.species,
        breed           ?? pet.breed,
        colorHex        ?? pet.colorHex,
        weightKg        ?? pet.weightKg,
        foodBrand       ?? pet.foodBrand,
        foodBagWeightKg ?? pet.foodBagWeightKg,
        dailyFoodGrams  ?? pet.dailyFoodGrams,
        notes           ?? pet.notes,
        id
    );

    const updated = db.prepare("SELECT * FROM pets WHERE id = ?").get(id);
    res.json(updated);
});


// RUTAS DE EVENTOS


// GET /events — Devuelve eventos con filtros opcionales:
//   Todos los filtros son combinables
app.get("/events", (req, res) => {
    const { petId, date, dateFrom, dateTo, search } = req.query;

    let query = "SELECT * FROM events WHERE 1=1";
    const params = [];

    // Filtro por mascota
    if (petId)    { query += " AND petId = ?";    params.push(parseInt(petId, 10)); }
    // Filtro por día exacto
    if (date)     { query += " AND date = ?";      params.push(date); }
    // Filtro por rango de fechas
    if (dateFrom) { query += " AND date >= ?";     params.push(dateFrom); }
    if (dateTo)   { query += " AND date <= ?";     params.push(dateTo); }
    // Filtro por título
    if (search)   { query += " AND title LIKE ?";  params.push(`%${search}%`); }

    query += " ORDER BY date, time";

    const events = db.prepare(query).all(...params);
    res.json(events);
});

// POST /events — Crea un nuevo evento
// Obligatorios: petId, title, date, time
app.post("/events", (req, res) => {
    const { petId, title, date, time, description } = req.body;

    const missing = validateRequired({ petId, title, date, time });
    if (missing.length > 0) {
        return res.status(400).json({ error: `Missing required fields: ${missing.join(", ")}` });
    }

    if (!isValidDate(date)) {
        return res.status(400).json({ error: "Invalid date format, use YYYY-MM-DD" });
    }
    if (!isValidTime(time)) {
        return res.status(400).json({ error: "Invalid time format, use HH:mm" });
    }

    const pet = db.prepare("SELECT * FROM pets WHERE id = ?").get(parseInt(petId, 10));
    if (!pet) return res.status(404).json({ error: "Pet not found" });

    const result = db.prepare(`
        INSERT INTO events (petId, title, date, time, description)
        VALUES (?, ?, ?, ?, ?)
    `).run(parseInt(petId, 10), title, date, time, description ?? null);

    const newEvent = db.prepare("SELECT * FROM events WHERE id = ?").get(result.lastInsertRowid);
    res.status(201).json(newEvent);
});

// PUT /events/:id — Actualiza un evento existente
app.put("/events/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const event = db.prepare("SELECT * FROM events WHERE id = ?").get(id);
    if (!event) return res.status(404).json({ error: "Event not found" });

    const { title, date, time, description, petId } = req.body;

    const missing = validateRequired({ title, date, time });
    if (missing.length > 0) {
        return res.status(400).json({ error: `Missing required fields: ${missing.join(", ")}` });
    }

    if (!isValidDate(date)) {
        return res.status(400).json({ error: "Invalid date format, use YYYY-MM-DD" });
    }
    if (!isValidTime(time)) {
        return res.status(400).json({ error: "Invalid time format, use HH:mm" });
    }

    db.prepare(`
        UPDATE events SET title = ?, date = ?, time = ?, description = ?, petId = ?
        WHERE id = ?
    `).run(title, date, time, description ?? null, petId ?? event.petId, id);

    const updated = db.prepare("SELECT * FROM events WHERE id = ?").get(id);
    res.json(updated);
});

// DELETE /events/:id — Elimina un evento
app.delete("/events/:id", (req, res) => {
    const id = parseInt(req.params.id, 10);
    const event = db.prepare("SELECT * FROM events WHERE id = ?").get(id);
    if (!event) return res.status(404).json({ error: "Event not found" });

    db.prepare("DELETE FROM events WHERE id = ?").run(id);
    res.json({ message: "Event deleted successfully", event });
});


// RUTAS DE ESTADÍSTICAS


// GET /stats/totalPets — Total de mascotas registradas
app.get("/stats/totalPets", (req, res) => {
    const result = db.prepare("SELECT COUNT(*) as total FROM pets").get();
    res.json({ totalPets: result.total });
});

// GET /stats/totalEvents — Total de eventos creados
app.get("/stats/totalEvents", (req, res) => {
    const result = db.prepare("SELECT COUNT(*) as total FROM events").get();
    res.json({ totalEvents: result.total });
});

// GET /stats/upcomingEvents — Eventos con fecha >= hoy
app.get("/stats/upcomingEvents", (req, res) => {
    const events = db.prepare(
        "SELECT * FROM events WHERE date >= date('now') ORDER BY date, time"
    ).all();
    res.json(events);
});


// RUTA DE PRUEBA

app.get("/", (req, res) => {
    res.send("HappyFurries backend is running");
});


// MANEJO DE ERRORES — captura errores no controlados en las rutas
function errorHandler(err, req, res, next) {
    console.error("Unhandled error:", err.message);
    res.status(500).json({ error: "Internal server error" });
}

app.use(errorHandler);


// ARRANCAR SERVIDOR
// Desde el emulador Android accede con: http://10.0.2.2:3000

app.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});