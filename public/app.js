async function checkAuth() {
    const res = await fetch('/api/me');
    return res.json();
}

async function renderNavbar(activePage) {
    const user = await checkAuth();
    const navbar = document.getElementById('navbar');
    if (!navbar) return;

    const events = await fetch('/api/events').then(r => r.json());
    const count = events.length;

    let authButtons = '';
    if (user.loggedIn) {
        authButtons = `
            <span style="color:#c6ff00;font-weight:600;">${user.username}</span>
            <a href="/profile" class="auth-btn outline">Мои записи</a>
            <button onclick="logout()" class="auth-btn outline">Выйти</button>
        `;
    } else {
        authButtons = `
            <a href="/login" class="auth-btn outline">Войти</a>
            <a href="/register" class="auth-btn">Регистрация</a>
        `;
    }

    const organizerLink = user.role === 'organizer'
        ? `<a href="/organizer" class="${activePage === 'organizer' ? 'active' : ''}">Я — Организатор</a>`
        : '';

    navbar.innerHTML = `
        <a href="/" class="logo">Политех<span>Events</span></a>
        <div class="nav-links">
            <a href="/" class="${activePage === 'home' ? 'active' : ''}">Главная</a>
            <a href="/catalog" class="${activePage === 'catalog' ? 'active' : ''}">Каталог афиш</a>
            ${organizerLink}
        </div>
        <div class="nav-actions">
            <input type="text" class="search-bar" placeholder="Поиск..." onkeypress="if(event.key==='Enter') window.location='/catalog?q='+this.value">
            <button class="icon-btn" onclick="showNotifications()">🔔<span class="badge">${count}</span></button>
            ${authButtons}
        </div>
    `;
}

async function showNotifications() {
    const events = await fetch('/api/events').then(r => r.json());
    if (events.length === 0) {
        showPopup('пока нет событий');
        return;
    }
    const latest = events.slice(0, 3);
    const text = 'новые события:\n' + latest.map(e => '• ' + e.title + ' — ' + e.date).join('\n');
    showPopup(text);
}

function showPopup(text) {
    const old = document.querySelector('.notif-popup');
    if (old) old.remove();

    const popup = document.createElement('div');
    popup.className = 'notif-popup';
    popup.innerText = text;
    document.body.appendChild(popup);

    setTimeout(() => popup.remove(), 4000);
}

async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/';
}

async function registerForEvent(eventId) {
    const res = await fetch(`/api/register-event/${eventId}`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
        alert('вы записаны!');
        location.reload();
    } else {
        alert(data.error || 'ошибка');
    }
}

let currentYear = new Date().getFullYear();
let currentMonth = new Date().getMonth();

async function renderCalendar() {
    const events = await fetch('/api/events').then(r => r.json());
    const calGrid = document.getElementById('cal-grid');
    const monthYear = document.getElementById('cal-month-year');
    if (!calGrid) return;

    const months = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    monthYear.textContent = `${months[currentMonth]} ${currentYear}`;

    const firstDay = new Date(currentYear, currentMonth, 1).getDay();
    const offset = (firstDay === 0 ? 7 : firstDay) - 1;
    const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const today = new Date();
    const isCurrentMonth = today.getFullYear() === currentYear && today.getMonth() === currentMonth;

    let html = '';

    for (let i = 0; i < offset; i++) {
        html += `<div class="cal-day other-month"></div>`;
    }

    for (let day = 1; day <= daysInMonth; day++) {
        const dayEvents = events.filter(e =>
            parseInt(e.day_num) === day &&
            parseInt(e.month_num) === currentMonth + 1 &&
            parseInt(e.year_num) === currentYear
        );
        const isToday = isCurrentMonth && today.getDate() === day;

        html += `<div class="cal-day ${isToday ? 'today' : ''}"><span class="day-num">${day}</span>`;
        dayEvents.forEach(ev => {
            const bg = ev.color === 'bg-lime' ? '#c6ff00' : ev.color === 'bg-purple' ? '#8a2be2' : 'white';
            const fg = ev.color === 'bg-purple' ? 'white' : 'black';
            html += `<div class="event-badge" style="background:${bg};color:${fg}">${ev.title}<br>${ev.time}</div>`;
        });
        html += `</div>`;
    }

    const totalCells = offset + daysInMonth;
    const remaining = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < remaining; i++) {
        html += `<div class="cal-day other-month"></div>`;
    }

    calGrid.innerHTML = html;
}

function changeMonth(delta) {
    currentMonth += delta;
    if (currentMonth < 0) { currentMonth = 11; currentYear--; }
    if (currentMonth > 11) { currentMonth = 0; currentYear++; }
    renderCalendar();
}

