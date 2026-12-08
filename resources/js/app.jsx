import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import idLocale from '@fullcalendar/core/locales/id';
import 'bootstrap/dist/js/bootstrap.bundle.min.js';
import { api, dateLabel, localDateString, previousDay } from './lib/api';
import { PeriodStatusBadge, StatusBadge } from './components/StatusBadge';
import LeaveModal from './components/LeaveModal';
import DetailModal from './components/DetailModal';
import EmployeeManagementPanel from './components/admin/EmployeeManagementPanel';
import LeaveBalancePanel from './components/admin/LeaveBalancePanel';
import LeaveApprovalPanel from './components/admin/LeaveApprovalPanel';

const isAdminUser = (user) => Boolean(user?.is_admin || user?.role === 'admin' || user?.role === 'manager');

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
                    <input
                        id="email"
                        type="email"
                        className="form-control mb-3"
                        autoComplete="username"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        required
                    />
                    <label className="form-label fw-semibold small" htmlFor="password">Kata sandi</label>
                    <input
                        id="password"
                        type="password"
                        className="form-control mb-4"
                        autoComplete="current-password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        required
                    />
                    <button className="btn btn-primary w-100 py-2" disabled={busy}>
                        {busy ? 'Memeriksa...' : 'Masuk ke aplikasi'}
                    </button>
                </form>
                <div className="demo-box mt-4">
                    <div className="fw-semibold text-dark mb-1">Akun demo (setelah menjalankan seeder)</div>
                    Admin: admin@cuti.test / password<br />
                    Karyawan: employee@cuti.test / password
                </div>
            </section>
        </main>
    );
}

