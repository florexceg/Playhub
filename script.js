
// ========================================
// PLAYHQ - GAMING CAFE MANAGEMENT SYSTEM
// ========================================

const $ = id => document.getElementById(id);
const STORAGE_KEY = "playhq_v1";
const MINUTE = 60000;
const HOUR = 3600000;

const stations = [
    { id: "P1", name: "Pool Table 01", type: "pool" },
    { id: "P2", name: "Pool Table 02", type: "pool" },
    { id: "P3", name: "Pool Table 03", type: "pool" },
    { id: "PS1", name: "PlayStation 01", type: "ps" },
    { id: "PS2", name: "PlayStation 02", type: "ps" },
    { id: "PS3", name: "PlayStation 03", type: "ps" }
];

const defaults = {
    settings: {
        name: "PLAYHQ",
        poolRate: 200,
        psRate: 150
    },
    sessions: [],
    maintenance: []
};

let db;

try {
    db = JSON.parse(localStorage.getItem(STORAGE_KEY))
        || structuredClone(defaults);
} catch {
    db = structuredClone(defaults);
}

let currentPage = "dashboard";
let reportPeriod = "week";
let customFrom = "";
let customTo = "";
let modalHandler = null;
let toastTimer;
const alerted = new Set();

// ========================================
// UTILITIES
// ========================================

const money = n => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
}).format(Number(n) || 0);

const round = n => Math.round(n * 100) / 100;

const esc = value => String(value ?? "").replace(
    /[&<>"']/g,
    c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c])
);

const uid = () => Date.now().toString(36)
    + Math.random().toString(36).slice(2, 8);

const getStation = id => stations.find(s => s.id === id);
const getSession = id => db.sessions.find(s => s.id === id);

const stationRate = station =>
    station.type === "pool"
        ? db.settings.poolRate
        : db.settings.psRate;

const dateKey = value => {
    const d = new Date(value);
    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
};

const dateTimeInput = value => {
    const d = new Date(value);
    return dateKey(d) + "T"
        + String(d.getHours()).padStart(2, "0") + ":"
        + String(d.getMinutes()).padStart(2, "0");
};

const formatDate = value =>
    new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit"
    });

const durationText = ms => {
    const seconds = Math.floor(Math.max(0, ms) / 1000);

    return [
        Math.floor(seconds / 3600),
        Math.floor(seconds / 60) % 60,
        seconds % 60
    ].map(n => String(n).padStart(2, "0")).join(":");
};

const activeSession = stationId =>
    db.sessions.find(s =>
        s.station === stationId && s.status === "active"
    );

const pendingReservations = stationId =>
    db.sessions.filter(s =>
        s.station === stationId && s.status === "reserved"
    ).sort((a, b) => a.start - b.start);

const paidAmount = s => round(
    s.payments.reduce((total, p) => total + p.amount, 0)
);

const extrasTotal = s => round(
    s.extras.reduce((total, item) =>
        total + item.price * item.qty, 0)
);

const dueAmount = s =>
    s.status === "completed"
        ? Math.max(0, round(s.total - paidAmount(s)))
        : 0;

function save() {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch {
        alert("Storage failed. Your latest changes may not survive a refresh.");
    }
}

function notify(message) {
    $("toast").textContent = message;
    $("toast").classList.add("show");

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        $("toast").classList.remove("show");
    }, 3500);
}

function badge(status) {
    return `<span class="status ${status}">
        ${esc(status)}
    </span>`;
}

function metric(label, value, caption, green = false) {
    return `
        <div class="metric">
            <div class="metric-label">${esc(label)}</div>
            <div class="metric-value ${green ? "green" : ""}">
                ${esc(value)}
            </div>
            <small>${esc(caption)}</small>
        </div>`;
}

function button(text, action, id = "", css = "mini") {
    return `<button class="${css}"
        data-action="${action}"
        data-id="${esc(id)}">${esc(text)}</button>`;
}

function paymentOptions() {
    return `
        <option value="Cash">Cash</option>
        <option value="UPI">UPI</option>
        <option value="Card">Card</option>`;
}

function addPayment(session, amount, method) {
    amount = round(amount);

    if (amount !== 0) {
        session.payments.push({
            amount,
            method,
            date: Date.now()
        });
    }
}

// ========================================
// DATE AND REVENUE CALCULATIONS
// ========================================

function periodRange(period) {
    const now = new Date();

    let from = new Date(
        now.getFullYear(), now.getMonth(), now.getDate()
    );

    let to = new Date(from);
    to.setDate(to.getDate() + 1);

    if (period === "week") {
        from.setDate(from.getDate() - 6);
    }

    if (period === "month") {
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    }

    if (period === "year") {
        from = new Date(now.getFullYear(), 0, 1);
        to = new Date(now.getFullYear() + 1, 0, 1);
    }

    if (period === "custom" && customFrom && customTo) {
        from = new Date(customFrom + "T00:00");
        to = new Date(customTo + "T00:00");
        to.setDate(to.getDate() + 1);
    }

    return [from.getTime(), to.getTime()];
}

function paymentRecords() {
    return db.sessions.flatMap(s =>
        s.payments.map(p => ({
            ...p,
            station: s.station,
            type: getStation(s.station).type
        }))
    );
}

function revenue(from, to, type = null) {
    return round(paymentRecords()
        .filter(p =>
            p.date >= from &&
            p.date < to &&
            (!type || p.type === type)
        )
        .reduce((total, p) => total + p.amount, 0));
}

function periodRevenue(period) {
    return revenue(...periodRange(period));
}

function totalOutstanding() {
    return round(db.sessions.reduce(
        (total, s) => total + dueAmount(s), 0
    ));
}

// ========================================
// STATION GRAPHICS
// ========================================

