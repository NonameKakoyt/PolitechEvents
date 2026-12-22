async function checkAuth() {
    const res = await fetch('/api/me');
    return res.json();
}

function getReadEvents() {
    return JSON.parse(localStorage.getItem('readEvents') || '[]');
}

function markEventRead(id) {
    const read = getReadEvents();
    if (!read.includes(id)) {
        read.push(id);
        localStorage.setItem('readEvents', JSON.stringify(read));
    }
}

async function renderNavbar(activePage) {
    const user = await checkAuth();
    const navbar = document.getElementById('navbar');
    if (!navbar) return;

    const events = await fetch('/api/events').then(r => r.json());
    const read = getReadEvents();
    const unread = events.filter(e => !read.includes(e.id));
    const count = unread.length;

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

    const badgeHtml = count > 0 ? `<span class="badge">${count}</span>` : '';

    navbar.innerHTML = `
        <a href="/" class="logo">Политех<span>Events</span></a>
        <div class="nav-links">
            <a href="/" class="${activePage === 'home' ? 'active' : ''}">Главная</a>
            <a href="/catalog" class="${activePage === 'catalog' ? 'active' : ''}">Каталог афиш</a>
            ${organizerLink}
        </div>
        <div class="nav-actions">
            <input type="text" class="search-bar" placeholder="Поиск..." onkeypress="if(event.key==='Enter') window.location='/catalog?q='+this.value">
            <button class="icon-btn" onclick="showNotifications()">🔔${badgeHtml}</button>
            ${authButtons}
        </div>
    `;
}

async function showNotifications() {
    const events = await fetch('/api/events').then(r => r.json());
    if (events.length === 0) {
        showPopup('пока нет событий', null);
        return;
    }
    const read = getReadEvents();
    const unread = events.filter(e => !read.includes(e.id));

    if (unread.length === 0) {
        showPopup('все уведомления прочитаны', null);
        return;
    }

    const latest = unread.slice(0, 3);
    const text = 'новые события:\n' + latest.map(e => '• ' + e.title + ' — ' + e.date).join('\n');
    const ids = latest.map(e => e.id);
    showPopup(text, ids);
}

function showPopup(text, ids) {
    const old = document.querySelector('.notif-popup');
    if (old) old.remove();

    const popup = document.createElement('div');
    popup.className = 'notif-popup';

    if (ids && ids.length > 0) {
        popup.innerHTML = `<div>${text}</div>
            <button class="notif-close" onclick="markAllReadAndClose(${JSON.stringify(ids).replace(/"/g, '&quot;')})">прочитать</button>`;
    } else {
        popup.innerHTML = `<div>${text}</div>
            <button class="notif-close" onclick="this.parentElement.remove()">закрыть</button>`;
    }

    document.body.appendChild(popup);

    setTimeout(() => {
        if (popup.parentElement) popup.remove();
    }, 8000);
}

function markAllReadAndClose(ids) {
    ids.forEach(id => markEventRead(id));
    const popup = document.querySelector('.notif-popup');
    if (popup) popup.remove();
    const badge = document.querySelector('.badge');
    if (badge) {
        const events = Array.from(document.querySelectorAll('.event-card')).length;
        const read = getReadEvents();
        const count = badge.textContent ? parseInt(badge.textContent) - ids.length : 0;
        if (count <= 0) badge.remove();
        else badge.textContent = count;
    }
    // обновляем навбар полностью
    renderNavbar(document.querySelector('.nav-links a.active') ? 'home' : 'home');
}

async function logout() {
    await fetch('/api/logout', { method: 'POST' });
    window.location.href = '/';
}

async function toggleRegistration(eventId, isRegistered) {
    const method = isRegistered ? 'DELETE' : 'POST';
    const res = await fetch(`/api/register-event/${eventId}`, { method });
    const data = await res.json();
    if (res.ok) { location.reload(); }
    else { alert(data.error || 'ошибка'); }
}

function openEventInfo(eventId) {
    window.location.href = '/event/' + eventId;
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
    for (let i = 0; i < offset; i++) html += `<div class="cal-day other-month"></div>`;

    for (let day = 1; day <= daysInMonth; day++) {
        const dayEvents = events.filter(e =>
            parseInt(e.day_num) === day &&
            parseInt(e.month_num) === currentMonth + 1 &&
            parseInt(e.year_num) === currentYear
        );
        const isToday = isCurrentMonth && today.getDate() === day;
        html += `<div class="cal-day ${isToday ? 'today' : ''}"><span class="day-num">${day}</span>`;
        dayEvents.forEach(ev => {
            let bg, fg;
            if (ev.color === 'purple') { bg = '#8a2be2'; fg = 'white'; }
            else if (ev.is_registered) { bg = '#c6ff00'; fg = 'black'; }
            else { bg = 'white'; fg = 'black'; }
            html += `<div class="event-badge" style="background:${bg};color:${fg};cursor:pointer" onclick="openEventInfo(${ev.id})">${ev.title}<br>${ev.time}</div>`;
        });
        html += `</div>`;
    }
    const totalCells = offset + daysInMonth;
    const remaining = (7 - (totalCells % 7)) % 7;
    for (let i = 0; i < remaining; i++) html += `<div class="cal-day other-month"></div>`;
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
    if (!grid) return;

    if (recent.length === 0) {
        grid.innerHTML = `<p style="color:#888;">пока нет событий.</p>`;
        return;
    }
    grid.innerHTML = recent.map(ev => {
        const btnText = ev.is_registered ? 'отписаться' : 'записаться';
        const btnClass = ev.is_registered ? 'btn-join outline' : 'btn-join';
        return `
        <div class="event-card">
            <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img" style="cursor:pointer" onclick="openEventInfo(${ev.id})">
            <div class="event-body">
                <span class="event-cat">${ev.category}</span>
                <div class="event-title" style="cursor:pointer" onclick="openEventInfo(${ev.id})">${ev.title}</div>
                <div class="event-footer">
                    <span>${ev.date} • ${ev.time}</span>
                    <span style="color:#888">${ev.attendees_count}/${ev.max_attendees}</span>
                    <button onclick="toggleRegistration(${ev.id}, ${!!ev.is_registered})" class="${btnClass}">${btnText}</button>
                </div>
            </div>
        </div>`;
    }).join('');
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
        return;
    }
    grid.innerHTML = events.map(ev => {
        const btnText = ev.is_registered ? 'отписаться' : 'записаться';
        const btnClass = ev.is_registered ? 'btn-join outline' : 'btn-join';
        return `
        <div class="event-card">
            <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img" style="cursor:pointer" onclick="openEventInfo(${ev.id})">
            <div class="event-body">
                <span class="event-cat">${ev.category}</span>
                <div class="event-title" style="cursor:pointer" onclick="openEventInfo(${ev.id})">${ev.title}</div>
                <div class="event-footer">
                    <span>${ev.date} • ${ev.time}</span>
                    <span style="color:#888">${ev.attendees_count}/${ev.max_attendees}</span>
                    <button onclick="toggleRegistration(${ev.id}, ${!!ev.is_registered})" class="${btnClass}">${btnText}</button>
                </div>
            </div>
        </div>`;
    }).join('');

    document.querySelectorAll('.filter-btn').forEach(btn => {
        const href = btn.getAttribute('href');
        const urlCat = new URLSearchParams(href.split('?')[1] || '').get('category') || '';
        if (urlCat === category) btn.classList.add('active');
    });
}