function BalanceSummarySection({ leaveBalances }) {
    if (!leaveBalances || leaveBalances.length === 0) {
        return (
            <div className="alert alert-warning py-2 px-3 small mb-3">
                Anda belum memiliki saldo cuti aktif. Silakan hubungi Admin untuk penetapan kuota dan periode cuti.
            </div>
        );
    }

    return (
        <div className="balance-banner rounded-3 p-3 mb-3">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2 mb-2">
                <span className="small fw-bold text-dark">Informasi Saldo & Masa Berlaku Cuti Anda</span>
                <span className="small text-secondary">Pengajuan hanya berlaku dalam rentang periode aktif</span>
            </div>
            <div className="row g-2">
                {leaveBalances.map((balance) => (
                    <div className="col-12 col-lg-6" key={balance.id}>
                        <div className="bg-white border rounded-3 px-3 py-2 d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-2">
                            <div>
                                <div className="d-flex align-items-center gap-2 mb-1">
                                    <span className="fw-semibold small text-dark">{balance.leave_type_name}</span>
                                    <PeriodStatusBadge statusCode={balance.status_code} status={balance.status} />
                                </div>
                                <div className="small text-secondary">
                                    Periode: <strong className="text-dark">{dateLabel(balance.period_start)} s.d. {dateLabel(balance.period_end)}</strong>
                                    {' · '}Terbit: {dateLabel(balance.issued_date)}
                                </div>
                            </div>
                            <div className="text-sm-end">
                                <div className="fw-bold text-primary">Sisa {balance.remaining_days} / {balance.max_days} hari</div>
                                <div className="small text-secondary">
                                    Terpakai {balance.used_days} hr
                                    {balance.pending_days > 0 ? ` · Menunggu ${balance.pending_days} hr` : ''}
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Dashboard({ user, onLogout }) {
    const isAdmin = isAdminUser(user);
    const [activeTab, setActiveTab] = useState('calendar');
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

    useEffect(() => {
        refresh();
    }, []);

    const history = data?.history ?? [];
    const leaveBalances = data?.leaveBalances ?? [];
    const activeBalance = data?.activeBalance ?? null;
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
                        <div>
                            <div className="fw-bold">Ruang Cuti</div>
                            <div className="small text-secondary">Leave management</div>
                        </div>
                    </div>
                    <div className="d-flex align-items-center gap-3">
                        <div className="text-end d-none d-sm-block">
                            <div className="fw-semibold small">{user.name}</div>
                            <div className="small text-secondary text-capitalize">{isAdmin ? 'Admin' : 'Karyawan'}</div>
                        </div>
                        <button type="button" className="btn btn-outline-secondary btn-sm" onClick={logout}>Keluar</button>
                    </div>
                </div>
            </header>

            <main className="container-fluid main-content px-3 px-lg-4 py-4">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 mb-4">
                    <div>
                        <div className="text-primary fw-semibold small mb-1">{isAdmin ? 'PANEL ADMIN & DASHBOARD' : 'DASHBOARD KARYAWAN'}</div>
                        <h1 className="h3 fw-bold mb-1">Halo, {user.name.split(' ')[0]}</h1>
                        <p className="welcome-copy mb-0">
                            {isAdmin
                                ? 'Kelola karyawan, kuota saldo cuti, serta persetujuan pengajuan tim.'
                                : 'Pantau sisa saldo cuti, masa berlaku periode, dan ajukan cuti di kalender.'}
                        </p>
                    </div>
                    <button type="button" className="btn btn-primary px-3 py-2" disabled={!data} onClick={() => openApply({})}>
                        <span className="me-2">+</span>Ajukan cuti
                    </button>
                </div>

                {isAdmin && (
                    <ul className="nav nav-pills admin-nav-pills gap-2 mb-4" role="tablist">
                        <li className="nav-item">
                            <button
                                type="button"
                                className={`nav-link ${activeTab === 'calendar' ? 'active' : ''}`}
                                onClick={() => setActiveTab('calendar')}
                            >
                                Kalender & Pengajuan
                            </button>
                        </li>
                        <li className="nav-item">
                            <button
                                type="button"
                                className={`nav-link d-flex align-items-center gap-2 ${activeTab === 'approvals' ? 'active' : ''}`}
                                onClick={() => setActiveTab('approvals')}
                            >
                                Persetujuan Cuti
                                {(data?.pendingCount ?? 0) > 0 && (
                                    <span className={`badge rounded-pill ${activeTab === 'approvals' ? 'bg-white text-primary' : 'text-bg-warning'}`}>
                                        {data.pendingCount}
                                    </span>
                                )}
                            </button>
                        </li>
                        <li className="nav-item">
                            <button
                                type="button"
                                className={`nav-link ${activeTab === 'balances' ? 'active' : ''}`}
                                onClick={() => setActiveTab('balances')}
                            >
                                Saldo & Periode Cuti
                            </button>
                        </li>
                        <li className="nav-item">
                            <button
                                type="button"
                                className={`nav-link ${activeTab === 'employees' ? 'active' : ''}`}
                                onClick={() => setActiveTab('employees')}
                            >
                                Manajemen Karyawan
                            </button>
                        </li>
                    </ul>
                )}

                {notice && (
                    <div className="alert alert-success toast-alert shadow-sm py-2" role="status">
                        {notice}
                        <button type="button" className="btn-close float-end ms-3" aria-label="Tutup" onClick={() => setNotice('')} />
                    </div>
                )}
                {loadError && <div className="alert alert-danger">{loadError}</div>}

                {activeTab === 'calendar' && (
                    <>
                        <div className="row g-3 mb-4">
                            <div className="col-6 col-xl-3">
                                <div className="stat-card d-flex justify-content-between align-items-start">
                                    <div>
                                        <div className="stat-label mb-2">Sisa saldo cuti</div>
                                        <div className="stat-value">
                                            {data?.user.leave_balance ?? 0}
                                            <span className="fs-6 fw-semibold text-secondary ms-1">hari</span>
                                        </div>
                                        {data && (
                                            <div className="small text-secondary mt-1">
                                                Tersedia: {data.user.available_balance} hari
                                            </div>
                                        )}
                                    </div>
                                    <div className="stat-icon">◷</div>
                                </div>
                            </div>
                            <div className="col-6 col-xl-3">
                                <div className="stat-card d-flex justify-content-between align-items-start">
                                    <div>
                                        <div className="stat-label mb-2">Masa berlaku periode</div>
                                        {activeBalance ? (
                                            <>
                                                <div className="fw-bold text-dark small mb-1">
                                                    {dateLabel(activeBalance.period_start)} s.d. {dateLabel(activeBalance.period_end)}
                                                </div>
                                                <PeriodStatusBadge statusCode={activeBalance.status_code} status={activeBalance.status} />
                                            </>
                                        ) : (
                                            <div className="fw-semibold text-secondary small">Belum ada periode aktif</div>
                                        )}
                                    </div>
                                    <div className="stat-icon">📅</div>
                                </div>
                            </div>
                            <div className="col-6 col-xl-3">
                                <div className="stat-card d-flex justify-content-between align-items-start">
                                    <div>
                                        <div className="stat-label mb-2">Pengajuan menunggu</div>
                                        <div className="stat-value">{isAdmin ? data?.pendingCount ?? 0 : myPending}</div>
                                    </div>
                                    <div className="stat-icon">◌</div>
                                </div>
                            </div>
                            <div className="col-6 col-xl-3">
                                <div className="stat-card d-flex justify-content-between align-items-start">
                                    <div>
                                        <div className="stat-label mb-2">{isAdmin ? 'Total pengajuan' : 'Cuti disetujui'}</div>
                                        <div className="stat-value">{isAdmin ? history.length : myApproved}</div>
                                    </div>
                                    <div className="stat-icon">✓</div>
                                </div>
                            </div>
                        </div>

                        <section className="calendar-panel mb-4">
                            <div className="d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3 mb-3">
                                <div>
                                    <h2 className="panel-title mb-1">Kalender cuti</h2>
                                    <p className="small text-secondary mb-0">Pilih atau seret tanggal untuk membuat pengajuan baru.</p>
                                </div>
                                <div className="d-flex flex-wrap gap-3">
                                    {[['#e9a23b', 'Menunggu'], ['#26a269', 'Disetujui'], ['#d84a4a', 'Ditolak']].map(([color, label]) => (
                                        <span className="legend-item d-flex align-items-center gap-2" key={label}>
                                            <i className="legend-dot" style={{ background: color }} />{label}
                                        </span>
                                    ))}
                                </div>
                            </div>

                            <BalanceSummarySection leaveBalances={leaveBalances} />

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
                                    if (data) {
                                        openApply({ start: selection.startStr, end });
                                    }
                                }}
                                dateClick={(info) => {
                                    if (data) {
                                        openApply({ start: info.dateStr, end: info.dateStr });
                                    }
                                }}
                                eventClick={(info) => {
                                    setActionError('');
                                    setSelectedEvent(info.event);
                                }}
                            />
                        </section>

                        <section className="panel">
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <div>
                                    <h2 className="panel-title mb-1">{isAdmin ? 'Riwayat pengajuan tim' : 'Riwayat cuti saya'}</h2>
                                    <p className="small text-secondary mb-0">
                                        {isAdmin ? 'Tinjau dan kelola pengajuan karyawan.' : 'Pantau status seluruh pengajuan Anda.'}
                                    </p>
                                </div>
                                <span className="badge text-bg-light rounded-pill px-3 py-2">{history.length} pengajuan</span>
                            </div>
                            {history.length === 0 ? (
                                <div className="text-center py-5 text-secondary">
                                    <div className="fs-2 mb-2">▤</div>
                                    <div className="fw-semibold text-dark">Belum ada pengajuan</div>
                                    <div className="small mt-1">Pengajuan cuti akan muncul di sini.</div>
                                </div>
                            ) : (
                                <div className="table-responsive">
                                    <table className="table mb-0">
                                        <thead>
                                            <tr>
                                                {isAdmin && <th>Karyawan</th>}
                                                <th>Jenis cuti</th>
                                                <th>Tanggal</th>
                                                <th>Durasi</th>
                                                <th>Status</th>
                                                {isAdmin && <th>Aksi</th>}
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {history.map((item) => (
                                                <tr key={item.id}>
                                                    {isAdmin && <td className="fw-semibold text-dark">{item.employee}</td>}
                                                    <td>{item.leaveType}</td>
                                                    <td>{dateLabel(item.startDate)} – {dateLabel(item.endDate)}</td>
                                                    <td>{item.totalDays} hari</td>
                                                    <td><StatusBadge status={item.status} /></td>
                                                    {isAdmin && (
                                                        <td>
                                                            {item.canReview ? (
                                                                <div className="d-flex gap-2">
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-sm btn-success"
                                                                        disabled={busy}
                                                                        onClick={() => review(item.id, 'approved')}
                                                                    >
                                                                        Setujui
                                                                    </button>
                                                                    <button
                                                                        type="button"
                                                                        className="btn btn-sm btn-outline-danger"
                                                                        disabled={busy}
                                                                        onClick={() => review(item.id, 'rejected')}
                                                                    >
                                                                        Tolak
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <span className="small text-secondary">
                                                                    {item.reviewedBy ? `Ditinjau ${item.reviewedBy}` : '—'}
                                                                </span>
                                                            )}
                                                        </td>
                                                    )}
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </>
                )}

                {isAdmin && activeTab === 'approvals' && (
                    <LeaveApprovalPanel onNotify={setNotice} onDataChanged={refresh} />
                )}

                {isAdmin && activeTab === 'balances' && (
                    <LeaveBalancePanel onNotify={setNotice} onDataChanged={refresh} />
                )}

                {isAdmin && activeTab === 'employees' && (
                    <EmployeeManagementPanel onNotify={setNotice} onDataChanged={refresh} />
                )}
            </main>

            {modal && (
                <LeaveModal
                    key={`${modal.start ?? 'new'}-${modal.end ?? ''}`}
                    data={modal}
                    leaveTypes={data?.leaveTypes ?? []}
                    leaveBalances={leaveBalances}
                    onClose={() => setModal(null)}
                    onSubmit={submitLeave}
                    busy={busy}
                    error={actionError}
                />
            )}
            <DetailModal
                event={selectedEvent}
                error={actionError}
                onClose={() => {
                    setSelectedEvent(null);
                    setActionError('');
                }}
                onReview={review}
                busy={busy}
            />
            {actionError && !modal && !selectedEvent && (
                <div className="alert alert-danger toast-alert">{actionError}</div>
            )}
        </div>
    );
}

function App() {
    const [user, setUser] = useState(null);
    const [checking, setChecking] = useState(true);

    useEffect(() => {
        api('/api/me')
            .then((result) => setUser(result.user))
            .catch((error) => {
                if (error.status !== 401) {
                    console.error(error);
                }
            })
            .finally(() => setChecking(false));
    }, []);

    if (checking) {
        return (
            <div className="min-vh-100 d-flex align-items-center justify-content-center text-secondary">
                Memuat aplikasi...
            </div>
        );
    }

    return user ? <Dashboard user={user} onLogout={() => setUser(null)} /> : <Login onLogin={setUser} />;
}

createRoot(document.getElementById('app')).render(<App />);
