import React, { useEffect, useState } from 'react';
import { api, dateLabel } from '../../lib/api';
import { StatusBadge } from '../StatusBadge';

export default function LeaveApprovalPanel({ onNotify, onDataChanged }) {
    const [requests, setRequests] = useState([]);
    const [counts, setCounts] = useState({ all: 0, pending: 0, approved: 0, rejected: 0 });
    const [statusFilter, setStatusFilter] = useState('pending');
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [actionError, setActionError] = useState('');
    const [busyId, setBusyId] = useState(null);

    async function loadRequests(status = statusFilter) {
        setLoading(true);
        try {
            const result = await api(`/api/admin/leave-requests?status=${encodeURIComponent(status)}`);
            setRequests(result.requests ?? []);
            setCounts(result.counts ?? { all: 0, pending: 0, approved: 0, rejected: 0 });
            setLoadError('');
        } catch (error) {
            setLoadError(error.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadRequests('pending');
    }, []);

    async function handleReview(id, status) {
        setBusyId(id);
        setActionError('');
        try {
            const result = await api(`/api/admin/leave-requests/${id}/review`, {
                method: 'PATCH',
                body: JSON.stringify({ status }),
            });
            onNotify(result.message);
            await loadRequests(statusFilter);
            onDataChanged?.();
        } catch (error) {
            setActionError(error.message);
        } finally {
            setBusyId(null);
        }
    }

    const tabs = [
        { key: 'pending', label: 'Menunggu', count: counts.pending },
        { key: 'approved', label: 'Disetujui', count: counts.approved },
        { key: 'rejected', label: 'Ditolak', count: counts.rejected },
        { key: 'all', label: 'Semua', count: counts.all },
    ];

    return (
        <section className="panel">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="panel-title mb-1">Panel Persetujuan Cuti</h2>
                    <p className="small text-secondary mb-0">
                        Tinjau pengajuan cuti karyawan. Persetujuan otomatis memotong sisa saldo periode terkait.
                    </p>
                </div>
                <div className="btn-group" role="group" aria-label="Filter status pengajuan">
                    {tabs.map((tab) => (
                        <button
                            key={tab.key}
                            type="button"
                            className={`btn btn-sm ${statusFilter === tab.key ? 'btn-primary' : 'btn-outline-secondary'}`}
                            onClick={() => {
                                setStatusFilter(tab.key);
                                loadRequests(tab.key);
                            }}
                        >
                            {tab.label} ({tab.count})
                        </button>
                    ))}
                </div>
            </div>

            {loadError && <div className="alert alert-danger py-2 small">{loadError}</div>}
            {actionError && <div className="alert alert-danger py-2 small">{actionError}</div>}

            {loading ? (
                <div className="text-center py-5 text-secondary">Memuat daftar pengajuan cuti...</div>
            ) : requests.length === 0 ? (
                <div className="text-center py-5 text-secondary">
                    <div className="fw-semibold text-dark">Tidak ada pengajuan untuk filter ini</div>
                    <div className="small mt-1">Pengajuan cuti karyawan akan muncul di sini saat tersedia.</div>
                </div>
            ) : (
                <div className="table-responsive">
                    <table className="table mb-0">
                        <thead>
                            <tr>
                                <th>Karyawan</th>
                                <th>Jenis Cuti</th>
                                <th>Tanggal</th>
                                <th>Durasi</th>
                                <th>Alasan</th>
                                <th>Saldo Periode</th>
                                <th>Status</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {requests.map((item) => (
                                <tr key={item.id}>
                                    <td>
                                        <div className="fw-semibold text-dark">{item.employee_name}</div>
                                        <div className="small text-secondary">{item.employee_email}</div>
                                    </td>
                                    <td>{item.leave_type_name}</td>
                                    <td>{dateLabel(item.start_date)} – {dateLabel(item.end_date)}</td>
                                    <td className="fw-semibold">{item.total_days} hari</td>
                                    <td style={{ maxWidth: '240px' }}>{item.reason}</td>
                                    <td>
                                        {item.balance ? (
                                            <div className="small">
                                                <div className="fw-semibold text-dark">
                                                    Sisa {item.balance.remaining_days} / {item.balance.max_days} hari
                                                </div>
                                                <div className="text-secondary">
                                                    {dateLabel(item.balance.period_start)} – {dateLabel(item.balance.period_end)}
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="small text-secondary">
                                                {item.deducts_balance ? 'Saldo tidak tertaut' : 'Tidak memotong saldo'}
                                            </span>
                                        )}
                                    </td>
                                    <td><StatusBadge status={item.status} /></td>
                                    <td>
                                        {item.can_review ? (
                                            <div className="d-flex gap-2">
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-success"
                                                    disabled={busyId === item.id}
                                                    onClick={() => handleReview(item.id, 'approved')}
                                                >
                                                    Setujui
                                                </button>
                                                <button
                                                    type="button"
                                                    className="btn btn-sm btn-outline-danger"
                                                    disabled={busyId === item.id}
                                                    onClick={() => handleReview(item.id, 'rejected')}
                                                >
                                                    Tolak
                                                </button>
                                            </div>
                                        ) : (
                                            <span className="small text-secondary">
                                                {item.reviewed_by ? `Oleh ${item.reviewed_by}` : '—'}
                                            </span>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </section>
    );
}
