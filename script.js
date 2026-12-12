
// =============================================
// PLAYHQ V3 - GAMING CAFE MANAGEMENT SYSTEM
// 10-digit phone | Manual timing | No advance
// =============================================

const $ = id => document.getElementById(id);

const MINUTE = 60000;
const HOUR = 3600000;
const STORAGE_KEY = "playhq_v1";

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
        psRate: 100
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

db.settings = {
    ...defaults.settings,
    ...db.settings,
    psRate: 100
};

db.sessions = db.sessions || [];
db.maintenance = db.maintenance || [];

db.sessions.forEach(s => {
    s.payments = s.payments || [];
    s.extras = s.extras || [];
});

let currentPage = "dashboard";
let reportPeriod = "week";
let customFrom = "";
let customTo = "";
let modalHandler = null;
let toastTimer;
let lastDay = "";

const alerted = new Set();


// =============================================
// UTILITIES
// =============================================

const money = n => new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
}).format(Number(n) || 0);

const round = n => Math.round(n * 100) / 100;

const pad = n => String(n).padStart(2, "0");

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

function stationRate(station) {
    return station.type === "pool"
        ? Number(db.settings.poolRate)
        : 100;
}

function rateLabel(station) {
    return station.type === "pool"
        ? `${money(stationRate(station))}/hr per table`
        : "₹100/hr per player";
}

function effectiveRate(station, players) {
    return station.type === "pool"
        ? stationRate(station)
        : 100 * players;
}

function dateKey(value) {
    const d = new Date(value);

    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
}

function dateTimeInput(value, seconds = false) {
    const d = new Date(value);

    return dateKey(d)
        + "T"
        + pad(d.getHours())
        + ":"
        + pad(d.getMinutes())
        + (seconds ? ":" + pad(d.getSeconds()) : "");
}

function formatDate(value) {
    return new Date(value).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}

function durationText(ms) {
    const seconds = Math.floor(Math.max(0, ms) / 1000);

    return [
        Math.floor(seconds / 3600),
        Math.floor(seconds / 60) % 60,
        seconds % 60
    ].map(pad).join(":");
}

function minutesText(minutes) {
    minutes = Math.max(0, Math.round(minutes));

    return `${Math.floor(minutes/60)}h ${minutes%60}m`;
}

function plannedEnd(s) {
    return s.duration
        ? s.start + s.duration * MINUTE
        : Infinity;
}

function activeSession(id) {
    return db.sessions.find(s =>
        s.station === id &&
        s.status === "active"
    );
}

function reservations(id) {
    return db.sessions.filter(s =>
        s.station === id &&
        s.status === "reserved"
    ).sort((a,b) => a.start-b.start);
}

function paidAmount(s) {
    return round(s.payments.reduce(
        (sum,p) => sum + p.amount, 0
    ));
}

function extrasTotal(s) {
    return round(s.extras.reduce(
        (sum,item) => sum + item.price * item.qty, 0
    ));
}

function dueAmount(s) {
    return s.status === "completed"
        ? Math.max(0, round(s.total - paidAmount(s)))
        : 0;
}

function outstanding() {
    return round(db.sessions.reduce(
        (sum,s) => sum + dueAmount(s), 0
    ));
}

function save() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(db)
        );
    } catch {
        alert("Storage failed. Download a backup immediately.");
    }
}

function notify(message) {
    if ($("modal").open) {
        const error = $("modalError");

        if (error) error.textContent = message;
    }

    $("toast").textContent = message;
    $("toast").classList.add("show");

    clearTimeout(toastTimer);

    toastTimer = setTimeout(() => {
        $("toast").classList.remove("show");
    }, 4000);
}

function badge(status) {
    return `<span class="status ${esc(status)}">
        ${esc(status)}
    </span>`;
}

function metric(label, value, caption, green = false) {
    return `
        <div class="metric">

            <div class="metric-label">
                ${esc(label)}
            </div>

            <div class="metric-value ${green ? "green" : ""}">
                ${esc(value)}
            </div>

            <small>${esc(caption)}</small>

        </div>`;
}

function button(text, action, id = "", css = "mini") {
    return `
        <button type="button"
            class="${css}"
            data-action="${action}"
            data-id="${esc(id)}">

            ${esc(text)}

        </button>`;
}

function paymentOptions() {
    return `
        <option value="Cash">Cash</option>
        <option value="UPI">UPI</option>
        <option value="Card">Card</option>
    `;
}

function addPayment(s, amount, method) {
    amount = round(amount);

    if (amount !== 0) {
        s.payments.push({
            amount,
            method,
            date: Date.now()
        });
    }
}


// =============================================
// AUTOMATIC BILLING
// =============================================

function estimateBill(s, end = Date.now()) {

    const minutes = Math.max(
        1,
        Math.ceil((end - s.start) / MINUTE)
    );

    const gaming = round(
        minutes / 60 * s.rate
    );

    const extras = extrasTotal(s);

    return {
        minutes,
        gaming,
        extras,
        total: round(gaming + extras)
    };
}


// =============================================
// REVENUE CALCULATIONS
// =============================================

function periodRange(period) {

    const now = new Date();

    let from = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    );

    let to = new Date(from);

    to.setDate(to.getDate()+1);

    if (period === "week") {
        from.setDate(from.getDate()-6);
    }

    if (period === "month") {
        from = new Date(
            now.getFullYear(), now.getMonth(), 1
        );

        to = new Date(
            now.getFullYear(), now.getMonth()+1, 1
        );
    }

    if (period === "year") {
        from = new Date(now.getFullYear(),0,1);
        to = new Date(now.getFullYear()+1,0,1);
    }

    if (period === "custom" && customFrom && customTo) {
        from = new Date(customFrom+"T00:00");
        to = new Date(customTo+"T00:00");

        to.setDate(to.getDate()+1);
    }

    return [from.getTime(),to.getTime()];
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

function revenue(from,to,type = null) {

    return round(paymentRecords().filter(p =>
        p.date >= from &&
        p.date < to &&
        (!type || p.type === type)
    ).reduce((sum,p) => sum+p.amount,0));
}

function periodRevenue(period) {
    return revenue(...periodRange(period));
}


// =============================================
// GAMING STATION GRAPHICS
// =============================================

