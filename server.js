const express = require('express');
const initSqlJs = require('sql.js');
const session = require('express-session');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = './database.db';

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({
    secret: 'supersecretkey',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

let db;

function saveDb() {
    const data = db.export();
    fs.writeFileSync(DB_FILE, Buffer.from(data));
}

async function initDb() {
    const SQL = await initSqlJs();
    if (fs.existsSync(DB_FILE)) {
        const filebuffer = fs.readFileSync(DB_FILE);
        db = new SQL.Database(filebuffer);
    } else {
        db = new SQL.Database();
    }

    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT,
        role TEXT DEFAULT 'student'
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS events (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT,
        category TEXT,
        date TEXT,
        time TEXT,
        price TEXT,
        image_url TEXT,
        day_num INTEGER,
        month_num INTEGER,
        year_num INTEGER,
        color TEXT DEFAULT 'white',
        description TEXT,
        max_attendees INTEGER DEFAULT 100,
        organizer_id INTEGER
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS registrations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        event_id INTEGER
    )`);

    const stmtOrg = db.prepare("SELECT * FROM users WHERE username = 'admin'");
    stmtOrg.bind([]);
    const orgExists = stmtOrg.step();
    stmtOrg.free();
    if (!orgExists) {
        db.run("INSERT INTO users (username, password, role) VALUES ('admin', 'admin123', 'organizer')");
    }

    saveDb();
}

app.get('/api/events', (req, res) => {
    const { q, category } = req.query;
    const userId = req.session.userId || 0;

    let query = `SELECT e.*, 
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as attendees_count,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.user_id = ?) as is_registered
        FROM events e`;
    let params = [userId];
    let conditions = [];

    if (q) {
        conditions.push('e.title LIKE ?');
        params.push(`%${q}%`);
    }
    if (category) {
        conditions.push('e.category = ?');
        params.push(category);
    }
    if (conditions.length) query += ' WHERE ' + conditions.join(' AND ');
    query += ' ORDER BY e.id DESC';

    const stmt = db.prepare(query);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    res.json(rows);
});

app.get('/api/events/:id', (req, res) => {
    const id = parseInt(req.params.id);
    const userId = req.session.userId || 0;

    const stmt = db.prepare(`SELECT e.*, 
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as attendees_count,
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id AND r.user_id = ?) as is_registered
        FROM events e WHERE e.id = ?`);
    stmt.bind([userId, id]);
    if (!stmt.step()) {
        stmt.free();
        return res.status(404).json({ error: 'мероприятие не найдено' });
    }
    const event = stmt.getAsObject();
    stmt.free();
    res.json(event);
});

app.post('/api/events', (req, res) => {
    if (!req.session.userId || req.session.role !== 'organizer') {
        return res.status(403).json({ error: 'только организаторы могут создавать мероприятия' });
    }

    const { title, category, date, time, price, image_url, day_num, month_num, year_num, color, description, max_attendees } = req.body;

    db.run(
        `INSERT INTO events (title, category, date, time, price, image_url, day_num, month_num, year_num, color, description, max_attendees, organizer_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [title, category, date, time, price, image_url || '', day_num, month_num, year_num, color || 'white', description || '', max_attendees || 100, req.session.userId]
    );

    const id = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
    saveDb();
    res.json({ id, success: true });
});

app.delete('/api/events/:id', (req, res) => {
    if (!req.session.userId || req.session.role !== 'organizer') {
        return res.status(403).json({ error: 'только организаторы могут удалять мероприятия' });
    }

    const id = parseInt(req.params.id);

    const stmtCheck = db.prepare('SELECT organizer_id FROM events WHERE id = ?');
    stmtCheck.bind([id]);
    if (!stmtCheck.step()) {
        stmtCheck.free();
        return res.status(404).json({ error: 'мероприятие не найдено' });
    }
    const event = stmtCheck.getAsObject();
    stmtCheck.free();

    if (event.organizer_id !== req.session.userId) {
        return res.status(403).json({ error: 'вы можете удалять только свои мероприятия' });
    }

    db.run('DELETE FROM registrations WHERE event_id = ?', [id]);
    db.run('DELETE FROM events WHERE id = ?', [id]);
    saveDb();
    res.json({ success: true });
});

