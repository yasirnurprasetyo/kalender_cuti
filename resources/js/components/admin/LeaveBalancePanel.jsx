import React, { useEffect, useState } from 'react';
import { api, dateLabel } from '../../lib/api';
import { PeriodStatusBadge } from '../StatusBadge';
import LeaveBalanceModal from './LeaveBalanceModal';

export default function LeaveBalancePanel({ onNotify, onDataChanged }) {
    const [periods, setPeriods] = useState([]);
    const [balances, setBalances] = useState([]);
    const [employees, setEmployees] = useState([]);
    const [leaveTypes, setLeaveTypes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [employeeFilter, setEmployeeFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [modalPeriod, setModalPeriod] = useState(null);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState('');

    async function loadData(userId = employeeFilter, status = statusFilter) {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (userId !== '') {
                params.set('user_id', userId);
            }
            if (status !== '') {
                params.set('status', status);
            }
            const query = params.toString() ? `?${params.toString()}` : '';
            const result = await api(`/api/admin/leave-periods${query}`);
            setPeriods(result.periods ?? []);
            setBalances(result.balances ?? []);
            setEmployees(result.employees ?? []);
            setLeaveTypes(result.leaveTypes ?? []);
            setLoadError('');
        } catch (error) {
            setLoadError(error.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadData('', '');
    }, []);

    async function handleSave(payload, periodId) {
        setBusy(true);
        setFormError('');
        try {
            const isEdit = Boolean(periodId);
            const result = await api(isEdit ? `/api/admin/leave-periods/${periodId}` : '/api/admin/leave-periods', {
                method: isEdit ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });
            setModalPeriod(null);
            onNotify(result.message);
            await loadData(employeeFilter, statusFilter);
            onDataChanged?.();
        } catch (error) {
            setFormError(error.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="d-flex flex-column gap-4">
            <section className="panel">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                    <div>
                        <h2 className="panel-title mb-1">Pengaturan Saldo & Periode Cuti Global</h2>
                        <p className="small text-secondary mb-0">
                            Tetapkan kuota maksimal, tanggal terbit, dan masa berlaku periode secara global untuk seluruh karyawan.
                        </p>
                    </div>
                    <button
                        type="button"
                        className="btn btn-primary px-3"
                        onClick={() => {
                            setFormError('');
                            setModalPeriod({});
                        }}
                    >
                        + Tetapkan Periode Global
                    </button>
                </div>

                {loadError && <div className="alert alert-danger py-2 small">{loadError}</div>}

                {loading ? (
                    <div className="text-center py-4 text-secondary">Memuat periode cuti global...</div>
                ) : periods.length === 0 ? (
                    <div className="text-center py-4 text-secondary">
                        <div className="fw-semibold text-dark">Belum ada periode cuti global</div>
                        <div className="small mt-1">Klik &ldquo;+ Tetapkan Periode Global&rdquo; untuk mengatur kuota seluruh karyawan.</div>
                    </div>
                ) : (
                    <div className="table-responsive">
                        <table className="table mb-0">
                            <thead>
                                <tr>
                                    <th>Jenis Cuti</th>
                                    <th>Kuota Maksimal</th>
                                    <th>Tanggal Terbit</th>
                                    <th>Masa Berlaku Periode</th>
                                    <th>Status Periode</th>
                                    <th>Karyawan Tercakup</th>
                                    <th>Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                {periods.map((period) => (
                                    <tr key={period.id}>
                                        <td className="fw-semibold text-dark">{period.leave_type_name}</td>
                                        <td>{period.max_days} hari</td>
                                        <td>{dateLabel(period.issued_date)}</td>
                                        <td>{dateLabel(period.period_start)} s.d. {dateLabel(period.period_end)}</td>
                                        <td>
                                            <PeriodStatusBadge statusCode={period.status_code} status={period.status} />
                                        </td>
                                        <td>{period.employees_count} karyawan</td>
                                        <td>
                                            <button
                                                type="button"
                                                className="btn btn-sm btn-outline-primary"
                                                onClick={() => {
                                                    setFormError('');
                                                    setModalPeriod(period);
                                                }}
                                            >
                                                Edit
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="panel">
                <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-3">
                    <div>
                        <h2 className="panel-title mb-1">Monitoring Sisa Saldo Karyawan</h2>
                        <p className="small text-secondary mb-0">
                            Pantau sisa saldo, hari terpakai, dan status periode masing-masing karyawan dari pengaturan global.
                        </p>
                    </div>
                    <span className="badge text-bg-light rounded-pill px-3 py-2">{balances.length} entri saldo</span>
                </div>

                <div className="row g-2 mb-3">
                    <div className="col-12 col-md-5">
                        <select
                            className="form-select"
                            value={employeeFilter}
                            onChange={(event) => {
                                const nextUser = event.target.value;
                                setEmployeeFilter(nextUser);
                                loadData(nextUser, statusFilter);
                            }}
                        >
                            <option value="">Semua Karyawan</option>
                            {employees.map((emp) => (
                                <option key={emp.id} value={emp.id}>{emp.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="col-12 col-md-4">
                        <select
                            className="form-select"
                            value={statusFilter}
                            onChange={(event) => {
                                const nextStatus = event.target.value;
                                setStatusFilter(nextStatus);
                                loadData(employeeFilter, nextStatus);
                            }}
                        >
                            <option value="">Semua Status Periode</option>
                            <option value="active">Aktif</option>
                            <option value="upcoming">Belum Berlaku</option>
                            <option value="expired">Kedaluwarsa</option>
                        </select>
                    </div>
                </div>

                {loading ? (
                    <div className="text-center py-5 text-secondary">Memuat monitoring saldo cuti...</div>
                ) : balances.length === 0 ? (
                    <div className="text-center py-5 text-secondary">
                        <div className="fw-semibold text-dark">Belum ada data saldo karyawan</div>
                        <div className="small mt-1">Saldo otomatis dibuat setelah Anda menetapkan periode cuti global.</div>
                    </div>
                ) : (
                    <div className="table-responsive">
                        <table className="table mb-0">
                            <thead>
                                <tr>
                                    <th>Karyawan</th>
                                    <th>Jenis Cuti</th>
                                    <th>Kuota</th>
                                    <th>Terpakai</th>
                                    <th>Sisa Saldo</th>
                                    <th>Tanggal Terbit</th>
                                    <th>Masa Berlaku Periode</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {balances.map((item) => (
                                    <tr key={item.id}>
                                        <td>
                                            <div className="fw-semibold text-dark">{item.user_name}</div>
                                            <div className="small text-secondary">{item.user_email}</div>
                                        </td>
                                        <td>{item.leave_type_name}</td>
                                        <td>{item.max_days} hari</td>
                                        <td>{item.used_days} hari</td>
                                        <td>
                                            <span className="fw-bold text-dark">{item.remaining_days} hari</span>
                                            {item.pending_days > 0 && (
                                                <div className="small text-secondary">({item.pending_days} menunggu)</div>
                                            )}
                                        </td>
                                        <td>{dateLabel(item.issued_date)}</td>
                                        <td>{dateLabel(item.period_start)} s.d. {dateLabel(item.period_end)}</td>
                                        <td>
                                            <PeriodStatusBadge statusCode={item.status_code} status={item.status} />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            {modalPeriod !== null && (
                <LeaveBalanceModal
                    key={modalPeriod.id ?? 'new-global-period'}
                    period={modalPeriod}
                    leaveTypes={leaveTypes}
                    onClose={() => setModalPeriod(null)}
                    onSave={handleSave}
                    busy={busy}
                    error={formError}
                />
            )}
        </div>
    );
}