function stationArt(type) {

    if (type === "pool") {

        return `
            <svg viewBox="0 0 180 110">

                <rect x="7" y="9" width="166" height="92"
                    rx="12" fill="#584331"/>

                <rect x="17" y="19" width="146" height="72"
                    rx="5" fill="#20674e"/>

                <rect x="22" y="24" width="136" height="62"
                    rx="2" fill="#278562"/>

                ${[
                    [18,20],[90,20],[162,20],
                    [18,90],[90,90],[162,90]
                ].map(([x,y]) => `
                    <circle cx="${x}" cy="${y}"
                        r="7" fill="#0b1511"/>
                `).join("")}

                <circle cx="53" cy="54" r="5" fill="white"/>
                <circle cx="111" cy="54" r="5" fill="#efc452"/>
                <circle cx="121" cy="48" r="5" fill="#e76b69"/>
                <circle cx="121" cy="60" r="5" fill="#25282d"/>

                <path d="M30 74L104 42"
                    stroke="#e2bb81"
                    stroke-width="3"
                    stroke-linecap="round"/>

            </svg>`;
    }

    return `

        <svg viewBox="0 0 180 110">

            <rect x="20" y="6" width="140" height="74"
                rx="6" fill="#303c4f"/>

            <rect x="26" y="12" width="128" height="62"
                rx="3" fill="#172b50"/>

            <path d="M30 62L66 25L94 57L124 23L151 57"
                stroke="#7da7ff"
                stroke-width="3"
                fill="none"/>

            <rect x="85" y="80" width="10" height="11"
                fill="#657288"/>

            <rect x="65" y="91" width="50" height="5"
                rx="2" fill="#657288"/>

            <path d="M65 77C47 74 37 108 55 106
                L76 94H104L125 106
                C143 108 133 74 115 77Z"
                fill="#c3ccda"
                stroke="#39485d"
                stroke-width="2"/>

            <path d="M57 88H73M65 80V96"
                stroke="#283446"
                stroke-width="4"/>

            <circle cx="117" cy="85" r="3" fill="#5e80c5"/>
            <circle cx="125" cy="92" r="3" fill="#5e80c5"/>
            <circle cx="109" cy="92" r="3" fill="#5e80c5"/>

        </svg>`;
}


// =============================================
// STATION CARDS
// =============================================

function stationCard(station) {

    const active = activeSession(station.id);
    const next = reservations(station.id)[0];
    const maintenance = db.maintenance.includes(station.id);

    const status = maintenance
        ? "maintenance"
        : active
            ? "occupied"
            : next && next.start <= Date.now()
                ? "reserved"
                : "available";

    let details = `
        <div class="station-customer">

            ${next
                ? "Next booking: "+formatDate(next.start)
                : "Ready for the next player"}

        </div>`;

    let controls = button(
        "Start / Book session",
        "new",
        station.id,
        "primary"
    );

    if (active) {

        details = `

            <div class="station-customer">

                ${esc(active.name)}
                · ${active.players} player(s)

            </div>

            <small>${esc(active.phone)}</small>

            <div class="station-info">

                <span class="timer"
                    data-timer="${esc(active.id)}">

                    ${durationText(Date.now()-active.start)}

                </span>

                <strong data-livebill="${esc(active.id)}">

                    ${money(estimateBill(active).total)}

                </strong>

            </div>

            <small>
                Started: ${formatDate(active.start)}
            </small>

            <br>

            <small>

                Ends: ${active.duration
                    ? formatDate(plannedEnd(active))
                    : "Open-ended"}

            </small>

            <br>

            <small data-remaining="${esc(active.id)}"></small>
        `;

        controls = `

            <div class="actions">

                ${button("+ Time","extend",active.id)}
                ${button("+ Snacks","extras",active.id)}

            </div>

            ${button(
                "Checkout","checkout",active.id,"primary"
            )}

        `;

    } else if (maintenance) {

        details = `
            <div class="station-customer">
                Temporarily unavailable
            </div>`;

        controls = button(
            "Enable station","maintenance",
            station.id,"secondary"
        );

    } else if (status === "reserved") {

        controls = button(
            "Start reservation","start",next.id,"primary"
        );
    }

    return `

        <article class="station ${status}">

            <div class="station-top">
                <h3>${station.name}</h3>
                ${badge(status)}
            </div>

            <div class="station-art">
                ${stationArt(station.type)}
            </div>

            <div class="station-info">
                <strong>${rateLabel(station)}</strong>
            </div>

            ${details}
            ${controls}

        </article>`;
}


// =============================================
// DASHBOARD
// =============================================

