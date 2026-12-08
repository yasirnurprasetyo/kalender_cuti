import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import idLocale from '@fullcalendar/core/locales/id';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';

const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content ?? '';

async function api(url, options = {}) {
    const response = await fetch(url, {
        credentials: 'same-origin',
        headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
            'X-CSRF-TOKEN': csrfToken(),
            ...options.headers,
        },
        ...options,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
        const message = data.message
            || Object.values(data.errors ?? {}).flat()[0]
            || 'Terjadi kesalahan. Silakan coba kembali.';
        const error = new Error(message);
        error.status = response.status;
        throw error;
    }

    return data;
}

const weekdays = (start, end) => {
    if (!start || !end || end < start) return 0;
    const cursor = new Date(`${start}T12:00:00`);
    const last = new Date(`${end}T12:00:00`);
    let count = 0;
    while (cursor <= last) {
        if (cursor.getDay() !== 0 && cursor.getDay() !== 6) count += 1;
        cursor.setDate(cursor.getDate() + 1);
    }
    return count;
};

const dateLabel = (value) => new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric',
}).format(new Date(`${value}T12:00:00`));

const localDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const previousDay = (value) => {
    const date = new Date(`${value}T12:00:00`);
    date.setDate(date.getDate() - 1);
    return localDateString(date);
};

function StatusBadge({ status }) {
    return <span className={`status-badge status-${status}`}>{status}</span>;
}

function Login({ onLogin }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    async function submit(event) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            const result = await api('/api/login', {
                method: 'POST',
                body: JSON.stringify({ email, password }),
            });
            onLogin(result.user);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <main className="login-wrap">
            <section className="login-card">
                <div className="brand-mark login-mark">C</div>
                <p className="text-primary fw-semibold small mb-2">RUANG CUTI · HUMAN RESOURCES</p>
                <h1 className="h3 fw-bold mb-2">Selamat datang</h1>
                <p className="welcome-copy mb-4">Masuk untuk mengelola jadwal dan pengajuan cuti Anda.</p>
                {error && <div className="alert alert-danger py-2 small" role="alert">{error}</div>}
                <form onSubmit={submit}>
                    <label className="form-label fw-semibold small" htmlFor="email">Email</label>
                    <input id="email" type="email" className="form-control mb-3" autoComplete="username"
                        value={email} onChange={(event) => setEmail(event.target.value)} required />
                    <label className="form-label fw-semibold small" htmlFor="password">Kata sandi</label>
                    <input id="password" type="password" className="form-control mb-4" autoComplete="current-password"
                        value={password} onChange={(event) => setPassword(event.target.value)} required />
                    <button className="btn btn-primary w-100 py-2" disabled={busy}>
                        {busy ? 'Memeriksa...' : 'Masuk ke aplikasi'}
                    </button>
                </form>
                <div className="demo-box mt-4">
                    <div className="fw-semibold text-dark mb-1">Akun demo (setelah menjalankan seeder)</div>
                    Manager: manager@cuti.test / password<br />
                    Karyawan: employee@cuti.test / password
                </div>
            </section>
        </main>
    );
}