function stationArt(type) {
    if (type === "pool") {
        return `
        <svg viewBox="0 0 180 110" aria-hidden="true">
            <rect x="7" y="9" width="166" height="92"
                rx="12" fill="#584331"/>
            <rect x="17" y="19" width="146" height="72"
                rx="5" fill="#20674e"/>
            <rect x="22" y="24" width="136" height="62"
                rx="2" fill="#278562"/>
            ${[[18,20],[90,20],[162,20],[18,90],[90,90],[162,90]]
                .map(([x,y]) => `
                    <circle cx="${x}" cy="${y}"
                        r="7" fill="#0b1511"/>
                `).join("")}
            <circle cx="53" cy="54" r="5" fill="#f4f5ee"/>
            <circle cx="111" cy="54" r="5" fill="#efc452"/>
            <circle cx="121" cy="48" r="5" fill="#e76b69"/>
            <circle cx="121" cy="60" r="5" fill="#25282d"/>
            <path d="M30 74L104 42"
                stroke="#e2bb81" stroke-width="3"
                stroke-linecap="round"/>
        </svg>`;
    }

    return `
        <svg viewBox="0 0 180 110" aria-hidden="true">
            <rect x="20" y="6" width="140" height="74"
                rx="6" fill="#303c4f"/>
            <rect x="26" y="12" width="128" height="62"
                rx="3" fill="#172b50"/>
            <path d="M30 62L66 25L94 57L124 23L151 57"
                stroke="#7da7ff" stroke-width="3"
                fill="none" opacity=".8"/>
            <rect x="85" y="80" width="10" height="11"
                fill="#657288"/>
            <rect x="65" y="91" width="50" height="5"
                rx="2" fill="#657288"/>
            <path d="M65 77C47 74 37 108 55 106
                L76 94H104L125 106
                C143 108 133 74 115 77Z"
                fill="#c3ccda" stroke="#39485d"
                stroke-width="2"/>
            <path d="M57 88H73M65 80V96"
                stroke="#283446" stroke-width="4"/>
            <circle cx="117" cy="85" r="3" fill="#5e80c5"/>
            <circle cx="125" cy="92" r="3" fill="#5e80c5"/>
            <circle cx="109" cy="92" r="3" fill="#5e80c5"/>
        </svg>`;
}

// ========================================
// DASHBOARD
// ========================================

function stationCard(station) {
    const active = activeSession(station.id);
    const next = pendingReservations(station.id)[0];
    const maintenance = db.maintenance.includes(station.id);

    let status = maintenance ? "maintenance"
        : active ? "occupied"
        : next && next.start <= Date.now()
            ? "reserved" : "available";

    let details = `<div class="station-customer">
        ${next
            ? "Next booking: " + esc(formatDate(next.start))
            : "Ready for the next player"}
    </div>`;

    let controls = button(
        "Start / Book session", "new", station.id, "primary"
    );

    if (active) {
        details = `
            <div class="station-customer">
                ${esc(active.name)} · ${esc(active.phone)}
            </div>
            <div class="station-info">
                <span class="timer" data-timer="${active.id}">
                    ${durationText(Date.now() - active.start)}
                </span>
                <small data-livebill="${active.id}">
                    ${money(estimateBill(active).total)}
                </small>
            </div>
            <small data-remaining="${active.id}"></small>`;

        controls = `
            <div class="actions">
                ${button("+ Time", "extend", active.id)}
                ${button("+ Snacks", "extras", active.id)}
            </div>
            ${button("Checkout", "checkout", active.id, "primary")}`;
    } else if (maintenance) {
        details = `<div class="station-customer">
            Temporarily unavailable
        </div>`;

        controls = button(
            "Enable station", "maintenance", station.id, "secondary"
        );
    } else if (status === "reserved") {
        controls = button(
            "Start reservation", "start", next.id, "primary"
        );
    }

    return `
        <article class="station ${status}">
            <div class="station-top">
                <h3>${station.name}</h3>
                ${badge(status)}
            </div>
            <div class="station-art">${stationArt(station.type)}</div>
            <div class="station-info">
                <strong>${money(stationRate(station))}/hr</strong>
                <small>${station.type === "pool" ? "POOL" : "CONSOLE"}</small>
            </div>
            ${details}
            ${controls}
        </article>`;
}

function dashboard() {
    const active = db.sessions.filter(s => s.status === "active");
    const today = dateKey(Date.now());

    const customersToday = new Set(
        db.sessions.filter(s =>
            ["active", "completed"].includes(s.status) &&
            dateKey(s.start) === today
        ).map(s => s.phone)
    ).size;

    const upcoming = db.sessions.filter(
        s => s.status === "reserved"
    ).sort((a,b) => a.start - b.start).slice(0, 5);

    return `
        <div class="hero">
            <div class="eyebrow">CONTROL CENTRE</div>
            <h2>Good to have you back.</h2>
            <p>Manage every game, every session and every rupee.</p>
        </div>

        <div class="metrics">
            ${metric("Today's revenue",
                money(periodRevenue("day")), "Net payments today", true)}
            ${metric("Monthly revenue",
                money(periodRevenue("month")), "Current calendar month")}
            ${metric("Active sessions",
                active.length + " / 6", "Live station occupancy")}
            ${metric("Today's customers",
                customersToday, "Unique customer phone numbers")}
        </div>

        <div class="section-title">
            <h2>Pool tables</h2>
            <small>3 stations</small>
        </div>

        <div class="station-grid">
            ${stations.filter(s => s.type === "pool")
                .map(stationCard).join("")}
        </div>

        <div class="section-title">
            <h2>PlayStation</h2>
            <small>3 stations</small>
        </div>

        <div class="station-grid">
            ${stations.filter(s => s.type === "ps")
                .map(stationCard).join("")}
        </div>

        <div class="panel">
            <h2>Upcoming reservations</h2>
            ${sessionTable(upcoming)}
        </div>`;
}