function dashboard() {

    const active = db.sessions.filter(
        s => s.status === "active"
    );

    const today = dateKey(Date.now());

    const customersToday = new Set(
        db.sessions.filter(s =>
            ["active","completed"].includes(s.status) &&
            dateKey(s.start) === today
        ).map(s => s.phone)
    ).size;

    const upcoming = db.sessions.filter(
        s => s.status === "reserved"
    ).sort((a,b) => a.start-b.start).slice(0,5);

    return `

        <div class="hero">

            <div class="eyebrow">CONTROL CENTRE</div>

            <h2>Game on. Business sorted.</h2>

            <p>
                Manage every game, every session and every rupee.
            </p>

        </div>

        <div class="metrics">

            ${metric(
                "Today's revenue",
                money(periodRevenue("day")),
                "Payments collected today",true
            )}

            ${metric(
                "Monthly revenue",
                money(periodRevenue("month")),
                "Current calendar month"
            )}

            ${metric(
                "Active sessions",
                active.length+" / 6",
                "Live station occupancy"
            )}

            ${metric(
                "Today's customers",
                customersToday,
                "Unique customer phone numbers"
            )}

        </div>

        <div class="section-title">
            <h2>Pool tables</h2>
            <small>Fixed table pricing</small>
        </div>

        <div class="station-grid">

            ${stations.filter(s => s.type === "pool")
                .map(stationCard).join("")}

        </div>

        <div class="section-title">
            <h2>PlayStation</h2>
            <small>₹100 per player/hour</small>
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


// =============================================
// MODAL SYSTEM
// =============================================

function openModal(title,body,submit,handler) {

    $("modalTitle").textContent = title;

    $("modalBody").innerHTML = body
        + '<div id="modalError" role="alert"></div>';

    $("modalSubmit").textContent = submit;
    $("modalSubmit").disabled = false;

    modalHandler = handler;

    if (!$("modal").open) {
        $("modal").showModal();
    }
}

$("modalForm").onsubmit = e => {

    e.preventDefault();

    $("modalError").textContent = "";

    const data = Object.fromEntries(
        new FormData(e.currentTarget)
    );

    if (modalHandler && modalHandler(data) !== false) {

        $("modal").close();
        render();
    }
};

$("closeModal").onclick = () => $("modal").close();

$("cancelModal").onclick = () => $("modal").close();

$("modal").addEventListener("close", () => {
    $("modalSubmit").disabled = false;
    render();
});


// =============================================
// DOUBLE BOOKING PREVENTION
// =============================================

function hasConflict(station,start,end,ignore = null) {

    return db.sessions.some(s => {

        if (
            s.id === ignore ||
            s.station !== station ||
            s.status === "cancelled"
        ) return false;

        let existingEnd;

        if (s.status === "completed") {

            existingEnd = s.end;

        } else if (
            ["active","reserved"].includes(s.status)
        ) {

            existingEnd = plannedEnd(s);

            if (
                s.status === "active" &&
                existingEnd <= Date.now()
            ) {
                existingEnd = Infinity;
            }

        } else {
            return false;
        }

        return start < existingEnd && end > s.start;
    });
}


// =============================================
// NEW BOOKING
// =============================================

function newBooking(selected = "") {

    const options = stations
        .filter(s => !db.maintenance.includes(s.id))
        .map(s => `

            <option value="${s.id}"
                ${selected === s.id ? "selected" : ""}>

                ${s.name} — ${rateLabel(s)}

            </option>

        `).join("");

    if (!options) {
        return notify("All stations are under maintenance.");
    }

    openModal("New booking", `

        <label>Gaming station

            <select name="station"
                id="bookingStation" required>

                ${options}

            </select>

        </label>

        <label>Customer phone number

            <input type="tel"
                name="phone"
                id="bookingPhone"
                placeholder="Enter 10-digit mobile number"
                inputmode="numeric"
                pattern="[0-9]{10}"
                minlength="10"
                maxlength="10"
                title="Enter exactly 10 digits"
                required>

        </label>

        <div class="phone-feedback">

            <span id="phoneStatus">
                Enter exactly 10 digits
            </span>

            <span id="phoneCount">0/10</span>

        </div>

        <label>Customer name

            <input name="name"
                id="bookingName"
                placeholder="Enter customer name"
                maxlength="80"
                required>

        </label>

        <div class="form-grid">

            <label>Number of players

                <input type="number"
                    name="players"
                    id="bookingPlayers"
                    min="1"
                    max="20"
                    step="1"
                    value="2"
                    required>

            </label>

            <label>Booking type

                <select name="mode"
                    id="bookingMode">

                    <option value="now">
                        Start session
                    </option>

                    <option value="future">
                        Future reservation
                    </option>

                </select>

            </label>

            <label>Start date and time

                <input type="datetime-local"
                    name="start"
                    id="bookingStart"
                    value="${dateTimeInput(Date.now())}"
                    required>

            </label>

            <label>End date and time

                <input type="datetime-local"
                    name="end"
                    id="bookingEnd"
                    value="${dateTimeInput(Date.now()+HOUR)}"
                    required>

            </label>

        </div>

        <label class="check-label">

            <input type="checkbox"
                name="openEnded"
                id="openEnded">

            Open-ended session

        </label>

        <div class="price-preview">

            <div class="bill-row">
                <span>Hourly charge</span>
                <span id="previewRate">₹0</span>
            </div>

            <div class="bill-row">
                <span>Playing duration</span>
                <span id="previewDuration">0h 0m</span>
            </div>

            <div class="bill-row bill-total">
                <span>Estimated bill</span>
                <strong id="previewTotal">₹0</strong>
            </div>

        </div>

        <small>
            Payment is collected during checkout.
        </small>

    `,"Confirm booking",data => {

        const phone = data.phone;
        const name = data.name.trim();

        if (!/^[0-9]{10}$/.test(phone)) {
            notify("Enter exactly 10 digits.");
            return false;
        }

        if (!name) {
            notify("Enter the customer name.");
            return false;
        }

        const station = getStation(data.station);
        const players = Number(data.players);

        const start = new Date(data.start).getTime();

        const openEnded = data.openEnded === "on";

        const end = openEnded
            ? Infinity
            : new Date(data.end).getTime();

        if (
            !Number.isFinite(start) ||
            (!openEnded && !Number.isFinite(end)) ||
            end <= start
        ) {
            notify("End time must be later than start time.");
            return false;
        }

        const maximum = station.type === "ps" ? 4 : 20;

        if (
            !Number.isInteger(players) ||
            players < 1 ||
            players > maximum
        ) {
            notify(`Choose between 1 and ${maximum} players.`);
            return false;
        }

        if (
            data.mode === "future" &&
            start <= Date.now()
        ) {
            notify("Choose a future start time.");
            return false;
        }

        if (data.mode === "future" && openEnded) {
            notify("Future reservations require an ending time.");
            return false;
        }

        if (
            data.mode === "now" &&
            start > Date.now()
        ) {
            notify("Select Future reservation for future timings.");
            return false;
        }

        if (
            db.maintenance.includes(station.id) ||
            (
                data.mode === "now" &&
                activeSession(station.id)
            ) ||
            hasConflict(station.id,start,end)
        ) {
            notify("This station has an overlapping booking.");
            return false;
        }

        const duration = openEnded
            ? 0
            : (end-start)/MINUTE;

        db.sessions.push({

            id: uid(),

            station: station.id,

            name,
            phone,
            players,

            start,
            duration,

            rate: effectiveRate(station,players),

            status: data.mode === "now"
                ? "active"
                : "reserved",

            extras: [],
            payments: [],

            total: 0,

            created: Date.now()

        });

        save();

        notify("Booking created successfully!");

    });


    // =========================================
    // EXACTLY 10-DIGIT PHONE NUMBER
    // =========================================

    $("bookingPhone").oninput = e => {

        e.target.value = e.target.value
            .replace(/[^0-9]/g,"")
            .slice(0,10);

        const phone = e.target.value;

        $("phoneCount").textContent =
            phone.length+"/10";

        $("phoneStatus").className =
            phone.length === 10 ? "valid" : "";

        $("phoneStatus").textContent =
            phone.length === 10
                ? "Valid phone number"
                : "Enter exactly 10 digits";

        if (phone.length === 10) {

            const previous = db.sessions
                .slice()
                .reverse()
                .find(s => s.phone === phone);

            if (previous) {

                $("bookingName").value = previous.name;

                $("phoneStatus").textContent =
                    "Returning customer recognised!";
            }

        }
    };


    // =========================================
    // LIVE BOOKING PRICE PREVIEW
    // =========================================

    function updatePreview() {

        const station = getStation(
            $("bookingStation").value
        );

        const playerInput = $("bookingPlayers");

        playerInput.max =
            station.type === "ps" ? 4 : 20;

        if (
            Number(playerInput.value) >
            Number(playerInput.max)
        ) {
            playerInput.value = playerInput.max;
        }

        const players = Number(playerInput.value) || 1;

        const rate = effectiveRate(station,players);

        const start = new Date(
            $("bookingStart").value
        ).getTime();

        const end = new Date(
            $("bookingEnd").value
        ).getTime();

        const future = $("bookingMode").value === "future";

        $("openEnded").disabled = future;

        if (future) {
            $("openEnded").checked = false;
        }

        const open = $("openEnded").checked;

        $("bookingEnd").disabled = open;
        $("bookingEnd").required = !open;

        const minutes = Math.max(
            0,
            Math.ceil((end-start)/MINUTE) || 0
        );

        $("previewRate").textContent = money(rate);

        $("previewDuration").textContent = open
            ? "Open-ended"
            : minutesText(minutes);

        $("previewTotal").textContent = open
            ? "Pay at checkout"
            : money(rate*minutes/60);

        $("modalSubmit").disabled =
            !Number.isFinite(start) ||
            (!open && (
                !Number.isFinite(end) ||
                end <= start
            ));
    }

    [
        "bookingStation",
        "bookingPlayers",
        "bookingStart",
        "bookingEnd",
        "bookingMode",
        "openEnded"
    ].forEach(id => {

        $(id).addEventListener("input",updatePreview);

        $(id).addEventListener("change",updatePreview);

    });

    updatePreview();
}


// =============================================
// START FUTURE RESERVATION
// =============================================

function startReservation(id) {

    const s = getSession(id);

    if (!s || s.status !== "reserved") return;

    openModal("Start reserved session",`

        <div class="bill-summary">

            <strong>${esc(s.name)}</strong>

            <p>${getStation(s.station).name}</p>

            <small>
                Reserved for: ${formatDate(s.start)}
            </small>

        </div>

        <label>Actual start time

            <input type="datetime-local"
                name="start"
                value="${dateTimeInput(Date.now())}"
                required>

        </label>

        <label>Planned end time

            <input type="datetime-local"
                name="end"
                value="${dateTimeInput(
                    Date.now()+s.duration*MINUTE
                )}"
                required>

        </label>

    `,"Start session",data => {

        const start = new Date(data.start).getTime();

        const end = new Date(data.end).getTime();

        if (
            !Number.isFinite(start) ||
            !Number.isFinite(end) ||
            start > Date.now() ||
            end <= start
        ) {
            notify("Select valid start and end times.");
            return false;
        }

        if (
            activeSession(s.station) ||
            db.maintenance.includes(s.station) ||
            hasConflict(s.station,start,end,s.id)
        ) {
            notify("The station is currently unavailable.");
            return false;
        }

        s.reservedStart = s.start;

        s.start = start;
        s.duration = (end-start)/MINUTE;

        s.status = "active";

        alerted.delete(s.id);

        save();

        notify("Session started successfully!");

    });
}


// =============================================
// CANCEL RESERVATION
// =============================================

function cancelReservation(id) {

    const s = getSession(id);

    if (!s || s.status !== "reserved") return;

    const paid = paidAmount(s);

    if (!confirm(
        paid > 0
            ? `Cancel and confirm refund of ${money(paid)}?`
            : "Cancel this reservation?"
    )) return;

    // Compatibility with older booking records.

    if (paid > 0) {
        addPayment(s,-paid,"Refund");
    }

    s.status = "cancelled";
    s.cancelledAt = Date.now();

    save();
    render();

    notify("Reservation cancelled.");
}


// =============================================
// MANUAL SESSION EXTENSION
// =============================================

function extendSession(id) {

    const s = getSession(id);

    if (!s || s.status !== "active") return;

    const previousEnd = s.duration
        ? plannedEnd(s)
        : Date.now();

    const newEnd =
        Math.max(previousEnd,Date.now()) + 30*MINUTE;

    openModal("Extend session",`

        <div class="bill-summary">

            <strong>${esc(s.name)}</strong>

            <p>${getStation(s.station).name}</p>

            <small>
                Started: ${formatDate(s.start)}
            </small>

        </div>

        <label>Select new ending date and time

            <input type="datetime-local"
                name="end"
                value="${dateTimeInput(newEnd)}"
                required>

        </label>

        <small>
            Overlapping reservations are checked automatically.
        </small>

    `,"Update end time",data => {

        const end = new Date(data.end).getTime();

        if (
            !Number.isFinite(end) ||
            end <= s.start ||
            end <= Date.now() ||
            (s.duration && end <= plannedEnd(s))
        ) {
            notify("Choose a later ending time.");
            return false;
        }

        if (hasConflict(s.station,s.start,end,s.id)) {
            notify("New timing conflicts with another booking.");
            return false;
        }

        s.duration = (end-s.start)/MINUTE;

        alerted.delete(s.id);

        save();

        notify("Session extended successfully!");

    });
}


// =============================================
// SNACKS AND DRINKS
// =============================================

function addExtras(id) {

    const s = getSession(id);

    if (!s || s.status !== "active") return;

    openModal("Add snacks or drinks",`

        <div class="bill-summary">

            ${s.extras.length ? s.extras.map(item => `

                <div class="bill-row">

                    <span>
                        ${esc(item.name)} × ${item.qty}
                    </span>

                    <strong>
                        ${money(item.price*item.qty)}
                    </strong>

                </div>

            `).join("") : "<small>No extra items added.</small>"}

            <div class="bill-row bill-total">

                <span>Extras total</span>

                <strong>${money(extrasTotal(s))}</strong>

            </div>

        </div>

        <label>Item name

            <input name="item"
                placeholder="Pepsi, chips, water..."
                maxlength="80"
                required>

        </label>

        <div class="form-grid">

            <label>Price per item (₹)

                <input type="number"
                    name="price"
                    min="0"
                    step="0.01"
                    required>

            </label>

            <label>Quantity

                <input type="number"
                    name="qty"
                    value="1"
                    min="1"
                    max="100"
                    required>

            </label>

        </div>

    `,"Add to bill",data => {

        if (!data.item.trim()) {
            notify("Enter an item name.");
            return false;
        }

        s.extras.push({

            name: data.item.trim(),
            price: Number(data.price),
            qty: Number(data.qty)

        });

        save();

        notify("Item added to customer bill!");

    });
}


// =============================================
// CHECKOUT - MANUAL ACTUAL END TIME
// =============================================

function checkout(id) {

    const s = getSession(id);

    if (!s || s.status !== "active") return;

    openModal("Session checkout",`

        <div class="bill-summary">

            <strong>${esc(s.name)}</strong>

            <p>
                ${getStation(s.station).name}
                · ${s.players} player(s)
            </p>

            <small>
                Started: ${formatDate(s.start)}
            </small>

        </div>

        <label>Actual ending date and time

            <input type="datetime-local"
                name="end"
                id="checkoutEnd"
                step="1"
                value="${dateTimeInput(Date.now(),true)}"
                required>

        </label>

        <div class="bill-summary" id="checkoutBill"></div>

        <label>Payment method

            <select name="method">

                ${paymentOptions()}

                <option value="Pending">
                    Pay later
                </option>

            </select>

        </label>

    `,"Complete checkout",data => {

        const end = new Date(data.end).getTime();

        if (
            !Number.isFinite(end) ||
            end < Math.floor(s.start/1000)*1000 ||
            end > Date.now()
        ) {
            notify("Choose a valid actual ending time.");
            return false;
        }

        const actualEnd = Math.max(end,s.start);

        const bill = estimateBill(s,actualEnd);

        const balance = round(
            bill.total-paidAmount(s)
        );

        if (balance < 0) {

            if (data.method === "Pending") {
                notify("Choose a refund payment method.");
                return false;
            }

            if (!confirm(
                `Confirm refund of ${money(-balance)}?`
            )) return false;

            addPayment(s,balance,"Refund - "+data.method);

        } else if (data.method !== "Pending") {

            addPayment(s,balance,data.method);
        }

        s.end = actualEnd;
        s.minutes = bill.minutes;
        s.gaming = bill.gaming;
        s.total = bill.total;

        s.status = "completed";

        save();

        notify("Checkout completed successfully!");

    });

    function updateCheckoutBill() {

        const end = new Date(
            $("checkoutEnd").value
        ).getTime();

        if (
            !Number.isFinite(end) ||
            end < Math.floor(s.start/1000)*1000 ||
            end > Date.now()
        ) {

            $("checkoutBill").innerHTML =
                '<small class="error">Choose a valid ending time.</small>';

            $("modalSubmit").disabled = true;

            return;
        }

        $("modalSubmit").disabled = false;

        const bill = estimateBill(s,Math.max(end,s.start));

        const paid = paidAmount(s);

        const balance = round(bill.total-paid);

        $("checkoutBill").innerHTML = `

            <div class="bill-row">

                <span>Playing duration</span>

                <strong>
                    ${minutesText(bill.minutes)}
                </strong>

            </div>

            <div class="bill-row">

                <span>Hourly rate</span>

                <strong>${money(s.rate)}</strong>

            </div>

            <div class="bill-row">

                <span>Gaming charges</span>

                <strong>${money(bill.gaming)}</strong>

            </div>

            <div class="bill-row">

                <span>Snacks and drinks</span>

                <strong>${money(bill.extras)}</strong>

            </div>

            ${paid > 0 ? `

                <div class="bill-row">

                    <span>Previously paid</span>

                    <strong>${money(paid)}</strong>

                </div>

            ` : ""}

            <div class="bill-row bill-total">

                <span>
                    ${balance < 0 ? "Refund due" : "Total payable"}
                </span>

                <strong>
                    ${money(Math.abs(balance))}
                </strong>

            </div>`;
    }

    $("checkoutEnd").oninput = updateCheckoutBill;

    $("checkoutEnd").onchange = updateCheckoutBill;

    updateCheckoutBill();
}


// =============================================
// COLLECT PENDING PAYMENTS
// =============================================

function collectPayment(id) {

    const s = getSession(id);

    if (!s || dueAmount(s) <= 0) return;

    const due = dueAmount(s);

    openModal("Collect payment",`

        <div class="bill-summary">

            <div class="bill-row bill-total">

                <span>Outstanding amount</span>

                <strong>${money(due)}</strong>

            </div>

        </div>

        <label>Amount received (₹)

            <input type="number"
                name="amount"
                min="0.01"
                max="${due}"
                step="0.01"
                value="${due}"
                required>

        </label>

        <label>Payment method

            <select name="method">
                ${paymentOptions()}
            </select>

        </label>

    `,"Record payment",data => {

        const amount = Number(data.amount);

        if (amount <= 0 || amount > due) {

            notify("Enter a valid payment amount.");

            return false;
        }

        addPayment(s,amount,data.method);

        save();

        notify("Payment recorded successfully!");

    });
}


// =============================================
// BOOKINGS TABLE
// =============================================

function sessionTable(sessions) {

    if (!sessions.length) {

        return `
            <div class="empty">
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
                        <th>Players</th>
                        <th>Start time</th>
                        <th>End time</th>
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
                                button("Start","start",s.id) +
                                button("Cancel","cancel",s.id,"danger");
                        }

                        if (s.status === "active") {

                            controls =
                                button("Checkout","checkout",s.id) +
                                button("+ Time","extend",s.id) +
                                button("+ Snacks","extras",s.id);
                        }

                        if (s.status === "completed") {

                            controls = button(
                                "Receipt","receipt",s.id
                            );

                            if (dueAmount(s) > 0) {

                                controls += button(
                                    "Collect","collect",s.id
                                );
                            }
                        }

                        const amount =
                            s.status === "completed"
                                ? s.total
                                : s.status === "active"
                                    ? estimateBill(s).total
                                    : s.status === "reserved"
                                        ? round(s.rate*s.duration/60)
                                        : 0;

                        const end = s.end
                            ? formatDate(s.end)
                            : s.duration
                                ? formatDate(plannedEnd(s))
                                : "Open-ended";

                        return `

                            <tr data-search="${esc(
                                (
                                    s.name+" "+
                                    s.phone+" "+
                                    getStation(s.station).name
                                ).toLowerCase()
                            )}">

                                <td>

                                    <strong>${esc(s.name)}</strong>

                                    <small>${esc(s.phone)}</small>

                                </td>

                                <td>${getStation(s.station).name}</td>

                                <td>${s.players}</td>

                                <td>${formatDate(s.start)}</td>

                                <td>${end}</td>

                                <td>

                                    <span ${s.status === "active"
                                        ? `data-livebill="${esc(s.id)}"`
                                        : ""}>

                                        ${money(amount)}

                                    </span>

                                    ${dueAmount(s) > 0 ? `

                                        <small class="error">
                                            Due: ${money(dueAmount(s))}
                                        </small>

                                    ` : ""}

                                </td>

                                <td>${badge(s.status)}</td>

                                <td>

                                    <div class="actions">
                                        ${controls}
                                    </div>

                                </td>

                            </tr>`;

                    }).join("")}

                </tbody>

            </table>

        </div>`;
}


// =============================================
// BOOKINGS PAGE
// =============================================

function bookingsPage() {

    const sessions = db.sessions.filter(s =>
        ["active","reserved"].includes(s.status)
    ).sort((a,b) => a.start-b.start);

    return `

        <div class="panel">

            <div class="toolbar">

                <input id="searchInput"
                    placeholder="Search customer or station...">

                ${button(
                    "+ New booking","new","","primary"
                )}

            </div>

            ${sessionTable(sessions)}

        </div>`;
}


// =============================================
// HISTORY PAGE
// =============================================

function historyPage() {

    const sessions = db.sessions.filter(s =>
        ["completed","cancelled"].includes(s.status)
    ).sort((a,b) => b.start-a.start);

    return `

        <div class="panel">

            <div class="toolbar">

                <input id="searchInput"
                    placeholder="Search booking history...">

                ${button("Export CSV","export")}

            </div>

            ${sessionTable(sessions)}

        </div>`;
}


// =============================================
// CUSTOMER RECORDS
// =============================================

function customerRecords() {

    const customers = new Map();

    db.sessions.slice()
        .sort((a,b) => a.created-b.created)
        .forEach(s => {

            if (!customers.has(s.phone)) {

                customers.set(s.phone,{

                    name: s.name,
                    phone: s.phone,
                    visits: 0,
                    spent: 0,
                    due: 0

                });
            }

            const c = customers.get(s.phone);

            c.name = s.name;

            if (
                ["active","completed"].includes(s.status)
            ) {
                c.visits++;
            }

            c.spent += paidAmount(s);
            c.due += dueAmount(s);

        });

    return [...customers.values()].sort(
        (a,b) => b.spent-a.spent
    );
}

function customersPage() {

    const customers = customerRecords();

    return `

        <div class="metrics">

            ${metric(
                "Total customers",
                customers.length,
                "Registered customers"
            )}

            ${metric(
                "Repeat customers",
                customers.filter(c => c.visits > 1).length,
                "Returning players"
            )}

            ${metric(
                "Outstanding payments",
                money(outstanding()),
                "Pending collections"
            )}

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
                                <th>Name</th>
                                <th>Phone</th>
                                <th>Visits</th>
                                <th>Total spent</th>
                                <th>Outstanding</th>
                                <th>History</th>
                            </tr>

                        </thead>

                        <tbody>

                            ${customers.map(c => `

                                <tr data-search="${esc(
                                    (c.name+" "+c.phone).toLowerCase()
                                )}">

                                    <td>${esc(c.name)}</td>

                                    <td>${esc(c.phone)}</td>

                                    <td>${c.visits}</td>

                                    <td class="green">
                                        ${money(c.spent)}
                                    </td>

                                    <td>${money(c.due)}</td>

                                    <td>
                                        ${button("View","customer",c.phone)}
                                    </td>

                                </tr>

                            `).join("")}

                        </tbody>

                    </table>

                </div>

            ` : '<div class="empty">No customers yet.</div>'}

        </div>`;
}