async function renderOrganizer() {
    const res = await fetch('/api/organizer/stats');
    if (res.status === 403) { window.location.href = '/login'; return; }
    const data = await res.json();

    document.getElementById('stat-events').textContent = data.totalEvents;
    document.getElementById('stat-attendees').textContent = data.totalAttendees;

    const tbody = document.getElementById('events-tbody');
    if (data.events.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;color:#888;padding:30px;">вы еще не создали ни одного мероприятия.</td></tr>`;
    } else {
        tbody.innerHTML = data.events.map(ev => `
            <tr>
                <td class="event-name">${ev.title}</td>
                <td>${ev.date} • ${ev.time}</td>
                <td>${ev.category}</td>
                <td>${ev.attendees_count}/${ev.max_attendees}</td>
                <td><span class="status status-active">активно</span></td>
                <td><button onclick="deleteEvent(${ev.id})" style="background:#ff4444;color:white;border:none;padding:6px 12px;border-radius:8px;cursor:pointer">удалить</button></td>
            </tr>
        `).join('');
    }
}

async function deleteEvent(eventId) {
    if (!confirm('удалить мероприятие?')) return;
    const res = await fetch(`/api/events/${eventId}`, { method: 'DELETE' });
    if (res.ok) { renderOrganizer(); }
    else { const err = await res.json(); alert(err.error || 'ошибка'); }
}

async function renderMyRegistrations() {
    const res = await fetch('/api/my-registrations');
    if (res.status === 401) { window.location.href = '/login'; return; }
    const events = await res.json();
    const grid = document.getElementById('events-grid');
    if (events.length === 0) {
        grid.innerHTML = `<p style="color:#888;">вы еще не записались ни на одно мероприятие.</p>`;
        return;
    }
    grid.innerHTML = events.map(ev => `
        <div class="event-card">
            <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=500'}" class="event-img">
            <div class="event-body">
                <span class="event-cat">${ev.category}</span>
                <div class="event-title">${ev.title}</div>
                <div class="event-footer">
                    <span>${ev.date} • ${ev.time}</span>
                    <button onclick="toggleRegistration(${ev.id}, true)" class="btn-join outline">отписаться</button>
                </div>
            </div>
        </div>
    `).join('');
}

async function renderEventInfo() {
    const path = window.location.pathname;
    const id = path.split('/').pop();
    const res = await fetch('/api/events/' + id);
    if (!res.ok) {
        document.getElementById('event-container').innerHTML = '<p style="color:white;text-align:center;">мероприятие не найдено</p>';
        return;
    }
    const ev = await res.json();
    const container = document.getElementById('event-container');
    const btnText = ev.is_registered ? 'отписаться' : 'записаться';
    const btnClass = ev.is_registered ? 'btn-join outline' : 'btn-join';

    container.innerHTML = `
        <img src="${ev.image_url || 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?w=800'}" style="width:100%;max-height:400px;object-fit:cover;border-radius:20px;margin-bottom:20px;">
        <span class="event-cat">${ev.category}</span>
        <h1 style="font-size:32px;margin:15px 0;">${ev.title}</h1>
        <p style="color:#888;margin-bottom:10px;">${ev.date} • ${ev.time}</p>
        <p style="color:#888;margin-bottom:10px;">${ev.price}</p>
        <p style="color:#888;margin-bottom:20px;">записано: ${ev.attendees_count}/${ev.max_attendees}</p>
        <p style="line-height:1.6;margin-bottom:25px;">${ev.description || 'описание отсутствует'}</p>
        <button onclick="toggleRegistration(${ev.id}, ${!!ev.is_registered})" class="${btnClass}" style="padding:12px 24px;font-size:16px;">${btnText}</button>
    `;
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
        description: f.description.value,
        max_attendees: parseInt(f.max_attendees.value) || 50
    };

    const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    if (res.ok) { window.location.href = '/organizer'; }
    else { const err = await res.json(); alert(err.error || 'ошибка'); }
}