// ========================================
// MODAL SYSTEM
// ========================================

function openModal(title, body, submit, handler) {
    $("modalTitle").textContent = title;
    $("modalBody").innerHTML = body;
    $("modalSubmit").textContent = submit;
    modalHandler = handler;

    if (!$("modal").open) {
        $("modal").showModal();
    }
}

$("modalForm").addEventListener("submit", e => {
    e.preventDefault();

    const data = Object.fromEntries(
        new FormData(e.currentTarget)
    );

    if (modalHandler && modalHandler(data) !== false) {
        $("modal").close();
        render();
    }
});

$("closeModal").onclick = () => $("modal").close();
$("cancelModal").onclick = () => $("modal").close();

// ========================================
// BOOKINGS AND CONFLICT DETECTION
// ========================================

function hasConflict(station, start, end, ignoreId = null) {
    return db.sessions.some(s => {
        if (
            s.id === ignoreId ||
            s.station !== station ||
            !["active", "reserved"].includes(s.status)
        ) return false;

        let existingEnd = s.duration
            ? s.start + s.duration * MINUTE
            : Infinity;

        if (
            s.status === "active" &&
            existingEnd <= Date.now()
        ) {
            existingEnd = Infinity;
        }

        return start < existingEnd && end > s.start;
    });
}

function newBooking(selected = "") {
    const options = stations
        .filter(s => !db.maintenance.includes(s.id))
        .map(s => `
            <option value="${s.id}"
                ${s.id === selected ? "selected" : ""}>
                ${s.name} — ${money(stationRate(s))}/hr
            </option>
        `).join("");

    if (!options) {
        return notify("All stations are under maintenance.");
    }

    openModal("New booking", `
        <label>Gaming station
            <select name="station" required>${options}</select>
        </label>

        <label>Customer phone number
            <input name="phone" id="bookingPhone"
                type="tel" placeholder="Enter mobile number"
                maxlength="16" required>
        </label>

        <label>Customer name
            <input name="name" id="bookingName"
                placeholder="Enter customer name"
                maxlength="80" required>
        </label>

        <div class="form-grid">
            <label>Number of players
                <input type="number" name="players"
                    min="1" max="20" value="2" required>
            </label>

            <label>Booking type
                <select name="mode" id="bookingMode">
                    <option value="now">Start now</option>
                    <option value="future">Future reservation</option>
                </select>
            </label>

            <label>Start date and time
                <input type="datetime-local" name="start"
                    id="bookingStart"
                    value="${dateTimeInput(Date.now())}">
            </label>

            <label>Duration
                <select name="duration">
                    <option value="30">30 minutes</option>
                    <option value="60" selected>1 hour</option>
                    <option value="90">1.5 hours</option>
                    <option value="120">2 hours</option>
                    <option value="180">3 hours</option>
                    <option value="240">4 hours</option>
                    <option value="0">Open-ended</option>
                </select>
            </label>

            <label>Advance payment (₹)
                <input type="number" name="advance"
                    value="0" min="0" step="0.01" required>
            </label>

            <label>Advance payment method
                <select name="method">${paymentOptions()}</select>
            </label>
        </div>

        <small>Charges are calculated from actual playing time.</small>
    `, "Confirm booking", data => {
        const phone = data.phone.replace(/\D/g, "");
        const name = data.name.trim();

        if (phone.length < 10 || phone.length > 15) {
            notify("Enter a valid phone number.");
            return false;
        }

        if (!name) {
            notify("Enter the customer name.");
            return false;
        }

        const duration = Number(data.duration);
        const now = Date.now();

        const start = data.mode === "now"
            ? now : new Date(data.start).getTime();

        if (!Number.isFinite(start)) {
            notify("Choose a valid start time.");
            return false;
        }

        if (data.mode === "future" && start <= now) {
            notify("Choose a future date and time.");
            return false;
        }

        if (data.mode === "future" && !duration) {
            notify("Future reservations require a fixed duration.");
            return false;
        }

        const end = duration
            ? start + duration * MINUTE : Infinity;

        if (
            db.maintenance.includes(data.station) ||
            (data.mode === "now" && activeSession(data.station)) ||
            hasConflict(data.station, start, end)
        ) {
            notify("This station is unavailable for that time.");
            return false;
        }

        const station = getStation(data.station);

        const session = {
            id: uid(),
            station: station.id,
            name,
            phone,
            players: Number(data.players),
            start,
            duration,
            rate: stationRate(station),
            status: data.mode === "now" ? "active" : "reserved",
            extras: [],
            payments: [],
            total: 0,
            created: now
        };

        addPayment(session, Number(data.advance), data.method);

        db.sessions.push(session);
        save();
        notify("Booking created successfully.");
    });

    $("bookingStart").disabled = true;

    $("bookingMode").onchange = e => {
        $("bookingStart").disabled = e.target.value === "now";
        $("bookingStart").required = e.target.value === "future";
    };

    $("bookingPhone").oninput = e => {
        const phone = e.target.value.replace(/\D/g, "");

        const previous = db.sessions
            .slice().reverse()
            .find(s => s.phone === phone);

        if (previous) {
            $("bookingName").value = previous.name;
        }
    };
}

function startReservation(id) {
    const s = getSession(id);

    if (!s || s.status !== "reserved") return;

    if (
        activeSession(s.station) ||
        db.maintenance.includes(s.station) ||
        hasConflict(
            s.station,
            Date.now(),
            Date.now() + s.duration * MINUTE,
            s.id
        )
    ) {
        return notify("The station is currently unavailable.");
    }

    if (Date.now() < s.start) {
        if (!confirm("Start this reservation ahead of schedule?")) {
            return;
        }
    }

    s.reservedStart = s.start;
    s.start = Date.now();
    s.status = "active";

    save();
    render();
    notify("Gaming session started.");
}