function viewCustomer(phone) {

    const sessions = db.sessions.filter(
        s => s.phone === phone
    ).sort((a,b) => b.start-a.start);

    if (!sessions.length) return;

    openModal("Customer history",`

        <div class="bill-summary">

            <strong>${esc(sessions[0].name)}</strong>

            <p>${esc(phone)}</p>

        </div>

        ${sessions.map(s => `

            <div class="bill-summary">

                <div class="bill-row">

                    <strong>
                        ${getStation(s.station).name}
                    </strong>

                    ${badge(s.status)}

                </div>

                <small>${formatDate(s.start)}</small>

                <div class="bill-row">

                    <span>Players</span>

                    <strong>${s.players}</strong>

                </div>

                <div class="bill-row">

                    <span>Amount paid</span>

                    <strong>${money(paidAmount(s))}</strong>

                </div>

            </div>

        `).join("")}

    `,"Done",() => true);
}


// =============================================
// REVENUE CHART
// =============================================

function revenueChart(from,to) {

    const buckets = [];

    const monthly = to-from > 45*24*HOUR;

    let cursor = new Date(from);

    while (cursor.getTime() < to) {

        const next = new Date(cursor);

        if (monthly) {

            next.setDate(1);

            next.setMonth(next.getMonth()+1);

        } else {

            next.setDate(next.getDate()+1);
        }

        const end = Math.min(next.getTime(),to);

        buckets.push({

            label: cursor.toLocaleDateString(
                "en-IN",
                monthly
                    ? {month:"short",year:"2-digit"}
                    : {day:"numeric",month:"short"}
            ),

            pool: revenue(cursor.getTime(),end,"pool"),

            ps: revenue(cursor.getTime(),end,"ps")

        });

        cursor = next;
    }

    const max = Math.max(
        1,
        ...buckets.map(b =>
            Math.max(0,b.pool)+Math.max(0,b.ps)
        )
    );

    return `

        <div class="legend">

            <span>
                <i style="background:var(--accent)"></i>
                Pool
            </span>

            <span>
                <i style="background:var(--blue)"></i>
                PlayStation
            </span>

        </div>

        <div class="chart">

            ${buckets.map(b => `

                <div class="chart-item">

                    <small>${money(b.pool+b.ps)}</small>

                    <div class="bar-stack">

                        <div class="bar-ps"
                            style="height:${Math.max(0,b.ps)/max*160}px">
                        </div>

                        <div class="bar-pool"
                            style="height:${Math.max(0,b.pool)/max*160}px">
                        </div>

                    </div>

                    <small>${esc(b.label)}</small>

                </div>

            `).join("")}

        </div>

        <small>Bars show positive net collections.</small>`;
}


