const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = 3000;

// Ruta al archivo db.json
const DB_PATH = path.join(__dirname, "db.json");

// Middleware
app.use(cors());
app.use(express.json());

// -------------------- Helpers --------------------

function readDB() {
    const raw = fs.readFileSync(DB_PATH, "utf8");
    return JSON.parse(raw);
}

function writeDB(data) {
    fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2), "utf8");
}

// Token súper simple (solo para FP)
function generateToken(userId) {
    return `fake-token-${userId}-${Date.now()}`;
}

// Middleware de autenticación simple
function authMiddleware(req, res, next) {
    const authHeader = req.headers["authorization"];
    if (!authHeader) {
        return res.status(401).json({ error: "No token provided" });
    }

    const parts = authHeader.split(" ");
    if (parts.length !== 2 || parts[0] !== "Bearer") {
        return res.status(401).json({ error: "Invalid token format" });
    }

    const token = parts[1];
    if (!token.startsWith("fake-token-")) {
        return res.status(401).json({ error: "Invalid token" });
    }

    next();
}

// -------------------- Rutas de autenticación --------------------

app.post("/login", (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
        return res
            .status(400)
            .json({ error: "Email y password son obligatorios" });
    }

    const db = readDB();
    const user = db.users.find(
        (u) => u.email === email && u.password === password
    );

    if (!user) {
        return res.status(401).json({ error: "Credenciales inválidas" });
    }

    const token = generateToken(user.id);

    return res.json({
        message: "Login correcto",
        token,
        user: {
            id: user.id,
            email: user.email,
        },
    });
});

// -------------------- Rutas de mascotas (pets) --------------------

app.get("/pets", authMiddleware, (req, res) => {
    const db = readDB();
    res.json(db.pets);
});

app.get("/pets/:id", authMiddleware, (req, res) => {
    const db = readDB();
    const id = parseInt(req.params.id, 10);
    const pet = db.pets.find((p) => p.id === id);

    if (!pet) {
        return res.status(404).json({ error: "Mascota no encontrada" });
    }

    res.json(pet);
});

app.post("/pets", authMiddleware, (req, res) => {
    const { name, type, age, ownerName } = req.body;

    if (!name || !type) {
        return res
            .status(400)
            .json({ error: "name y type son obligatorios" });
    }

    const db = readDB();
    const newId =
        db.pets.length > 0 ? Math.max(...db.pets.map((p) => p.id)) + 1 : 1;

    const newPet = {
        id: newId,
        name,
        type,
        age: age ?? null,
        ownerName: ownerName ?? null,
    };

    db.pets.push(newPet);
    writeDB(db);

    res.status(201).json(newPet);
});

app.put("/pets/:id", authMiddleware, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const { name, type, age, ownerName } = req.body;

    const db = readDB();
    const index = db.pets.findIndex((p) => p.id === id);

    if (index === -1) {
        return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const pet = db.pets[index];

    db.pets[index] = {
        ...pet,
        name: name ?? pet.name,
        type: type ?? pet.type,
        age: age ?? pet.age,
        ownerName: ownerName ?? pet.ownerName,
    };

    writeDB(db);

    res.json(db.pets[index]);
});

app.delete("/pets/:id", authMiddleware, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const db = readDB();
    const index = db.pets.findIndex((p) => p.id === id);

    if (index === -1) {
        return res.status(404).json({ error: "Mascota no encontrada" });
    }

    const deleted = db.pets.splice(index, 1)[0];
    writeDB(db);

    res.json({ message: "Mascota eliminada", pet: deleted });
});

// -------------------- Rutas de eventos --------------------

app.get("/events", authMiddleware, (req, res) => {
    const db = readDB();
    res.json(db.events);
});

app.post("/events", authMiddleware, (req, res) => {
    const { title, date, description, petId } = req.body;

    if (!title || !date) {
        return res
            .status(400)
            .json({ error: "title y date son obligatorios" });
    }

    const db = readDB();
    const newId =
        db.events.length > 0 ? Math.max(...db.events.map((e) => e.id)) + 1 : 1;

    const newEvent = {
        id: newId,
        title,
        date,
        description: description ?? null,
        petId: petId ?? null,
    };

    db.events.push(newEvent);
    writeDB(db);

    res.status(201).json(newEvent);
});

app.delete("/events/:id", authMiddleware, (req, res) => {
    const id = parseInt(req.params.id, 10);
    const db = readDB();
    const index = db.events.findIndex((e) => e.id === id);

    if (index === -1) {
        return res.status(404).json({ error: "Evento no encontrado" });
    }

    const deleted = db.events.splice(index, 1)[0];
    writeDB(db);

    res.json({ message: "Evento eliminado", event: deleted });
});

// -------------------- Ruta de prueba --------------------

app.get("/", (req, res) => {
    res.send("HappyFurries backend is running 🐾");
});

// -------------------- Arrancar servidor --------------------

app.listen(PORT, () => {
    console.log(`Servidor escuchando en http://localhost:${PORT}`);
});
