import React, { useMemo, useState } from 'react';
import { localDateString } from '../../lib/api';
import { PeriodStatusBadge } from '../StatusBadge';

export default function LeaveBalanceModal({ period, leaveTypes, onClose, onSave, busy, error }) {
    const isEdit = Boolean(period?.id);
    const currentYear = new Date().getFullYear();
    const today = localDateString();

    const [form, setForm] = useState({
        leave_type_id: period?.leave_type_id ? String(period.leave_type_id) : '',
        max_days: period?.max_days ?? 12,
        issued_date: period?.issued_date ?? today,
        period_start: period?.period_start ?? `${currentYear}-01-01`,
        period_end: period?.period_end ?? `${currentYear}-12-31`,
    });

    const previewStatus = useMemo(() => {
        if (!form.period_end || !form.period_start || !form.issued_date) {
            return { code: 'upcoming', label: 'Belum Berlaku' };
        }
        if (form.period_end < today) {
            return { code: 'expired', label: 'Kedaluwarsa' };
        }
        if (form.issued_date > today || form.period_start > today) {
            return { code: 'upcoming', label: 'Belum Berlaku' };
        }
        return { code: 'active', label: 'Aktif' };
    }, [form.issued_date, form.period_start, form.period_end, today]);

    function update(key, value) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    function handleSubmit(event) {
        event.preventDefault();
        onSave({
            leave_type_id: form.leave_type_id === '' ? null : Number(form.leave_type_id),
            max_days: Number(form.max_days),
            issued_date: form.issued_date,
            period_start: form.period_start,
            period_end: form.period_end,
        }, period?.id);
    }

    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div
                className="modal show d-block"
                role="dialog"
                aria-modal="true"
                aria-labelledby="balance-modal-title"
                onKeyDown={(event) => event.key === 'Escape' && onClose()}
            >
                <div className="modal-dialog modal-dialog-centered">
                    <form className="modal-content" onSubmit={handleSubmit}>
                        <div className="modal-header border-0 pb-1">
                            <div>
                                <span className="text-primary fw-semibold small">SALDO & PERIODE CUTI GLOBAL</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="balance-modal-title">
                                    {isEdit ? 'Perbarui Periode Cuti Global' : 'Tetapkan Periode Cuti Global'}
                                </h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-3">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}

                            <div className="alert alert-info py-2 px-3 small mb-3">
                                Pengaturan ini berlaku secara <strong>global</strong> untuk seluruh karyawan (termasuk karyawan baru yang ditambahkan setelahnya).
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-7">
                                    <label className="form-label fw-semibold small" htmlFor="bal-type">Jenis Cuti (Opsional)</label>
                                    <select
                                        id="bal-type"
                                        className="form-select"
                                        value={form.leave_type_id}
                                        onChange={(event) => update('leave_type_id', event.target.value)}
                                    >
                                        <option value="">Semua Jenis Cuti (Kuota Umum)</option>
                                        {leaveTypes.map((type) => (
                                            <option key={type.id} value={type.id}>{type.name}</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="col-5">
                                    <label className="form-label fw-semibold small" htmlFor="bal-max">Kuota Maksimal (Hari)</label>
                                    <input
                                        id="bal-max"
                                        type="number"
                                        className="form-control"
                                        min="0"
                                        max="365"
                                        value={form.max_days}
                                        onChange={(event) => update('max_days', event.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="mb-3">
                                <label className="form-label fw-semibold small" htmlFor="bal-issued">Tanggal Terbit Saldo Cuti</label>
                                <input
                                    id="bal-issued"
                                    type="date"
                                    className="form-control"
                                    value={form.issued_date}
                                    onChange={(event) => update('issued_date', event.target.value)}
                                    required
                                />
                            </div>

                            <div className="row g-3 mb-3">
                                <div className="col-6">
                                    <label className="form-label fw-semibold small" htmlFor="bal-start">Tanggal Awal Periode</label>
                                    <input
                                        id="bal-start"
                                        type="date"
                                        className="form-control"
                                        value={form.period_start}
                                        onChange={(event) => update('period_start', event.target.value)}
                                        required
                                    />
                                </div>
                                <div className="col-6">
                                    <label className="form-label fw-semibold small" htmlFor="bal-end">Tanggal Akhir Periode</label>
                                    <input
                                        id="bal-end"
                                        type="date"
                                        className="form-control"
                                        min={form.period_start}
                                        value={form.period_end}
                                        onChange={(event) => update('period_end', event.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="rounded-3 bg-light p-3 d-flex justify-content-between align-items-center">
                                <div className="small text-secondary">
                                    Kuota per karyawan: <strong className="text-dark">{form.max_days || 0} hari</strong>
                                </div>
                                <PeriodStatusBadge statusCode={previewStatus.code} status={previewStatus.label} />
                            </div>
                        </div>
                        <div className="modal-footer border-0 pt-0">
                            <button type="button" className="btn btn-light" onClick={onClose}>Batal</button>
                            <button type="submit" className="btn btn-primary px-4" disabled={busy}>
                                {busy ? 'Menyimpan...' : isEdit ? 'Perbarui Periode Global' : 'Simpan Periode Global'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