// =============================================
// ANALYTICS PAGE
// =============================================

function analyticsPage() {

    const [from,to] = periodRange(reportPeriod);

    const pool = revenue(from,to,"pool");

    const ps = revenue(from,to,"ps");

    const records = paymentRecords().filter(p =>
        p.date >= from && p.date < to
    );

    const performance = stations.map(station => ({

        ...station,

        count: db.sessions.filter(s =>

            s.station === station.id &&
            s.start >= from &&
            s.start < to &&
            ["active","completed"].includes(s.status)

        ).length,

        total: records.filter(
            p => p.station === station.id
        ).reduce((sum,p) => sum+p.amount,0)

    })).sort((a,b) => b.total-a.total);

    return `

        <div class="metrics">

            ${metric(
                "Today",
                money(periodRevenue("day")),
                "Today's revenue",true
            )}

            ${metric(
                "Last 7 days",
                money(periodRevenue("week")),
                "Weekly revenue"
            )}

            ${metric(
                "This month",
                money(periodRevenue("month")),
                "Monthly revenue"
            )}

            ${metric(
                "This year",
                money(periodRevenue("year")),
                "Annual revenue"
            )}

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
                    ].map(([v,l]) => `

                        <option value="${v}"
                            ${reportPeriod === v ? "selected" : ""}>

                            ${l}

                        </option>

                    `).join("")}

                </select>

            </div>

            ${reportPeriod === "custom" ? `

                <div class="form-grid">

                    <label>From

                        <input type="date"
                            id="customFrom"
                            value="${esc(customFrom || dateKey(from))}">

                    </label>

                    <label>To

                        <input type="date"
                            id="customTo"
                            value="${esc(customTo || dateKey(to-1))}">

                    </label>

                </div>

                ${button("Apply dates","applyDates")}

                <br><br>

            ` : ""}

            <div class="metrics">

                ${metric(
                    "Selected revenue",
                    money(pool+ps),
                    "Net collections",true
                )}

                ${metric(
                    "Pool revenue",
                    money(pool),
                    "All pool tables"
                )}

                ${metric(
                    "PS revenue",
                    money(ps),
                    "All PlayStations"
                )}

                ${metric(
                    "Outstanding",
                    money(outstanding()),
                    "All pending payments"
                )}

            </div>

            ${revenueChart(from,to)}

        </div>

        <div class="panel">

            <h2>Station performance</h2>

            <div class="table-wrap">

                <table>

                    <thead>

                        <tr>
                            <th>Station</th>
                            <th>Sessions</th>
                            <th>Revenue</th>
                        </tr>

                    </thead>

                    <tbody>

                        ${performance.map(s => `

                            <tr>

                                <td>${s.name}</td>

                                <td>${s.count}</td>

                                <td class="green">
                                    ${money(s.total)}
                                </td>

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

                    <strong>

                        ${money(records.filter(
                            p => p.method === method
                        ).reduce((sum,p) => sum+p.amount,0))}

                    </strong>

                </div>

            `).join("")}

            <div class="bill-row">

                <span>Refunds</span>

                <strong>

                    ${money(records.filter(
                        p => p.amount < 0
                    ).reduce((sum,p) => sum+p.amount,0))}

                </strong>

            </div>

            <div class="bill-row bill-total">

                <span>Net collections</span>

                <strong>${money(pool+ps)}</strong>

            </div>

            ${button(
                "Export revenue report",
                "exportRevenue","","primary"
            )}

        </div>`;
}