function cancelReservation(id) {
    const s = getSession(id);

    if (!s || s.status !== "reserved") return;

    const advance = paidAmount(s);

    const message = advance > 0
        ? `Cancel and confirm refund of ${money(advance)} to customer?`
        : "Cancel this reservation?";

    if (!confirm(message)) return;

    if (advance > 0) {
        addPayment(s, -advance, "Refund");
    }

    s.status = "cancelled";
    s.cancelledAt = Date.now();

    save();
    render();
    notify("Reservation cancelled.");
}

// ========================================
// TIMERS, EXTENSION AND SNACKS
// ========================================

function estimateBill(s, end = Date.now()) {
    const minutes = Math.max(
        1, Math.ceil((end - s.start) / MINUTE)
    );

    const gaming = round(minutes / 60 * s.rate);
    const extras = extrasTotal(s);

    return {
        minutes,
        gaming,
        extras,
        total: round(gaming + extras)
    };
}

function extendSession(id) {
    const s = getSession(id);

    if (!s || s.status !== "active") return;

    openModal("Extend playing time", `
        <label>Additional playing time
            <select name="extra">
                <option value="15">15 minutes</option>
                <option value="30">30 minutes</option>
                <option value="60">1 hour</option>
                <option value="120">2 hours</option>
            </select>
        </label>
        <small>The next reservation will be checked automatically.</small>
    `, "Extend session", data => {
        const elapsed = Math.ceil((Date.now() - s.start) / MINUTE);

        const newDuration =
            Math.max(s.duration, elapsed) + Number(data.extra);

        if (hasConflict(
            s.station,
            s.start,
            s.start + newDuration * MINUTE,
            s.id
        )) {
            notify("Extension conflicts with another reservation.");
            return false;
        }

        s.duration = newDuration;
        alerted.delete(s.id);

        save();
        notify("Session extended.");
    });
}

function addExtras(id) {
    const s = getSession(id);

    if (!s || s.status !== "active") return;

    openModal("Add snacks or drinks", `
        <div class="bill-summary">
            ${s.extras.length ? s.extras.map(item => `
                <div class="bill-row">
                    <span>${esc(item.name)} × ${item.qty}</span>
                    <strong>${money(item.price * item.qty)}</strong>
                </div>
            `).join("") : "<small>No additional items yet.</small>"}

            <div class="bill-row bill-total">
                <span>Extras total</span>
                <span>${money(extrasTotal(s))}</span>
            </div>
        </div>

        <label>Item name
            <input name="item" placeholder="Pepsi, chips, water..."
                required maxlength="80">
        </label>

        <div class="form-grid">
            <label>Price per item (₹)
                <input name="price" type="number"
                    min="0" step="0.01" required>
            </label>

            <label>Quantity
                <input name="qty" type="number"
                    min="1" max="100" value="1" required>
            </label>
        </div>
    `, "Add to bill", data => {
        if (!data.item.trim()) return false;

        s.extras.push({
            name: data.item.trim(),
            price: Number(data.price),
            qty: Number(data.qty)
        });

        save();
        notify("Item added to customer bill.");
    });
}

// ========================================
// CHECKOUT AND PAYMENT
// ========================================

function checkout(id) {
    const s = getSession(id);

    if (!s || s.status !== "active") return;

    const end = Date.now();
    const bill = estimateBill(s, end);
    const advance = paidAmount(s);
    const balance = round(bill.total - advance);

    openModal("Session checkout", `
        <p><strong>${esc(s.name)}</strong></p>
        <small>${esc(getStation(s.station).name)}</small>

        <div class="bill-summary">
            <div class="bill-row">
                <span>Playing duration</span>
                <strong>${bill.minutes} minutes</strong>
            </div>

            <div class="bill-row">
                <span>Gaming charges</span>
                <strong>${money(bill.gaming)}</strong>
            </div>

            <div class="bill-row">
                <span>Snacks and drinks</span>
                <strong>${money(bill.extras)}</strong>
            </div>

            <div class="bill-row">
                <span>Total bill</span>
                <strong>${money(bill.total)}</strong>
            </div>

            <div class="bill-row">
                <span>Advance received</span>
                <strong>${money(advance)}</strong>
            </div>

            <div class="bill-row bill-total">
                <span>${balance < 0 ? "Refund due" : "Amount payable"}</span>
                <span>${money(Math.abs(balance))}</span>
            </div>
        </div>

        <label>Payment method
            <select name="method">
                ${paymentOptions()}
                ${balance > 0
                    ? '<option value="Pending">Pay later</option>'
                    : ""}
            </select>
        </label>

        <small>
            Billing stops at ${esc(formatDate(end))} if checkout is confirmed.
        </small>
    `, "Complete checkout", data => {
        if (balance < 0) {
            if (!confirm(`Confirm refund of ${money(-balance)}?`)) {
                return false;
            }

            addPayment(s, balance, "Refund - " + data.method);
        } else if (data.method !== "Pending") {
            addPayment(s, balance, data.method);
        }

        s.end = end;
        s.minutes = bill.minutes;
        s.gaming = bill.gaming;
        s.total = bill.total;
        s.status = "completed";

        save();
        notify("Session completed successfully.");
    });
}

function collectPayment(id) {
    const s = getSession(id);

    if (!s || dueAmount(s) <= 0) return;

    const due = dueAmount(s);

    openModal("Collect outstanding payment", `
        <div class="bill-summary">
            <div class="bill-row bill-total">
                <span>Outstanding</span>
                <span>${money(due)}</span>
            </div>
        </div>

        <label>Amount received (₹)
            <input type="number" name="amount"
                min="0.01" max="${due}" step="0.01"
                value="${due}" required>
        </label>

        <label>Payment method
            <select name="method">${paymentOptions()}</select>
        </label>
    `, "Record payment", data => {
        const amount = Number(data.amount);

        if (amount <= 0 || amount > due) return false;

        addPayment(s, amount, data.method);

        save();
        notify("Payment recorded.");
    });
}