function goToday() {
    const now = new Date();
    currentYear = now.getFullYear();
    currentMonth = now.getMonth();
    renderCalendar();
}

async function renderHome() {
    const events = await fetch('/api/events').then(r => r.json());
    const recent = events.slice(0, 4);

    const grid = document.getElementById('events-grid');
    if (grid) {
        if (recent.length === 0) {
            grid.innerHTML = `<p style="color:#888;">пока нет событий.</p>`;
        } else {
            grid.innerHTML = recent.map(ev => `
                <div class="event-card">
                    <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img">
                    <div class="event-body">
                        <span class="event-cat">${ev.category}</span>
                        <div class="event-title">${ev.title}</div>
                        <div class="event-footer">
                            <span>${ev.date} • ${ev.time}</span>
                            <span style="color:#888">${ev.attendees_count}/${ev.max_attendees}</span>
                            <button onclick="registerForEvent(${ev.id})" class="btn-join">записаться</button>
                        </div>
                    </div>
                </div>
            `).join('');
        }
    }
}

async function renderCatalog() {
    const params = new URLSearchParams(window.location.search);
    const q = params.get('q') || '';
    const category = params.get('category') || '';

    let url = '/api/events?';
    if (q) url += `q=${encodeURIComponent(q)}&`;
    if (category) url += `category=${encodeURIComponent(category)}`;

    const events = await fetch(url).then(r => r.json());
    const grid = document.getElementById('events-grid');
    if (!grid) return;

    if (events.length === 0) {
        grid.innerHTML = `<div style="grid-column:1/-1;text-align:center;padding:50px;color:#888;">
            <h2>ничего не найдено 😔</h2>
            <p>попробуйте изменить поисковый запрос или фильтры.</p>
        </div>`;
    } else {
        grid.innerHTML = events.map(ev => `
            <div class="event-card">
                <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img">
                <div class="event-body">
                    <span class="event-cat">${ev.category}</span>
                    <div class="event-title">${ev.title}</div>
                    <div class="event-footer">
                        <span>${ev.date} • ${ev.time}</span>
                        <span style="color:#888">${ev.attendees_count}/${ev.max_attendees}</span>
                        <button onclick="registerForEvent(${ev.id})" class="btn-join">записаться</button>
                    </div>
                </div>
            </div>
        `).join('');
    }
}

async function renderOrganizer() {
    const res = await fetch('/api/organizer/stats');
    if (res.status === 403) {
        window.location.href = '/login';
        return;
    }
    const data = await res.json();

    document.getElementById('stat-events').textContent = data.totalEvents;
    document.getElementById('stat-attendees').textContent = data.totalAttendees;

    const tbody = document.getElementById('events-tbody');
    if (data.events.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:#888;padding:30px;">вы еще не создали ни одного мероприятия.</td></tr>`;
    } else {
        tbody.innerHTML = data.events.map(ev => `
            <tr>
                <td class="event-name">${ev.title}</td>
                <td>${ev.date} • ${ev.time}</td>
                <td>${ev.category}</td>
                <td>${ev.attendees_count}/${ev.max_attendees}</td>
                <td><span class="status status-active">активно</span></td>
            </tr>
        `).join('');
    }
}

async function renderMyRegistrations() {
    const res = await fetch('/api/my-registrations');
    if (res.status === 401) {
        window.location.href = '/login';
        return;
    }
    const events = await res.json();
    const grid = document.getElementById('events-grid');
    if (events.length === 0) {
        grid.innerHTML = `<p style="color:#888;">вы еще не записались ни на одно мероприятие.</p>`;
    } else {
        grid.innerHTML = events.map(ev => `
            <div class="event-card">
                <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img">
                <div class="event-body">
                    <span class="event-cat">${ev.category}</span>
                    <div class="event-title">${ev.title}</div>
                    <div class="event-footer">
                        <span>${ev.date} • ${ev.time}</span>
                    </div>
                </div>
            </div>
        `).join('');
    }
}

async function handleAddEvent(e) {
    e.preventDefault();
    const f = e.target;
    const dateVal = f.date.value;
    const [y, m, d] = dateVal.split('-');
    const data = {
        title: f.title.value,
        category: f.category.value,
        date: `${d}.${m}.${y}`,
        time: f.time.value,
        price: f.price.value,
        image_url: f.image_url.value,
        day_num: parseInt(d),
        month_num: parseInt(m),
        year_num: parseInt(y),
        color: f.color.value,
        max_attendees: parseInt(f.max_attendees.value) || 50
    };

    const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    if (res.ok) {
        alert('мероприятие добавлено!');
        window.location.href = '/organizer';
    } else {
        const err = await res.json();
        alert(err.error || 'ошибка');
    }
}