// =============================================
// SETTINGS PAGE
// =============================================

function settingsPage() {

    return `

        <div class="panel">

            <h2>Cafe settings</h2>

            <form id="settingsForm">

                <label>Gaming cafe name

                    <input name="name"
                        value="${esc(db.settings.name)}"
                        maxlength="50"
                        required>

                </label>

                <div class="form-grid">

                    <label>Pool rate per table/hour (₹)

                        <input type="number"
                            name="poolRate"
                            value="${db.settings.poolRate}"
                            min="0"
                            step="0.01"
                            required>

                    </label>

                    <label>PS rate per player/hour (₹)

                        <input value="100" readonly>

                    </label>

                </div>

                <button class="primary" type="submit">

                    Save settings

                </button>

            </form>

        </div>

        <div class="panel">

            <h2>Pricing policy</h2>

            <div class="bill-row">

                <span>Pool table</span>

                <strong>
                    ${money(db.settings.poolRate)}/hour
                </strong>

            </div>

            ${[1,2,3,4].map(n => `

                <div class="bill-row">

                    <span>PS — ${n} player(s)</span>

                    <strong>${money(n*100)}/hour</strong>

                </div>

            `).join("")}

            <div class="bill-row">

                <span>Payment collection</span>

                <strong class="green">
                    During checkout
                </strong>

            </div>

        </div>

        <div class="panel">

            <h2>Station management</h2>

            ${stations.map(s => `

                <div class="bill-row">

                    <span>${s.name}</span>

                    ${button(

                        db.maintenance.includes(s.id)
                            ? "Enable station"
                            : "Maintenance mode",

                        "maintenance",s.id

                    )}

                </div>

            `).join("")}

        </div>

        <div class="panel">

            <h2>Data management</h2>

            <p>
                Records are stored locally in this browser.
                Download regular backups.
            </p>

            <br>

            <div class="actions">

                ${button("Export bookings","export")}

                ${button("Download backup","backup")}

                ${button("Clear all records","reset","","danger")}

            </div>

        </div>`;
}