app.post('/api/register-event/:id', (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'войдите в аккаунт' });
    }

    const eventId = parseInt(req.params.id);
    const userId = req.session.userId;

    const stmt = db.prepare('SELECT * FROM registrations WHERE user_id = ? AND event_id = ?');
    stmt.bind([userId, eventId]);
    if (stmt.step()) {
        stmt.free();
        return res.status(400).json({ error: 'вы уже записаны на это мероприятие' });
    }
    stmt.free();

    const stmtCount = db.prepare('SELECT COUNT(*) as count FROM registrations WHERE event_id = ?');
    stmtCount.bind([eventId]);
    stmtCount.step();
    const count = stmtCount.getAsObject().count;
    stmtCount.free();

    const stmtMax = db.prepare('SELECT max_attendees FROM events WHERE id = ?');
    stmtMax.bind([eventId]);
    stmtMax.step();
    const max = stmtMax.getAsObject().max_attendees;
    stmtMax.free();

    if (count >= max) {
        return res.status(400).json({ error: 'мест больше нет' });
    }

    db.run('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)', [userId, eventId]);
    saveDb();
    res.json({ success: true });
});

app.delete('/api/register-event/:id', (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: 'войдите в аккаунт' });
    }

    const eventId = parseInt(req.params.id);
    const userId = req.session.userId;

    const stmt = db.prepare('SELECT * FROM registrations WHERE user_id = ? AND event_id = ?');
    stmt.bind([userId, eventId]);
    if (!stmt.step()) {
        stmt.free();
        return res.status(400).json({ error: 'вы не записаны на это мероприятие' });
    }
    stmt.free();

    db.run('DELETE FROM registrations WHERE user_id = ? AND event_id = ?', [userId, eventId]);
    saveDb();
    res.json({ success: true });
});

app.get('/api/my-registrations', (req, res) => {
    if (!req.session.userId) return res.status(401).json({ error: 'войдите в аккаунт' });

    const stmt = db.prepare(`
        SELECT e.*, 
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as attendees_count
        FROM events e
        JOIN registrations r ON r.event_id = e.id
        WHERE r.user_id = ?
    `);
    stmt.bind([req.session.userId]);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    res.json(rows);
});

app.post('/api/register', (req, res) => {
    const { username, password } = req.body;

    let stmt = db.prepare('SELECT * FROM users WHERE username = ?');
    stmt.bind([username]);
    const exists = stmt.step();
    stmt.free();
    if (exists) return res.status(400).json({ error: 'пользователь уже существует' });

    const role = 'student';
    db.run('INSERT INTO users (username, password, role) VALUES (?, ?, ?)',
        [username, password, role]);

    const id = db.exec('SELECT last_insert_rowid() as id')[0].values[0][0];
    req.session.userId = id;
    req.session.username = username;
    req.session.role = role;
    saveDb();
    res.json({ success: true, role });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;

    const stmt = db.prepare('SELECT * FROM users WHERE username = ? AND password = ?');
    stmt.bind([username, password]);
    if (!stmt.step()) {
        stmt.free();
        return res.status(400).json({ error: 'неверный логин или пароль' });
    }
    const user = stmt.getAsObject();
    stmt.free();

    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.role = user.role;
    res.json({ success: true, role: user.role });
});

app.post('/api/logout', (req, res) => {
    req.session.destroy();
    res.json({ success: true });
});

app.get('/api/me', (req, res) => {
    if (req.session.userId) {
        res.json({ loggedIn: true, username: req.session.username, role: req.session.role });
    } else {
        res.json({ loggedIn: false });
    }
});

app.get('/api/organizer/stats', (req, res) => {
    if (!req.session.userId || req.session.role !== 'organizer') {
        return res.status(403).json({ error: 'доступ запрещен' });
    }
    const stmt = db.prepare(`
        SELECT e.*, 
        (SELECT COUNT(*) FROM registrations r WHERE r.event_id = e.id) as attendees_count
        FROM events e
        WHERE e.organizer_id = ?
    `);
    stmt.bind([req.session.userId]);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();

    const totalAttendees = rows.reduce((sum, e) => sum + (e.attendees_count || 0), 0);
    res.json({ events: rows, totalEvents: rows.length, totalAttendees });
});

app.get('/', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.get('/catalog', (req, res) => res.sendFile(path.join(__dirname, 'public', 'catalog.html')));
app.get('/organizer', (req, res) => res.sendFile(path.join(__dirname, 'public', 'organizer.html')));
app.get('/login', (req, res) => res.sendFile(path.join(__dirname, 'public', 'login.html')));
app.get('/register', (req, res) => res.sendFile(path.join(__dirname, 'public', 'register.html')));
app.get('/admin', (req, res) => res.sendFile(path.join(__dirname, 'public', 'admin.html')));
app.get('/profile', (req, res) => res.sendFile(path.join(__dirname, 'public', 'profile.html')));
app.get('/event/:id', (req, res) => res.sendFile(path.join(__dirname, 'public', 'event.html')));

initDb().then(() => {
    app.listen(PORT, () => {
        console.log(`сервер запущен: http://localhost:${PORT}`);
    });
});