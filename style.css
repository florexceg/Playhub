
:root {
    --bg: #0b0e13;
    --panel: #12171f;
    --border: #262e39;
    --accent: #b6f34a;
    --text: #edf1f7;
    --muted: #8a95a6;
    --orange: #ffb65c;
    --red: #ff6b7a;
    --blue: #7da7ff;
}

* {
    margin: 0;
    padding: 0;
    box-sizing: border-box;
}

body {
    background: var(--bg);
    color: var(--text);
    font-family: Inter, "Segoe UI", sans-serif;
    font-size: 14px;
    line-height: 1.6;
    min-height: 100vh;
    color-scheme: dark;
}

button, input, select {
    font: inherit;
}

button {
    cursor: pointer;
    transition: .2s ease;
}

button:hover:not(:disabled) {
    filter: brightness(1.15);
}

button:disabled {
    opacity: .4;
    cursor: not-allowed;
}

button:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
}

small {
    color: var(--muted);
}

[hidden] {
    display: none !important;
}

/* SIDEBAR */

.sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    width: 240px;
    padding: 28px 18px;
    background: #0e1219;
    border-right: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    z-index: 10;
}

.brand {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 45px;
}

.logo {
    width: 44px;
    height: 44px;
    border-radius: 12px;
    background: var(--accent);
    color: #10150a;
    display: grid;
    place-items: center;
    font-size: 27px;
    font-weight: 900;
    flex-shrink: 0;
    box-shadow: 0 0 25px #b6f34225;
}

.brand h2 {
    color: var(--accent);
    font-size: 23px;
    letter-spacing: -1px;
    line-height: 1.2;
    overflow-wrap: anywhere;
}

.brand small {
    font-size: 8px;
    letter-spacing: 1.4px;
}

.nav-label, .eyebrow {
    color: var(--muted);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 2px;
    margin-bottom: 10px;
}

.nav {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    background: transparent;
    color: var(--muted);
    border: 1px solid transparent;
    padding: 12px 14px;
    border-radius: 9px;
    margin-bottom: 5px;
    text-align: left;
}

.nav span {
    width: 22px;
    font-size: 20px;
}

.nav:hover {
    background: var(--panel);
    color: white;
}

.nav.active {
    color: var(--accent);
    background: #b6f34a12;
    border-color: #b6f34a22;
    font-weight: 600;
}

.sidebar-bottom {
    margin-top: auto;
    color: var(--muted);
    font-size: 11px;
}

.online {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 10px;
}

.dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 10px var(--accent);
}

/* MAIN LAYOUT */

.main {
    margin-left: 240px;
    padding: 28px 32px;
    min-height: 100vh;
}

.topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
    margin-bottom: 30px;
}

.topbar h1 {
    font-size: 32px;
    line-height: 1.2;
    letter-spacing: -1.2px;
}

.topbar .eyebrow {
    margin-bottom: 5px;
}

.topbar-right {
    display: flex;
    align-items: center;
    gap: 20px;
}

.clock {
    text-align: right;
}

.clock strong, .clock small {
    display: block;
}

.clock strong {
    font-size: 18px;
    font-variant-numeric: tabular-nums;
}

.hero {
    background: radial-gradient(
        ellipse at top right,
        #b6f34a18,
        transparent 65%
    ), var(--panel);
    border: 1px solid var(--border);
    border-radius: 16px;
    padding: 27px;
    margin-bottom: 24px;
}

.hero h2 {
    font-size: 27px;
    letter-spacing: -.8px;
}

.hero p {
    margin-top: 6px;
    color: var(--muted);
}

.hero .eyebrow {
    color: var(--accent);
}

/* BUTTONS */

.primary, .secondary, .danger, .mini {
    border: 1px solid transparent;
    border-radius: 8px;
    padding: 10px 16px;
    font-weight: 600;
}

.primary {
    background: var(--accent);
    color: #10150a;
}

.secondary, .mini {
    background: #1b222c;
    color: var(--text);
    border-color: var(--border);
}

.danger {
    color: var(--red);
    background: #ff6b7a12;
    border-color: #ff6b7a30;
}

.mini {
    padding: 6px 10px;
    font-size: 12px;
}

.actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 7px;
}

/* DASHBOARD METRICS */

.metrics {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 25px;
}

.metric, .panel, .station {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 14px;
}

.metric {
    padding: 20px;
}

