import React, { useMemo, useState } from 'react';
import { dateLabel, evaluateLeaveBalance, localDateString, weekdays } from '../lib/api';
import { PeriodStatusBadge } from './StatusBadge';

export default function LeaveModal({ data, leaveTypes, leaveBalances, onClose, onSubmit, busy, error }) {
    const [form, setForm] = useState({
        leave_type_id: leaveTypes[0]?.id ?? '',
        start_date: data?.start ?? '',
        end_date: data?.end ?? data?.start ?? '',
        reason: '',
    });

    const days = useMemo(() => weekdays(form.start_date, form.end_date), [form.start_date, form.end_date]);
    const selectedType = leaveTypes.find((type) => String(type.id) === String(form.leave_type_id));
    const balanceCheck = useMemo(
        () => evaluateLeaveBalance(leaveBalances, selectedType, form.start_date, form.end_date, days),
        [leaveBalances, selectedType, form.start_date, form.end_date, days],
    );

    const matchingBalance = balanceCheck.matchingBalance;
    const canSubmit = !busy && days >= 1 && balanceCheck.valid;

    function update(key, value) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div
                className="modal show d-block"
                role="dialog"
                aria-modal="true"
                aria-labelledby="leave-modal-title"
                onKeyDown={(event) => event.key === 'Escape' && onClose()}
            >
                <div className="modal-dialog modal-dialog-centered">
                    <form
                        className="modal-content"
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (canSubmit) {
                                onSubmit(form);
                            }
                        }}
                    >
                        <div className="modal-header border-0 pb-1">
                            <div>
                                <span className="text-primary fw-semibold small">FORM PENGAJUAN</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="leave-modal-title">Ajukan cuti</h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-3">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}

                            <label className="form-label fw-semibold small" htmlFor="leave-type-select">Jenis cuti</label>
                            <select
                                id="leave-type-select"
                                className="form-select mb-3"
                                value={form.leave_type_id}
                                onChange={(event) => update('leave_type_id', event.target.value)}
                                required
                            >
                                {leaveTypes.map((type) => (
                                    <option value={type.id} key={type.id}>{type.name}</option>
                                ))}
                            </select>

                            <div className="row g-3">
                                <div className="col-6">
                                    <label className="form-label fw-semibold small" htmlFor="leave-start-date">Mulai</label>
                                    <input
                                        id="leave-start-date"
                                        type="date"
                                        className="form-control"
                                        value={form.start_date}
                                        min={localDateString()}
                                        onChange={(event) => update('start_date', event.target.value)}
                                        required
                                    />
                                </div>
                                <div className="col-6">
                                    <label className="form-label fw-semibold small" htmlFor="leave-end-date">Sampai</label>
                                    <input
                                        id="leave-end-date"
                                        type="date"
                                        className="form-control"
                                        value={form.end_date}
                                        min={form.start_date || localDateString()}
                                        onChange={(event) => update('end_date', event.target.value)}
                                        required
                                    />
                                </div>
                            </div>

                            <div className="d-flex align-items-center justify-content-between rounded-3 bg-light px-3 py-2 mt-3 mb-3">
                                <span className="small text-secondary">Hari kerja yang diajukan</span>
                                <span className="fw-bold">{days} hari</span>
                            </div>

                            {selectedType?.deducts_balance && (
                                <div className="balance-check-box rounded-3 p-3 mb-3">
                                    {matchingBalance ? (
                                        <>
                                            <div className="d-flex justify-content-between align-items-center mb-2">
                                                <span className="small fw-semibold text-dark">
                                                    Periode: {dateLabel(matchingBalance.period_start)} s.d. {dateLabel(matchingBalance.period_end)}
                                                </span>
                                                <PeriodStatusBadge
                                                    statusCode={matchingBalance.status_code}
                                                    status={matchingBalance.status}
                                                />
                                            </div>
                                            <div className="small text-secondary d-flex flex-wrap gap-3">
                                                <span>Sisa saldo: <strong className="text-dark">{matchingBalance.remaining_days} hari</strong></span>
                                                <span>Tersedia (setelah pending): <strong className="text-dark">{matchingBalance.available_days} hari</strong></span>
                                                <span>Terbit: {dateLabel(matchingBalance.issued_date)}</span>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="small text-danger fw-semibold">
                                            Belum ada saldo cuti yang tersedia.
                                        </div>
                                    )}
                                    {!balanceCheck.valid && balanceCheck.message && (
                                        <div className="alert alert-warning py-2 px-3 small mt-2 mb-0">
                                            {balanceCheck.message}
                                        </div>
                                    )}
                                </div>
                            )}

                            <label className="form-label fw-semibold small" htmlFor="leave-reason">Alasan</label>
                            <textarea
                                id="leave-reason"
                                className="form-control"
                                rows="3"
                                maxLength="2000"
                                placeholder="Jelaskan alasan pengajuan cuti (minimal 5 karakter)"
                                value={form.reason}
                                onChange={(event) => update('reason', event.target.value)}
                                required
                            />
                        </div>
                        <div className="modal-footer border-0 pt-0">
                            <button type="button" className="btn btn-light" onClick={onClose}>Batal</button>
                            <button type="submit" className="btn btn-primary px-4" disabled={!canSubmit}>
                                {busy ? 'Mengirim...' : 'Kirim pengajuan'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