function toggleMaintenance(id) {

    if (db.maintenance.includes(id)) {

        db.maintenance = db.maintenance.filter(
            x => x !== id
        );

    } else {

        if (activeSession(id) || reservations(id).length) {

            return notify(
                "Complete or cancel existing bookings first."
            );
        }

        db.maintenance.push(id);
    }

    save();
    render();

    notify("Station status updated.");
}


// =============================================
// PRINTABLE RECEIPT
// =============================================

function printReceipt(id) {

    const s = getSession(id);

    if (!s || s.status !== "completed") return;

    const w = window.open(
        "","_blank","width=460,height=700"
    );

    if (!w) {
        return notify("Allow pop-ups to print receipts.");
    }

    w.document.write(`

        <!DOCTYPE html>

        <html>

        <head>

            <title>Receipt - ${esc(db.settings.name)}</title>

            <style>

                body {
                    font-family: monospace;
                    max-width: 360px;
                    margin: 25px auto;
                    padding: 15px;
                    font-size: 13px;
                    color: black;
                    background: white;
                }

                h1,.center {
                    text-align: center;
                }

                hr {
                    border: 0;
                    border-top: 1px dashed #555;
                }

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
                    button {
                        display: none;
                    }
                }

            </style>

        </head>

        <body>

            <h1>${esc(db.settings.name)}</h1>

            <p class="center">
                GAMING CAFE RECEIPT
            </p>

            <hr>

            <p>Receipt: ${esc(s.id.toUpperCase())}</p>

            <p>Customer: ${esc(s.name)}</p>

            <p>Phone: ${esc(s.phone)}</p>

            <p>Station: ${getStation(s.station).name}</p>

            <p>Players: ${s.players}</p>

            <hr>

            <p>Start: ${formatDate(s.start)}</p>

            <p>End: ${formatDate(s.end)}</p>

            <p>Duration: ${minutesText(s.minutes)}</p>

            <p>Hourly rate: ${money(s.rate)}</p>

            <hr>

            <div class="line">

                <span>Gaming charges</span>

                <span>${money(s.gaming)}</span>

            </div>

            ${s.extras.map(item => `

                <div class="line">

                    <span>
                        ${esc(item.name)} × ${item.qty}
                    </span>

                    <span>
                        ${money(item.price*item.qty)}
                    </span>

                </div>

            `).join("")}

            <hr>

            <div class="line">

                <strong>TOTAL</strong>

                <strong>${money(s.total)}</strong>

            </div>

            <div class="line">

                <span>Amount paid</span>

                <span>${money(paidAmount(s))}</span>

            </div>

            <div class="line">

                <span>Balance due</span>

                <span>${money(dueAmount(s))}</span>

            </div>

            <p class="center">

                ${dueAmount(s)>0
                    ? "PAYMENT PENDING"
                    : "PAID"}

            </p>

            <hr>

            <p class="center">
                Thank you for playing!
            </p>

            <button onclick="window.print()">

                Print receipt / Save PDF

            </button>

        </body>

        </html>`);

    w.document.close();
}


// =============================================
// FILE DOWNLOADS AND EXPORTS
// =============================================