// ========================================
// BOOKINGS AND HISTORY TABLES
// ========================================

function sessionTable(sessions) {
    if (!sessions.length) {
        return `<div class="empty">
            No bookings to display yet.
        </div>`;
    }

    return `
        <div class="table-wrap">
            <table>
                <thead>
                    <tr>
                        <th>Customer</th>
                        <th>Station</th>
                        <th>Start time</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Actions</th>
                    </tr>
                </thead>

                <tbody>
                    ${sessions.map(s => {
                        let controls = "";

                        if (s.status === "reserved") {
                            controls =
                                button("Start", "start", s.id) +
                                button("Cancel", "cancel", s.id, "danger");
                        }

                        if (s.status === "active") {
                            controls =
                                button("Checkout", "checkout", s.id) +
                                button("+ Time", "extend", s.id) +
                                button("+ Snacks", "extras", s.id);
                        }

                        if (s.status === "completed") {
                            controls = button("Receipt", "receipt", s.id);

                            if (dueAmount(s) > 0) {
                                controls += button("Collect", "collect", s.id);
                            }
                        }

                        const amount = s.status === "completed"
                            ? s.total
                            : s.status === "active"
                                ? estimateBill(s).total
                                : paidAmount(s);

                        return `
                            <tr data-search="${esc(
                                (s.name + " " + s.phone + " "
                                + getStation(s.station).name).toLowerCase()
                            )}">
                                <td>
                                    <strong>${esc(s.name)}</strong>
                                    <small>${esc(s.phone)}</small>
                                </td>
                                <td>${getStation(s.station).name}</td>
                                <td>${formatDate(s.start)}</td>
                                <td>
                                    ${money(amount)}
                                    ${dueAmount(s) > 0
                                        ? `<small>Due: ${money(dueAmount(s))}</small>`
                                        : ""}
                                </td>
                                <td>${badge(s.status)}</td>
                                <td><div class="actions">${controls}</div></td>
                            </tr>`;
                    }).join("")}
                </tbody>
            </table>
        </div>`;
}

function bookingsPage() {
    const sessions = db.sessions.filter(
        s => ["active", "reserved"].includes(s.status)
    ).sort((a,b) => a.start - b.start);

    return `
        <div class="panel">
            <div class="toolbar">
                <input id="searchInput"
                    placeholder="Search customer or station...">
                ${button("+ New booking", "new", "", "primary")}
            </div>

            ${sessionTable(sessions)}
        </div>`;
}

function historyPage() {
    const sessions = db.sessions.filter(
        s => ["completed", "cancelled"].includes(s.status)
    ).sort((a,b) => b.start - a.start);

    return `
        <div class="panel">
            <div class="toolbar">
                <input id="searchInput"
                    placeholder="Search booking history...">
                ${button("Export CSV", "export")}
            </div>

            ${sessionTable(sessions)}
        </div>`;
}

// ========================================
// CUSTOMER MANAGEMENT
// ========================================

function customerRecords() {
    const customers = new Map();

    db.sessions.slice().sort(
        (a,b) => a.created - b.created
    ).forEach(s => {
        if (!customers.has(s.phone)) {
            customers.set(s.phone, {
                phone: s.phone,
                name: s.name,
                visits: 0,
                spent: 0,
                due: 0,
                last: s.start
            });
        }

        const c = customers.get(s.phone);

        c.name = s.name;
        c.visits += ["active", "completed"].includes(s.status) ? 1 : 0;
        c.spent += paidAmount(s);
        c.due += dueAmount(s);

        if (s.status !== "reserved") {
            c.last = Math.max(c.last, s.start);
        }
    });

    return [...customers.values()].sort(
        (a,b) => b.spent - a.spent
    );
}

function customersPage() {
    const customers = customerRecords();

    return `
        <div class="metrics">
            ${metric("Total customers", customers.length, "Unique phone numbers")}
            ${metric("Repeat customers",
                customers.filter(c => c.visits > 1).length, "Returning players")}
            ${metric("Outstanding payments",
                money(totalOutstanding()), "Across all customers")}
        </div>

        <div class="panel">
            <div class="toolbar">
                <input id="searchInput"
                    placeholder="Search name or phone number...">
            </div>

            ${customers.length ? `
                <div class="table-wrap">
                    <table>
                        <thead>
                            <tr>
                                <th>Customer</th>
                                <th>Phone</th>
                                <th>Visits</th>
                                <th>Total paid</th>
                                <th>Outstanding</th>
                                <th>Details</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${customers.map(c => `
                                <tr data-search="${esc(
                                    (c.name + " " + c.phone).toLowerCase()
                                )}">
                                    <td><strong>${esc(c.name)}</strong></td>
                                    <td>${esc(c.phone)}</td>
                                    <td>${c.visits}</td>
                                    <td class="green">${money(c.spent)}</td>
                                    <td>${money(c.due)}</td>
                                    <td>${button("View", "customer", c.phone)}</td>
                                </tr>
                            `).join("")}
                        </tbody>
                    </table>
                </div>
            ` : '<div class="empty">No customers registered yet.</div>'}
        </div>`;
}

function viewCustomer(phone) {
    const sessions = db.sessions
        .filter(s => s.phone === phone)
        .sort((a,b) => b.start - a.start);

    openModal("Customer visit history", `
        <div class="bill-summary">
            <strong>${esc(sessions[0].name)}</strong>
            <p>${esc(phone)}</p>
        </div>

        ${sessions.map(s => `
            <div class="bill-summary">
                <div class="bill-row">
                    <strong>${getStation(s.station).name}</strong>
                    ${badge(s.status)}
                </div>
                <small>${formatDate(s.start)}</small>
                <div class="bill-row">
                    <span>Amount paid</span>
                    <strong>${money(paidAmount(s))}</strong>
                </div>
            </div>
        `).join("")}
    `, "Done", () => true);
}