.metric-label {
    color: var(--muted);
    font-size: 12px;
    margin-bottom: 8px;
}

.metric-value {
    font-size: clamp(20px, 2.5vw, 30px);
    font-weight: 750;
    letter-spacing: -1px;
    overflow-wrap: anywhere;
}

.metric small {
    display: block;
    font-size: 11px;
    margin-top: 5px;
}

.green {
    color: var(--accent);
}

/* GAMING STATIONS */

.section-title {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    margin: 24px 0 14px;
}

.section-title h2 {
    font-size: 18px;
}

.station-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 16px;
    margin-bottom: 25px;
}

.station {
    padding: 18px;
    overflow: hidden;
    transition: .2s;
}

.station:hover {
    background: #151c25;
    transform: translateY(-2px);
}

.station.available {
    border-top: 2px solid var(--accent);
}

.station.occupied {
    border-top: 2px solid var(--orange);
}

.station.reserved {
    border-top: 2px solid var(--blue);
}

.station.maintenance {
    border-top: 2px solid var(--red);
}

.station-top, .station-info {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
}

.station-top h3 {
    font-size: 16px;
}

.station-art {
    height: 120px;
    display: grid;
    place-items: center;
    margin: 15px 0;
    background: radial-gradient(
        ellipse,
        #ffffff08,
        transparent 70%
    );
}

.station-art svg {
    width: 155px;
    max-width: 100%;
    height: 105px;
}

.station-info {
    margin-bottom: 12px;
}

.station-customer {
    min-height: 25px;
    font-size: 12px;
    color: var(--muted);
    overflow-wrap: anywhere;
}

.station .primary, .station .secondary {
    width: 100%;
    margin-top: 8px;
}

.station .actions button {
    flex: 1;
}

.timer {
    color: var(--orange);
    font-size: 21px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
}

.status {
    display: inline-flex;
    align-items: center;
    padding: 4px 9px;
    border-radius: 6px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    white-space: nowrap;
}

.status.available,
.status.completed,
.status.paid {
    color: var(--accent);
    background: #b6f34a16;
}

.status.occupied,
.status.active,
.status.pending {
    color: var(--orange);
    background: #ffb65c18;
}

.status.reserved {
    color: var(--blue);
    background: #7da7ff18;
}

.status.maintenance,
.status.cancelled {
    color: var(--red);
    background: #ff6b7a18;
}

/* PANELS AND TABLES */

.panel {
    padding: 22px;
    margin-bottom: 22px;
}

.panel h2 {
    font-size: 18px;
    margin-bottom: 16px;
}

.toolbar {
    display: flex;
    justify-content: space-between;
    align-items: center;
    flex-wrap: wrap;
    gap: 10px;
    margin-bottom: 18px;
}

.table-wrap {
    overflow-x: auto;
}

table {
    width: 100%;
    min-width: 650px;
    border-collapse: collapse;
}

th {
    text-align: left;
    padding: 12px 10px;
    color: var(--muted);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: .7px;
    text-transform: uppercase;
}

td {
    padding: 15px 10px;
    border-top: 1px solid var(--border);
    font-size: 13px;
}

td small {
    display: block;
}

tbody tr:hover {
    background: #ffffff03;
}

.empty {
    text-align: center;
    color: var(--muted);
    padding: 45px 15px;
}

/* FORMS */

input, select {
    width: 100%;
    min-width: 0;
    background: #0c1118;
    border: 1px solid var(--border);
    color: var(--text);
    border-radius: 8px;
    padding: 11px 12px;
    outline: none;
    color-scheme: dark;
}

input:focus, select:focus {
    border-color: var(--accent);
}

input:disabled {
    opacity: .4;
}

.toolbar input, .toolbar select {
    width: auto;
    max-width: 100%;
}

label {
    display: block;
    font-size: 12px;
    color: var(--muted);
    margin-bottom: 14px;
}

label input, label select {
    display: block;
    margin-top: 5px;
}

.form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 14px;
}

.check-label {
    display: flex;
    align-items: center;
    gap: 10px;
}

.check-label input {
    width: auto;
    margin: 0;
    accent-color: var(--accent);
}

.phone-feedback {
    display: flex;
    justify-content: space-between;
    margin: -8px 0 14px;
    font-size: 11px;
    color: var(--muted);
}

.valid {
    color: var(--accent);
}