function downloadFile(content,filename,type) {

    const blob = new Blob([content],{type});

    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");

    a.href = url;
    a.download = filename;

    document.body.appendChild(a);

    a.click();
    a.remove();

    setTimeout(() => URL.revokeObjectURL(url),1000);
}

function csvCell(value) {

    let text = String(value ?? "");

    // Prevent spreadsheet formula injection.

    if (
        typeof value === "string" &&
        /^\s*[=+\-@]/.test(text)
    ) {
        text = "'"+text;
    }

    return '"'+text.replace(/"/g,'""')+'"';
}

function exportCSV(rows,filename) {

    const content = rows.map(
        row => row.map(csvCell).join(",")
    ).join("\r\n");

    downloadFile(
        "\uFEFF"+content,
        filename,
        "text/csv;charset=utf-8;"
    );

    notify("CSV report downloaded.");
}

function exportBookings() {

    const rows = [[

        "Booking ID",
        "Customer",
        "Phone",
        "Station",
        "Players",
        "Start",
        "Planned End",
        "Actual End",
        "Duration Minutes",
        "Status",
        "Hourly Rate",
        "Gaming Charges",
        "Snacks",
        "Total",
        "Paid",
        "Due"

    ]];

    db.sessions.forEach(s => rows.push([

        s.id,

        s.name,

        s.phone,

        getStation(s.station).name,

        s.players,

        formatDate(s.start),

        s.duration ? formatDate(plannedEnd(s)) : "",

        s.end ? formatDate(s.end) : "",

        s.minutes ?? s.duration,

        s.status,

        s.rate,

        s.gaming ?? "",

        extrasTotal(s),

        s.total,

        paidAmount(s),

        dueAmount(s)

    ]));

    exportCSV(
        rows,
        `PLAYHQ-bookings-${dateKey(Date.now())}.csv`
    );
}

function exportRevenue() {

    const [from,to] = periodRange(reportPeriod);

    const rows = [[
        "Date",
        "Station",
        "Payment Method",
        "Amount"
    ]];

    paymentRecords().filter(p =>

        p.date >= from && p.date < to

    ).forEach(p => rows.push([

        formatDate(p.date),

        getStation(p.station).name,

        p.method,

        p.amount

    ]));

    exportCSV(
        rows,
        `PLAYHQ-revenue-${dateKey(Date.now())}.csv`
    );
}

function backupData() {

    downloadFile(

        JSON.stringify(db,null,2),

        `PLAYHQ-backup-${dateKey(Date.now())}.json`,

        "application/json"

    );

    notify("Full backup downloaded.");
}


// =============================================
// PAGE RENDERING
// =============================================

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
        currentPage.charAt(0).toUpperCase()
        + currentPage.slice(1);

    $("brandName").textContent =
        db.settings.name;

    document.title = db.settings.name
        + " | Gaming Cafe Manager";

    document.querySelectorAll(".nav")
        .forEach(nav => {

            nav.classList.toggle(
                "active",
                nav.dataset.page === currentPage
            );

        });

    $("app").innerHTML = pages[currentPage]();

    lastDay = dateKey(Date.now());

    const search = $("searchInput");

    if (search) {

        search.oninput = () => {

            const value = search.value
                .toLowerCase().trim();

            document.querySelectorAll("tr[data-search]")
                .forEach(row => {

                    row.hidden =
                        !row.dataset.search.includes(value);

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

                psRate: 100

            };

            save();
            render();

            notify("Settings saved successfully!");

        };
    }

    updateTimers();
}


// =============================================
// GLOBAL BUTTON EVENTS
// =============================================

document.addEventListener("click",e => {

    const nav = e.target.closest("[data-page]");

    if (nav) {

        currentPage = nav.dataset.page;

        render();

        return;
    }

    const target = e.target.closest("[data-action]");

    if (!target) return;

    const {action,id} = target.dataset;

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
                !from ||
                !to ||
                from > to ||
                new Date(to)-new Date(from) > 3660*24*HOUR
            ) {

                return notify("Choose a valid date range.");
            }

            customFrom = from;

            customTo = to;

            render();

        },

        reset: () => {

            if (

                confirm(
                    "Permanently delete all booking and customer records?"
                ) &&

                confirm(
                    "This cannot be undone. Continue?"
                )

            ) {

                db.sessions = [];

                alerted.clear();

                save();
                render();

                notify("All booking records cleared.");

            }
        }

    };

    actions[action]?.();

});


// =============================================
// LIVE CLOCK, SESSION TIMERS AND ALERTS
// =============================================

function updateTimers() {

    const now = Date.now();

    $("clockTime").textContent =
        new Date(now).toLocaleTimeString("en-IN",{

            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: true

        });

    $("clockDate").textContent =
        new Date(now).toLocaleDateString("en-IN",{

            weekday: "short",
            day: "numeric",
            month: "short",
            year: "numeric"

        });

    document.querySelectorAll("[data-timer]")
        .forEach(el => {

            const s = getSession(el.dataset.timer);

            if (s) {

                el.textContent =
                    durationText(now-s.start);

            }

        });

    document.querySelectorAll("[data-livebill]")
        .forEach(el => {

            const s = getSession(el.dataset.livebill);

            if (s) {

                el.textContent =
                    money(estimateBill(s,now).total);

            }

        });

    document.querySelectorAll("[data-remaining]")
        .forEach(el => {

            const s = getSession(el.dataset.remaining);

            if (!s) return;

            if (!s.duration) {

                el.textContent = "Open-ended session";

                return;
            }

            const remaining = plannedEnd(s)-now;

            el.textContent = remaining > 0

                ? "Remaining: "+durationText(remaining)

                : "Time up · Overtime "+durationText(-remaining);

            el.style.color = remaining <= 0

                ? "var(--red)"

                : "var(--muted)";

        });

    let refreshDashboard = false;

    db.sessions.forEach(s => {

        if (

            s.status === "active" &&
            s.duration &&
            now >= plannedEnd(s) &&
            !alerted.has(s.id)

        ) {

            alerted.add(s.id);

            notify(

                getStation(s.station).name
                + ": Session time is up!"

            );
        }

        if (

            s.status === "reserved" &&
            now >= s.start &&
            !alerted.has(s.id)

        ) {

            alerted.add(s.id);

            refreshDashboard = true;

            notify(

                getStation(s.station).name
                + ": Reservation is due!"

            );
        }

    });

    if (

        !$("modal").open &&

        (

            (refreshDashboard && currentPage === "dashboard") ||

            dateKey(now) !== lastDay

        )

    ) {

        render();
    }
}


// =============================================
// INITIALISE APPLICATION
// =============================================

render();

setInterval(updateTimers,1000);

console.log("PLAYHQ V3 loaded successfully.");