// ========================================
// REVENUE ANALYTICS
// ========================================

function revenueChart(from, to) {
    const buckets = [];
    const monthly = to - from > 45 * 24 * HOUR;

    let cursor = new Date(from);

    while (cursor.getTime() < to) {
        const next = new Date(cursor);

        if (monthly) {
            next.setDate(1);
            next.setMonth(next.getMonth() + 1);
        } else {
            next.setDate(next.getDate() + 1);
        }

        const end = Math.min(next.getTime(), to);
        const pool = revenue(cursor.getTime(), end, "pool");
        const ps = revenue(cursor.getTime(), end, "ps");

        buckets.push({
            label: cursor.toLocaleDateString("en-IN",
                monthly ? {month: "short", year: "2-digit"}
                    : {day: "numeric", month: "short"}),
            pool,
            ps
        });

        cursor = next;
    }

    const max = Math.max(1, ...buckets.map(
        b => Math.max(0, b.pool) + Math.max(0, b.ps)
    ));

    return `
        <div class="legend">
            <span><i style="background:var(--accent)"></i>Pool</span>
            <span><i style="background:var(--blue)"></i>PlayStation</span>
        </div>

        <div class="chart">
            ${buckets.map(b => `
                <div class="chart-item"
                    title="${esc(b.label + ": " + money(b.pool + b.ps))}">
                    <small>${money(b.pool + b.ps)}</small>
                    <div class="bar-stack">
                        <div class="bar-ps"
                            style="height:${Math.max(0, b.ps) / max * 150}px">
                        </div>
                        <div class="bar-pool"
                            style="height:${Math.max(0, b.pool) / max * 150}px">
                        </div>
                    </div>
                    <small>${esc(b.label)}</small>
                </div>
            `).join("")}
        </div>

        <small>
            Values include recorded refunds. Bars display positive net revenue.
        </small>`;
}

function analyticsPage() {
    const [from, to] = periodRange(reportPeriod);
    const pool = revenue(from, to, "pool");
    const ps = revenue(from, to, "ps");

    const performance = stations.map(station => ({
        ...station,
        total: paymentRecords()
            .filter(p =>
                p.station === station.id &&
                p.date >= from && p.date < to
            ).reduce((sum,p) => sum + p.amount, 0),
        sessions: db.sessions.filter(s =>
            s.station === station.id &&
            s.start >= from && s.start < to &&
            ["active", "completed"].includes(s.status)
        ).length
    })).sort((a,b) => b.total - a.total);

    return `
        <div class="metrics">
            ${metric("Today", money(periodRevenue("day")), "Today's collections", true)}
            ${metric("Last 7 days", money(periodRevenue("week")), "Rolling weekly revenue")}
            ${metric("This month", money(periodRevenue("month")), "Calendar month")}
            ${metric("This year", money(periodRevenue("year")), "Calendar year")}
        </div>

        <div class="panel">
            <div class="toolbar">
                <h2>Revenue overview</h2>

                <select id="reportPeriod">
                    ${[
                        ["day","Today"],
                        ["week","Last 7 days"],
                        ["month","This month"],
                        ["year","This year"],
                        ["custom","Custom dates"]
                    ].map(([value,label]) => `
                        <option value="${value}"
                            ${reportPeriod === value ? "selected" : ""}>
                            ${label}
                        </option>
                    `).join("")}
                </select>
            </div>

            ${reportPeriod === "custom" ? `
                <div class="form-grid">
                    <label>From
                        <input type="date" id="customFrom"
                            value="${esc(customFrom || dateKey(from))}">
                    </label>
                    <label>To
                        <input type="date" id="customTo"
                            value="${esc(customTo || dateKey(to - 1))}">
                    </label>
                </div>
                ${button("Apply dates", "applyDates")}
            ` : ""}

            <div class="metrics">
                ${metric("Selected revenue", money(pool + ps), "Net payments", true)}
                ${metric("Pool revenue", money(pool), "All pool tables")}
                ${metric("PlayStation revenue", money(ps), "All consoles")}
                ${metric("Unpaid balance", money(totalOutstanding()), "All-time outstanding")}
            </div>

            ${revenueChart(from, to)}
        </div>

        <div class="panel">
            <h2>Station performance</h2>

            <div class="table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th>Station</th>
                            <th>Sessions started</th>
                            <th>Revenue collected</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${performance.map(s => `
                            <tr>
                                <td>${s.name}</td>
                                <td>${s.sessions}</td>
                                <td class="green">${money(s.total)}</td>
                            </tr>
                        `).join("")}
                    </tbody>
                </table>
            </div>
        </div>

        <div class="panel">
            <h2>Payment breakdown</h2>

            ${["Cash","UPI","Card"].map(method => `
                <div class="bill-row">
                    <span>${method}</span>
                    <strong>${money(paymentRecords()
                        .filter(p =>
                            p.method === method &&
                            p.date >= from && p.date < to
                        )
                        .reduce((sum,p) => sum + p.amount, 0)
                    )}</strong>
                </div>
            `).join("")}

            <div class="bill-row">
                <span>Refunds</span>
                <strong>${money(paymentRecords()
                    .filter(p =>
                        p.amount < 0 &&
                        p.date >= from && p.date < to
                    )
                    .reduce((sum,p) => sum + p.amount, 0)
                )}</strong>
            </div>

            <div class="bill-row bill-total">
                <span>Net collections</span>
                <span>${money(pool + ps)}</span>
            </div>

            ${button("Export revenue report", "exportRevenue", "", "primary")}
        </div>`;
}

