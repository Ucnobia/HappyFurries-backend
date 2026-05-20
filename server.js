const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;


// DB_PATH apunta al fichero db.json que está en la misma carpeta.
// Ahí se guardan mascotas y eventos.

const DB_PATH = path.join(__dirname, "db.json");


// Middleware: se ejecuta en todas las peticiones.
//   cors()         → permite que la app Android nos llame
//   express.json() → permite leer el cuerpo JSON de las peticiones

app.use(cors());
app.use(express.json());


// HELPERS


function readDB() {
    const raw = fs.readFileSync(
        DB_PATH, "utf8");
    return JSON.parse(raw);
}

function writeDB(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(
        data, null, 2), "utf8");
}


// RUTAS DE MASCOTAS


// GET /pets — Devuelve todas las mascotas
app.get("/pets", (req,
                  res) => {
    const db = readDB();
    res.json(db.pets);
});

// GET /pets/:id — Devuelve una mascota por ID
app.get("/pets/:id", (req,
                      res) => {
    const db = readDB();
    const id = parseInt(req.params.id, 10);
    const pet = db.pets.find(p => p.id === id);
    if (!pet) return res.status(404).json({ error: "Mascota no encontrada" });
    res.json(pet);
});

// POST /pets — Crea una nueva mascota
// Obligatorios: name, species
app.post("/pets", (req,
                   res) => {
    const { name, species, breed, colorHex,
            weightKg, foodBrand, foodBagWeightKg, dailyFoodGrams, notes
    } = req.body;

    if (!name || !species) {
        return res.status(400).json({
            error: "name y species son obligatorios" });
    }

    const db = readDB();
    const newId = db.pets.length > 0 ? Math.max(
        ...db.pets.map(p => p.id)) + 1 : 1;

    const newPet = {
        id: newId,
        name,
        species,
        breed:           breed           ?? null,
        colorHex:        colorHex        ?? "#4CAF50",
        weightKg:        weightKg        ?? 0,
        foodBrand:       foodBrand       ?? null,
        foodBagWeightKg: foodBagWeightKg ?? null,
        dailyFoodGrams:  dailyFoodGrams  ?? null,
        notes:           notes           ?? null
    };

    db.pets.push(newPet);
    writeDB(db);
    res.status(201).json(newPet);
});

// PUT /pets/:id — Actualiza una mascota

app.put("/pets/:id", (req,
                      res) => {
    const id = parseInt(req.params.id, 10);
    const db = readDB();
    const index = db.pets.findIndex(p => p.id === id);
    if (index === -1) return res.status(404).json({
        error: "Mascota no encontrada" });

    db.pets[index] = { ...db.pets[index], ...req.body, id };
    writeDB(db);
    res.json(db.pets[index]);
});


// RUTAS DE EVENTOS


// GET /events — Devuelve eventos, con filtros opcionales:
//   ?petId=1                   → solo de esa mascota
//   ?date=2026-05-20           → solo de ese día
//   ?petId=1&date=2026-05-20   → combinado
app.get("/events", (req,
                    res) => {
    const db = readDB();
    const { petId, date } = req.query;

    let events = db.events;
    if (petId) events = events.filter(e => e.petId === parseInt(petId, 10));
    if (date)  events = events.filter(e => e.date === date);

    events.sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        return d !== 0 ? d : a.time.localeCompare(b.time);
    });

    res.json(events);
});

// POST /events — Crea un nuevo evento
// Obligatorios: petId, title, date, time
app.post("/events", (req,
                     res) => {
    const { petId, title, date, time, description } = req.body;

    if (!petId || !title || !date || !time) {
        return res.status(400).json({
            error: "petId, title, date y time son obligatorios" });
    }

    const db = readDB();
    const pet = db.pets.find(p => p.id === parseInt(petId, 10));
    if (!pet) return res.status(404).json({
        error: "La mascota no existe" });

    const newId = db.events.length > 0 ?
        Math.max(...db.events.map(e => e.id)) + 1 : 1;

    const newEvent = {
        id: newId,
        petId: parseInt(petId, 10),
        title,
        date,
        time,
        description: description ?? null
    };

    db.events.push(newEvent);
    writeDB(db);
    res.status(201).json(newEvent);
});

// DELETE /events/:id — Elimina un evento
app.delete("/events/:id", (req,
                           res) => {
    const id = parseInt(req.params.id, 10);
    const db = readDB();
    const index = db.events.findIndex(e => e.id === id);
    if (index === -1) return res.status(404).json({
        error: "Evento no encontrado" });

    const deleted = db.events.splice(index, 1)[0];
    writeDB(db);
    res.json({ message: "Evento eliminado", event: deleted });
});


// RUTA DE PRUEBA

app.get("/", (req, res) => {
    res.send("HappyFurries backend is running ");
});
 

// ARRANCAR EL SERVIDOR

// Desde el emulador Android accede con: http://10.0.2.2:3000

app.listen(PORT, () => {
    console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