function LeaveModal({ data, leaveTypes, availableDays, onClose, onSubmit, busy, error }) {
    const [form, setForm] = useState({
        leave_type_id: leaveTypes[0]?.id ?? '',
        start_date: data?.start ?? '',
        end_date: data?.end ?? data?.start ?? '',
        reason: '',
    });
    const days = useMemo(() => weekdays(form.start_date, form.end_date), [form.start_date, form.end_date]);
    const selectedType = leaveTypes.find((type) => String(type.id) === String(form.leave_type_id));
    const exceedsBalance = selectedType?.deducts_balance && days > availableDays;

    function update(key, value) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="leave-modal-title" onKeyDown={(event) => event.key === 'Escape' && onClose()}>
                <div className="modal-dialog modal-dialog-centered">
                    <form className="modal-content" onSubmit={(event) => { event.preventDefault(); onSubmit(form); }}>
                        <div className="modal-header border-0 pb-1">
                            <div>
                                <span className="text-primary fw-semibold small">FORM PENGAJUAN</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="leave-modal-title">Ajukan cuti</h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-3">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}
                            <label className="form-label fw-semibold small">Jenis cuti</label>
                            <select className="form-select mb-3" value={form.leave_type_id}
                                onChange={(event) => update('leave_type_id', event.target.value)} required>
                                {leaveTypes.map((type) => <option value={type.id} key={type.id}>{type.name}</option>)}
                            </select>
                            <div className="row g-3">
                                <div className="col-6">
                                    <label className="form-label fw-semibold small">Mulai</label>
                                    <input type="date" className="form-control" value={form.start_date}
                                        min={localDateString()}
                                        onChange={(event) => update('start_date', event.target.value)} required />
                                </div>
                                <div className="col-6">
                                    <label className="form-label fw-semibold small">Sampai</label>
                                    <input type="date" className="form-control" value={form.end_date}
                                        min={form.start_date || localDateString()}
                                        onChange={(event) => update('end_date', event.target.value)} required />
                                </div>
                            </div>
                            <div className="d-flex align-items-center justify-content-between rounded-3 bg-light px-3 py-2 mt-3 mb-3">
                                <span className="small text-secondary">Hari kerja yang diajukan</span>
                                <span className="fw-bold">{days} hari</span>
                            </div>
                            {selectedType?.deducts_balance && <div className={`small mb-3 ${exceedsBalance ? 'text-danger' : 'text-secondary'}`}>
                                Kuota tersedia: <strong>{availableDays} hari</strong>
                                {exceedsBalance && <div className="mt-1">Jumlah hari melebihi kuota yang tersedia.</div>}
                            </div>}
                            <label className="form-label fw-semibold small">Alasan</label>
                            <textarea className="form-control" rows="3" maxLength="2000"
                                placeholder="Jelaskan alasan pengajuan cuti (minimal 5 karakter)"
                                value={form.reason} onChange={(event) => update('reason', event.target.value)} required />
                        </div>
                        <div className="modal-footer border-0 pt-0">
                            <button type="button" className="btn btn-light" onClick={onClose}>Batal</button>
                            <button type="submit" className="btn btn-primary px-4" disabled={busy || days < 1 || exceedsBalance}>
                                {busy ? 'Mengirim...' : 'Kirim pengajuan'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}

function DetailModal({ event, error, onClose, onReview, busy }) {
    if (!event) return null;
    const props = event.extendedProps;
    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div className="modal show d-block" role="dialog" aria-modal="true" aria-labelledby="detail-modal-title">
                <div className="modal-dialog modal-dialog-centered">
                    <div className="modal-content">
                        <div className="modal-header border-0">
                            <div>
                                <span className="text-primary fw-semibold small">DETAIL PENGAJUAN</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="detail-modal-title">{props.userName || 'Cuti disetujui'}</h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-0">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <span className="text-secondary">{props.leaveType}</span><StatusBadge status={props.status || event.extendedProps.status} />
                            </div>
                            <div className="small text-secondary mb-2">Tanggal</div>
                            <div className="fw-semibold mb-3">{dateLabel(event.startStr)} – {dateLabel(event.endStr ? previousDay(event.endStr) : event.startStr)}</div>
                            <div className="small text-secondary mb-2">Durasi</div>
                            <div className="fw-semibold mb-3">{props.totalDays} hari kerja</div>
                            {props.reason && <><div className="small text-secondary mb-2">Alasan</div><p className="mb-0">{props.reason}</p></>}
                        </div>
                        {props.canReview && <div className="modal-footer border-0 pt-0">
                            <button className="btn btn-outline-danger" disabled={busy} onClick={() => onReview(event.id, 'rejected')}>Tolak</button>
                            <button className="btn btn-primary" disabled={busy} onClick={() => onReview(event.id, 'approved')}>Setujui</button>
                        </div>}
                    </div>
                </div>
            </div>
        </>
    );
}