// ========================================
// SETTINGS AND MAINTENANCE
// ========================================

function settingsPage() {
    return `
        <div class="panel">
            <h2>Café settings</h2>

            <form id="settingsForm">
                <label>Gaming café name
                    <input name="name" maxlength="50"
                        value="${esc(db.settings.name)}" required>
                </label>

                <div class="form-grid">
                    <label>Pool hourly rate (₹)
                        <input name="poolRate" type="number"
                            min="0" step="0.01"
                            value="${db.settings.poolRate}" required>
                    </label>

                    <label>PlayStation hourly rate (₹)
                        <input name="psRate" type="number"
                            min="0" step="0.01"
                            value="${db.settings.psRate}" required>
                    </label>
                </div>

                <button class="primary" type="submit">
                    Save settings
                </button>
            </form>
        </div>

        <div class="panel">
            <h2>Station management</h2>

            ${stations.map(s => `
                <div class="bill-row">
                    <span>${s.name}</span>
                    ${button(
                        db.maintenance.includes(s.id)
                            ? "Enable station" : "Maintenance mode",
                        "maintenance", s.id
                    )}
                </div>
            `).join("")}
        </div>

        <div class="panel">
            <h2>Data management</h2>
            <p>Your records are stored in this browser.</p>

            <br>

            <div class="actions">
                ${button("Export booking CSV", "export")}
                ${button("Download full backup", "backup")}
                ${button("Clear all records", "reset", "", "danger")}
            </div>

            <br>
            <small>
                Download regular backups. Clearing browser storage
                can permanently remove locally saved records.
            </small>
        </div>`;
}

function toggleMaintenance(id) {
    if (db.maintenance.includes(id)) {
        db.maintenance = db.maintenance.filter(x => x !== id);
    } else {
        if (
            activeSession(id) ||
            pendingReservations(id).length
        ) {
            return notify("Complete or cancel existing bookings first.");
        }

        db.maintenance.push(id);
    }

    save();
    render();
    notify("Station status updated.");
}

// ========================================
// PRINTABLE RECEIPT
// ========================================

function printReceipt(id) {
    const s = getSession(id);

    if (!s || s.status !== "completed") return;

    const receipt = window.open("", "_blank", "width=460,height=700");

    if (!receipt) {
        return notify("Allow pop-ups to print the receipt.");
    }

    receipt.document.write(`
        <!DOCTYPE html>
        <html>
        <head>
            <title>PLAYHQ Receipt</title>
            <style>
                body {
                    font-family: monospace;
                    max-width: 360px;
                    margin: 25px auto;
                    padding: 15px;
                    font-size: 13px;
                }
                h1, .center { text-align: center; }
                hr { border: 0; border-top: 1px dashed #555; }
                .line {
                    display: flex;
                    justify-content: space-between;
                    gap: 10px;
                    margin: 10px 0;
                }
                button {
                    width: 100%;
                    padding: 12px;
                    cursor: pointer;
                }
                @media print {
                    button { display: none; }
                }
            </style>
        </head>
        <body>
            <h1>${esc(db.settings.name)}</h1>
            <p class="center">GAMING CAFÉ RECEIPT</p>
            <hr>

            <p>Receipt: ${esc(s.id.toUpperCase())}</p>
            <p>Date: ${formatDate(s.end)}</p>
            <p>Customer: ${esc(s.name)}</p>
            <p>Phone: ${esc(s.phone)}</p>
            <p>Station: ${getStation(s.station).name}</p>
            <p>Duration: ${s.minutes} minutes</p>
            <p>Hourly rate: ${money(s.rate)}</p>

            <hr>

            <div class="line">
                <span>Gaming charges</span>
                <span>${money(s.gaming)}</span>
            </div>

            ${s.extras.map(item => `
                <div class="line">
                    <span>${esc(item.name)} × ${item.qty}</span>
                    <span>${money(item.price * item.qty)}</span>
                </div>
            `).join("")}

            <hr>

            <div class="line">
                <strong>TOTAL</strong>
                <strong>${money(s.total)}</strong>
            </div>

            <div class="line">
                <span>Paid</span>
                <span>${money(paidAmount(s))}</span>
            </div>

            <div class="line">
                <span>Balance due</span>
                <span>${money(dueAmount(s))}</span>
            </div>

            <p class="center">
                ${dueAmount(s) > 0 ? "PAYMENT PENDING" : "PAID"}
            </p>

            <hr>
            <p class="center">Thank you for playing!</p>
            <button onclick="window.print()">Print receipt / Save PDF</button>
        </body>
        </html>`);

    receipt.document.close();
}

// ========================================
// EXPORT CSV AND BACKUP
// ========================================

