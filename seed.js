const initSqlJs = require('sql.js');
const fs = require('fs');

const DB_FILE = './database.db';

const events = [
    { title: 'Олимпиада "ХакИТ"', category: 'Хакатон', date: '05.12.2026', day: 5, month: 12, year: 2026, time: '10:00', price: 'Бесплатно', color: 'green', max: 100, desc: 'олимпиада по программированию и информационным технологиям для студентов тпу.', img: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=600&h=300&fit=crop' },
    { title: 'Посвящение первокурсников', category: 'Фестиваль', date: '03.12.2026', day: 3, month: 12, year: 2026, time: '18:00', price: 'Бесплатно', color: 'green', max: 500, desc: 'торжественное посвящение первокурсников всех школ тпу.', img: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=600&h=300&fit=crop' },
    { title: 'День программиста', category: 'Мастер-класс', date: '12.09.2026', day: 12, month: 9, year: 2026, time: '14:00', price: 'Бесплатно', color: 'green', max: 200, desc: 'праздник для разработчиков ишитр: лекции, воркшопы, нетворкинг.', img: 'https://images.unsplash.com/photo-1461749280684-dccba630e2f6?w=600&h=300&fit=crop' },
    { title: 'Киберспортивный турнир по CS2', category: 'Киберспорт', date: '04.10.2026', day: 4, month: 10, year: 2026, time: '15:00', price: 'Бесплатно', color: 'green', max: 160, desc: 'групповой этап 4 октября, финал 11 октября. сражаемся за кубок.', img: 'https://images.unsplash.com/photo-1511512578047-dfb367046420?w=600&h=300&fit=crop' },
    { title: 'Арт-терапия (МК)', category: 'Мастер-класс', date: '15.10.2026', day: 15, month: 10, year: 2026, time: '17:00', price: 'Бесплатно', color: 'green', max: 30, desc: 'мастер-класс по арт-терапии: снимаем стресс и раскрываем творческий потенциал.', img: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=600&h=300&fit=crop' },
    { title: 'Йога-практика', category: 'Мастер-класс', date: '18.12.2026', day: 18, month: 12, year: 2026, time: '19:00', price: 'Бесплатно', color: 'green', max: 25, desc: 'вечерняя йога-практика для студентов. коврики выдаются.', img: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=600&h=300&fit=crop' },
    { title: 'Молодёжный хакатон "Открой#Моспром"', category: 'Хакатон', date: '23.10.2026', day: 23, month: 10, year: 2026, time: '10:00', price: 'Бесплатно', color: 'green', max: 120, desc: 'хакатон 23-25 октября по промышленным технологиям и цифровизации.', img: 'https://images.unsplash.com/photo-1504384308090-c894fdcc538d?w=600&h=300&fit=crop' },
    { title: 'Фестиваль цифровых видов спорта "Атомная энергия спорта"', category: 'Киберспорт', date: '12.12.2026', day: 12, month: 12, year: 2026, time: '12:00', price: 'Бесплатно', color: 'green', max: 400, desc: 'фестиваль цифровых видов спорта: турниры, шоу-матчи, стенды.', img: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&h=300&fit=crop' },
    { title: 'Гала-концерт', category: 'Фестиваль', date: '27.11.2026', day: 27, month: 11, year: 2026, time: '18:30', price: 'Бесплатно', color: 'green', max: 600, desc: 'гала-концерт творческих коллективов тпу в конце семестра.', img: 'https://images.unsplash.com/photo-1493225457124-a3eb161ffa5f?w=600&h=300&fit=crop' }
];

const attendees = [67, 412, 156, 128, 24, 18, 96, 318, 487];

initSqlJs().then(SQL => {
    let db;
    if (fs.existsSync(DB_FILE)) {
        db = new SQL.Database(fs.readFileSync(DB_FILE));
    } else {
        db = new SQL.Database();
    }

    db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT UNIQUE, password TEXT, role TEXT DEFAULT 'student')`);
    db.run(`CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT, category TEXT, date TEXT, time TEXT, price TEXT, image_url TEXT, day_num INTEGER, month_num INTEGER, year_num INTEGER, color TEXT DEFAULT 'white', description TEXT, max_attendees INTEGER DEFAULT 100, organizer_id INTEGER)`);
    db.run(`CREATE TABLE IF NOT EXISTS registrations (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER, event_id INTEGER)`);

    const stmtOrg = db.prepare("SELECT * FROM users WHERE username = 'admin'");
    stmtOrg.bind([]);
    if (!stmtOrg.step()) {
        db.run("INSERT INTO users (username, password, role) VALUES ('admin', 'admin123', 'organizer')");
    }
    stmtOrg.free();

    const stmtId = db.prepare("SELECT id FROM users WHERE username = 'admin'");
    stmtId.bind([]);
    stmtId.step();
    const orgId = stmtId.getAsObject().id;
    stmtId.free();

    db.run('DELETE FROM events');
    db.run('DELETE FROM registrations');

    events.forEach(ev => {
        db.run(
            `INSERT INTO events (title, category, date, time, price, image_url, day_num, month_num, year_num, color, description, max_attendees, organizer_id)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [ev.title, ev.category, ev.date, ev.time, ev.price, ev.img, ev.day, ev.month, ev.year, ev.color, ev.desc, ev.max, orgId]
        );
    });

    const eventIds = [];
    const stmtEv = db.prepare('SELECT id FROM events ORDER BY id');
    while (stmtEv.step()) eventIds.push(stmtEv.getAsObject().id);
    stmtEv.free();

    eventIds.forEach((evId, idx) => {
        const count = attendees[idx] || 50;
        for (let i = 0; i < count; i++) {
            const uid = 1000 + idx * 1000 + i;
            db.run('INSERT OR IGNORE INTO users (id, username, password, role) VALUES (?, ?, ?, ?)',
                [uid, 'user' + uid, 'pass', 'student']);
            db.run('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)', [uid, evId]);
        }
    });

    eventIds.forEach(evId => {
        db.run('INSERT INTO registrations (user_id, event_id) VALUES (?, ?)', [orgId, evId]);
    });

    fs.writeFileSync(DB_FILE, Buffer.from(db.export()));
    console.log('готово: ' + events.length + ' мероприятий, кубок никитина удалён');
});