function Dashboard({ user, onLogout }) {
    const [data, setData] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [modal, setModal] = useState(null);
    const [selectedEvent, setSelectedEvent] = useState(null);
    const [actionError, setActionError] = useState('');
    const [busy, setBusy] = useState(false);
    const [notice, setNotice] = useState('');

    async function refresh() {
        try {
            setData(await api('/api/leave-requests'));
            setLoadError('');
        } catch (error) {
            setLoadError(error.message);
        }
    }

    useEffect(() => { refresh(); }, []);

    const history = data?.history ?? [];
    const myHistory = history.filter((request) => request.userId === user.id);
    const myApproved = myHistory.filter((request) => request.status === 'approved').length;
    const myPending = myHistory.filter((request) => request.status === 'pending').length;

    function openApply(selection) {
        setActionError('');
        setModal(selection);
    }

    async function submitLeave(form) {
        setBusy(true);
        setActionError('');
        try {
            const result = await api('/api/leave-requests', {
                method: 'POST',
                body: JSON.stringify(form),
            });
            setModal(null);
            setNotice(result.message);
            await refresh();
        } catch (error) {
            setActionError(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function review(id, status) {
        setBusy(true);
        setActionError('');
        try {
            const result = await api(`/api/leave-requests/${id}/review`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            setSelectedEvent(null);
            setNotice(result.message);
            await refresh();
        } catch (error) {
            setActionError(error.message);
        } finally {
            setBusy(false);
        }
    }

    async function logout() {
        try {
            await api('/api/logout', { method: 'POST', body: JSON.stringify({}) });
            onLogout();
        } catch (error) {
            setActionError(error.message);
        }
    }

    const calendarEvents = (data?.events ?? []).map((event) => ({
        ...event,
        extendedProps: { ...event.extendedProps, status: event.status },
    }));

    return (
        <div className="app-shell">
            <header className="topbar d-flex align-items-center">
                <div className="container-fluid main-content d-flex align-items-center justify-content-between px-3 px-lg-4">
                    <div className="d-flex align-items-center gap-3">
                        <div className="brand-mark">C</div>
                        <div><div className="fw-bold">Ruang Cuti</div><div className="small text-secondary">Leave management</div></div>
                    </div>
                    <div className="d-flex align-items-center gap-3">
                        <div className="text-end d-none d-sm-block">
                            <div className="fw-semibold small">{user.name}</div>
                            <div className="small text-secondary text-capitalize">{user.role}</div>
                        </div>
                        <button className="btn btn-outline-secondary btn-sm" onClick={logout}>Keluar</button>
                    </div>
                </div>
            </header>

            <main className="container-fluid main-content px-3 px-lg-4 py-4">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 mb-4">
                    <div>
                        <div className="text-primary fw-semibold small mb-1">DASHBOARD</div>
                        <h1 className="h3 fw-bold mb-1">Halo, {user.name.split(' ')[0]} 👋</h1>
                        <p className="welcome-copy mb-0">Atur waktu istirahat dan rencanakan cuti Anda.</p>
                    </div>
                    <button className="btn btn-primary px-3 py-2" disabled={!data} onClick={() => openApply({})}>
                        <span className="me-2">+</span>Ajukan cuti
                    </button>
                </div>

                {notice && <div className="alert alert-success toast-alert shadow-sm py-2" role="status">
                    {notice}<button className="btn-close float-end" aria-label="Tutup" onClick={() => setNotice('')} />
                </div>}
                {loadError && <div className="alert alert-danger">{loadError}</div>}

                <div className="row g-3 mb-4">
                    <div className="col-6 col-xl-3"><div className="stat-card d-flex justify-content-between align-items-start">
                        <div><div className="stat-label mb-2">Sisa kuota cuti</div><div className="stat-value">{data?.user.leave_balance ?? user.leave_balance}<span className="fs-6 fw-semibold text-secondary ms-1">hari</span></div></div><div className="stat-icon">◷</div>
                    </div></div>
                    <div className="col-6 col-xl-3"><div className="stat-card d-flex justify-content-between align-items-start">
                        <div><div className="stat-label mb-2">Pengajuan menunggu</div><div className="stat-value">{user.role === 'manager' ? data?.pendingCount ?? 0 : myPending}</div></div><div className="stat-icon">◌</div>
                    </div></div>
                    <div className="col-6 col-xl-3"><div className="stat-card d-flex justify-content-between align-items-start">
                        <div><div className="stat-label mb-2">Cuti disetujui</div><div className="stat-value">{myApproved}</div></div><div className="stat-icon">✓</div>
                    </div></div>
                    <div className="col-6 col-xl-3"><div className="stat-card d-flex justify-content-between align-items-start">
                        <div><div className="stat-label mb-2">{user.role === 'manager' ? 'Total pengajuan' : 'Riwayat pengajuan'}</div><div className="stat-value">{user.role === 'manager' ? history.length : myHistory.length}</div></div><div className="stat-icon">▤</div>
                    </div></div>
                </div>

                <section className="calendar-panel mb-4">
                    <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3">
                        <div><h2 className="panel-title mb-1">Kalender cuti</h2><p className="small text-secondary mb-0">Pilih atau seret tanggal untuk membuat pengajuan baru.</p></div>
                        <div className="d-flex flex-wrap gap-3">
                            {[['#e9a23b', 'Menunggu'], ['#26a269', 'Disetujui'], ['#d84a4a', 'Ditolak']].map(([color, label]) => <span className="legend-item d-flex align-items-center gap-2" key={label}><i className="legend-dot" style={{ background: color }} />{label}</span>)}
                        </div>
                    </div>
                    <FullCalendar
                        plugins={[dayGridPlugin, interactionPlugin, listPlugin]}
                        initialView="dayGridMonth"
                        locale={idLocale}
                        validRange={{ start: localDateString() }}
                        headerToolbar={{ left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth' }}
                        buttonText={{ today: 'Hari ini', month: 'Bulan', list: 'Daftar' }}
                        selectable
                        selectMirror
                        dayMaxEvents
                        weekends
                        events={calendarEvents}
                        select={(selection) => {
                            const end = previousDay(selection.endStr);
                            if (data) openApply({ start: selection.startStr, end });
                        }}
                        dateClick={(info) => { if (data) openApply({ start: info.dateStr, end: info.dateStr }); }}
                        eventClick={(info) => { setActionError(''); setSelectedEvent(info.event); }}
                    />
                </section>

                <section className="panel">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <div><h2 className="panel-title mb-1">{user.role === 'manager' ? 'Riwayat pengajuan tim' : 'Riwayat cuti saya'}</h2><p className="small text-secondary mb-0">{user.role === 'manager' ? 'Tinjau dan kelola pengajuan karyawan.' : 'Pantau status seluruh pengajuan Anda.'}</p></div>
                        <span className="badge text-bg-light rounded-pill px-3 py-2">{history.length} pengajuan</span>
                    </div>
                    {history.length === 0 ? <div className="text-center py-5 text-secondary">
                        <div className="fs-2 mb-2">▤</div><div className="fw-semibold text-dark">Belum ada pengajuan</div><div className="small mt-1">Pengajuan cuti akan muncul di sini.</div>
                    </div> : <div className="table-responsive">
                        <table className="table mb-0">
                            <thead><tr>{user.role === 'manager' && <th>Karyawan</th>}<th>Jenis cuti</th><th>Tanggal</th><th>Durasi</th><th>Status</th>{user.role === 'manager' && <th>Aksi</th>}</tr></thead>
                            <tbody>{history.map((item) => <tr key={item.id}>
                                {user.role === 'manager' && <td className="fw-semibold text-dark">{item.employee}</td>}
                                <td>{item.leaveType}</td>
                                <td>{dateLabel(item.startDate)} – {dateLabel(item.endDate)}</td>
                                <td>{item.totalDays} hari</td>
                                <td><StatusBadge status={item.status} /></td>
                                {user.role === 'manager' && <td>{item.canReview ? <div className="d-flex gap-2">
                                    <button className="btn btn-sm btn-success" disabled={busy} onClick={() => review(item.id, 'approved')}>Setujui</button>
                                    <button className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => review(item.id, 'rejected')}>Tolak</button>
                                </div> : <span className="small text-secondary">{item.reviewedBy ? `Ditinjau ${item.reviewedBy}` : '—'}</span>}</td>}
                            </tr>)}</tbody>
                        </table>
                    </div>}
                </section>
            </main>

            {modal && <LeaveModal key={`${modal.start ?? 'new'}-${modal.end ?? ''}`} data={modal} leaveTypes={data?.leaveTypes ?? []}
                availableDays={data?.user.available_balance ?? 0}
                onClose={() => setModal(null)} onSubmit={submitLeave} busy={busy} error={actionError} />}
            <DetailModal event={selectedEvent} error={actionError} onClose={() => { setSelectedEvent(null); setActionError(''); }}
                onReview={review} busy={busy} />
            {actionError && !modal && !selectedEvent && <div className="alert alert-danger toast-alert">{actionError}</div>}
        </div>
    );
}

function App() {
    const [user, setUser] = useState(null);
    const [checking, setChecking] = useState(true);

    useEffect(() => {
        api('/api/me')
            .then((result) => setUser(result.user))
            .catch((error) => { if (error.status !== 401) console.error(error); })
            .finally(() => setChecking(false));
    }, []);

    if (checking) return <div className="min-vh-100 d-flex align-items-center justify-content-center text-secondary">Memuat aplikasi...</div>;
    return user ? <Dashboard user={user} onLogout={() => setUser(null)} /> : <Login onLogin={setUser} />;
}

createRoot(document.getElementById('app')).render(<App />);