.error {
    color: var(--red);
}

/* BILLING */

.bill-summary {
    background: #0b1017;
    border: 1px solid var(--border);
    border-radius: 10px;
    padding: 16px;
    margin-bottom: 18px;
}

.bill-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin: 8px 0;
}

.bill-total {
    border-top: 1px solid var(--border);
    padding-top: 10px;
    color: var(--accent);
    font-size: 18px;
    font-weight: 700;
}

.price-preview {
    background: #b6f34a09;
    border: 1px solid #b6f34a30;
    border-radius: 10px;
    padding: 15px;
    margin: 10px 0 16px;
}

.price-preview strong {
    color: var(--accent);
    font-size: 22px;
}

/* ANALYTICS */

.chart {
    display: flex;
    align-items: flex-end;
    gap: 12px;
    height: 235px;
    margin-top: 20px;
    overflow-x: auto;
    padding-bottom: 10px;
}

.chart-item {
    min-width: 48px;
    flex: 1;
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    gap: 6px;
}

.bar-stack {
    width: 70%;
    max-width: 45px;
    border-radius: 5px 5px 0 0;
    overflow: hidden;
}

.bar-pool {
    background: var(--accent);
}

.bar-ps {
    background: var(--blue);
}

.chart-item small {
    font-size: 10px;
    white-space: nowrap;
}

.legend {
    display: flex;
    gap: 18px;
    margin: 10px 0;
    font-size: 12px;
    color: var(--muted);
}

.legend i {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 2px;
    margin-right: 5px;
}

/* POPUP */

dialog {
    width: min(550px, 94vw);
    max-height: 92vh;
    overflow-y: auto;
    margin: auto;
    padding: 24px;
    background: var(--panel);
    color: var(--text);
    border: 1px solid #38414f;
    border-radius: 18px;
}

dialog::backdrop {
    background: #000b;
    backdrop-filter: blur(6px);
}

.modal-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 20px;
}

.close {
    border: none;
    background: transparent;
    color: var(--muted);
    font-size: 29px;
}

.modal-footer {
    display: flex;
    justify-content: flex-end;
    gap: 10px;
    margin-top: 20px;
}

/* NOTIFICATIONS */

#toast {
    position: fixed;
    bottom: 24px;
    right: 24px;
    z-index: 100;
    max-width: min(350px, 90vw);
    padding: 14px 20px;
    border-radius: 10px;
    border: 1px solid var(--accent);
    background: #212b1b;
    color: var(--accent);
    opacity: 0;
    pointer-events: none;
    transform: translateY(15px);
    transition: .25s;
}

#toast.show {
    opacity: 1;
    transform: translateY(0);
}

#modalError {
    color: var(--red);
    font-size: 12px;
    margin-top: 12px;
}

footer {
    color: var(--muted);
    font-size: 11px;
    text-align: center;
    margin-top: 35px;
}

::-webkit-scrollbar {
    width: 7px;
    height: 7px;
}

::-webkit-scrollbar-thumb {
    background: #39434e;
    border-radius: 10px;
}

/* RESPONSIVE DESIGN */

@media (max-width: 1100px) {
    .metrics {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .sidebar {
        width: 205px;
    }

    .main {
        margin-left: 205px;
        padding: 22px;
    }
}

@media (max-width: 760px) {
    .sidebar {
        position: static;
        width: 100%;
        padding: 15px;
    }

    .brand {
        margin-bottom: 16px;
    }

    .nav-label, .sidebar-bottom {
        display: none;
    }

    #navigation {
        display: flex;
        overflow-x: auto;
        gap: 5px;
    }

    .nav {
        flex-shrink: 0;
        width: auto;
        padding: 8px 12px;
    }

    .nav span {
        display: none;
    }

    .main {
        margin-left: 0;
        padding: 16px;
    }

    .clock {
        display: none;
    }

    .topbar h1 {
        font-size: 24px;
    }

    .station-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .metric {
        padding: 15px;
    }
}

@media (max-width: 480px) {
    .station-grid, .form-grid {
        grid-template-columns: 1fr;
    }

    .hero {
        padding: 18px;
    }

    .hero h2 {
        font-size: 23px;
    }

    .panel {
        padding: 15px;
    }

    dialog {
        padding: 18px;
    }

    .topbar .primary {
        font-size: 12px;
        padding: 10px;
    }
}