function downloadFile(content, filename, type) {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);
    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(value) {
    let text = String(value ?? "");

    // Prevent spreadsheet formula injection.
    if (typeof value === "string" &&
        /^\s*[=+\-@]/.test(text)) {
        text = "'" + text;
    }

    return '"' + text.replace(/"/g, '""') + '"';
}

function exportCSV(rows, filename) {
    const content = rows.map(
        row => row.map(csvCell).join(",")
    ).join("\r\n");

    downloadFile(
        "\uFEFF" + content,
        filename,
        "text/csv;charset=utf-8;"
    );

    notify("CSV report downloaded.");
}

function exportBookings() {
    const rows = [[
        "Booking ID", "Customer", "Phone", "Station",
        "Start", "End", "Status", "Hourly Rate",
        "Total Bill", "Amount Paid", "Balance Due"
    ]];

    db.sessions.forEach(s => rows.push([
        s.id,
        s.name,
        s.phone,
        getStation(s.station).name,
        formatDate(s.start),
        s.end ? formatDate(s.end) : "",
        s.status,
        s.rate,
        s.total,
        paidAmount(s),
        dueAmount(s)
    ]));

    exportCSV(rows, `PLAYHQ-bookings-${dateKey(Date.now())}.csv`);
}

function exportRevenue() {
    const [from,to] = periodRange(reportPeriod);

    const rows = [["Date", "Station", "Method", "Amount"]];

    paymentRecords().filter(p =>
        p.date >= from && p.date < to
    ).forEach(p => rows.push([
        formatDate(p.date),
        getStation(p.station).name,
        p.method,
        p.amount
    ]));

    exportCSV(rows, `PLAYHQ-revenue-${dateKey(Date.now())}.csv`);
}

function backupData() {
    downloadFile(
        JSON.stringify(db, null, 2),
        `PLAYHQ-backup-${dateKey(Date.now())}.json`,
        "application/json"
    );

    notify("Full data backup downloaded.");
}

// ========================================
// PAGE RENDERING
// ========================================

const pages = {
    dashboard,
    bookings: bookingsPage,
    history: historyPage,
    customers: customersPage,
    analytics: analyticsPage,
    settings: settingsPage
};

function render() {
    $("pageTitle").textContent =
        currentPage.charAt(0).toUpperCase() + currentPage.slice(1);

    $("brandName").textContent = db.settings.name;

    document.title = db.settings.name + " | Gaming Café Manager";

    document.querySelectorAll(".nav").forEach(nav => {
        nav.classList.toggle(
            "active", nav.dataset.page === currentPage
        );
    });

    $("app").innerHTML = pages[currentPage]();

    const search = $("searchInput");

    if (search) {
        search.oninput = () => {
            const value = search.value.toLowerCase().trim();

            document.querySelectorAll("tr[data-search]")
                .forEach(row => {
                    row.hidden = !row.dataset.search.includes(value);
                });
        };
    }

    const period = $("reportPeriod");

    if (period) {
        period.onchange = () => {
            reportPeriod = period.value;
            render();
        };
    }

    const settingsForm = $("settingsForm");

    if (settingsForm) {
        settingsForm.onsubmit = e => {
            e.preventDefault();

            const data = Object.fromEntries(
                new FormData(settingsForm)
            );

            if (!data.name.trim()) return;

            db.settings = {
                name: data.name.trim(),
                poolRate: Number(data.poolRate),
                psRate: Number(data.psRate)
            };

            save();
            render();
            notify("Settings saved successfully.");
        };
    }

    updateTimers();
}

// ========================================
// GLOBAL EVENT HANDLING
// ========================================

document.addEventListener("click", e => {
    const nav = e.target.closest("[data-page]");

    if (nav) {
        currentPage = nav.dataset.page;
        render();
        return;
    }

    const target = e.target.closest("[data-action]");

    if (!target) return;

    const { action, id } = target.dataset;

    const actions = {
        new: () => newBooking(id),
        start: () => startReservation(id),
        cancel: () => cancelReservation(id),
        checkout: () => checkout(id),
        extend: () => extendSession(id),
        extras: () => addExtras(id),
        collect: () => collectPayment(id),
        customer: () => viewCustomer(id),
        maintenance: () => toggleMaintenance(id),
        receipt: () => printReceipt(id),
        export: exportBookings,
        exportRevenue,
        backup: backupData,

        applyDates: () => {
            const from = $("customFrom").value;
            const to = $("customTo").value;

            if (
                !from || !to || from > to ||
                new Date(to) - new Date(from) > 3660 * 24 * HOUR
            ) {
                return notify("Choose a valid date range of up to 10 years.");
            }

            customFrom = from;
            customTo = to;
            render();
        },

        reset: () => {
            if (
                confirm("Permanently delete all booking and customer records?") &&
                confirm("This cannot be undone. Continue?")
            ) {
                db.sessions = [];
                save();
                render();
                notify("All booking records cleared.");
            }
        }
    };

    actions[action]?.();
});

// ========================================
// REAL-TIME CLOCK AND SESSION TIMERS
// ========================================

function updateTimers() {
    const now = Date.now();

    $("clockTime").textContent =
        new Date(now).toLocaleTimeString("en-IN", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });

    $("clockDate").textContent =
        new Date(now).toLocaleDateString("en-IN", {
            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"
        });

    document.querySelectorAll("[data-timer]").forEach(el => {
        const s = getSession(el.dataset.timer);

        if (s) {
            el.textContent = durationText(now - s.start);
        }
    });

    document.querySelectorAll("[data-livebill]").forEach(el => {
        const s = getSession(el.dataset.livebill);

        if (s) {
            el.textContent = money(estimateBill(s).total);
        }
    });

    document.querySelectorAll("[data-remaining]").forEach(el => {
        const s = getSession(el.dataset.remaining);

        if (!s) return;

        if (!s.duration) {
            el.textContent = "Open-ended session";
            return;
        }

        const remaining = s.start + s.duration * MINUTE - now;

        el.textContent = remaining > 0
            ? "Remaining: " + durationText(remaining)
            : "Time up · Overtime " + durationText(-remaining);

        el.style.color = remaining <= 0 ? "var(--red)" : "";
    });

    db.sessions.forEach(s => {
        if (
            s.status === "active" &&
            s.duration > 0 &&
            now >= s.start + s.duration * MINUTE &&
            !alerted.has(s.id)
        ) {
            alerted.add(s.id);

            notify(
                getStation(s.station).name +
                ": Session time is up!"
            );
        }

        if (
            s.status === "reserved" &&
            now >= s.start &&
            !alerted.has(s.id)
        ) {
            alerted.add(s.id);

            if (currentPage === "dashboard" && !$("modal").open) {
                render();
            }

            notify(
                getStation(s.station).name +
                ": Reservation is due."
            );
        }
    });
}

render();
setInterval(updateTimers, 1000);
