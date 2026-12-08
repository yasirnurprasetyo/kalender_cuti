import React from 'react';
import { dateLabel, previousDay } from '../lib/api';
import { StatusBadge } from './StatusBadge';

export default function DetailModal({ event, error, onClose, onReview, busy }) {
    if (!event) {
        return null;
    }

    const props = event.extendedProps;

    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div
                className="modal show d-block"
                role="dialog"
                aria-modal="true"
                aria-labelledby="detail-modal-title"
                onKeyDown={(e) => e.key === 'Escape' && onClose()}
            >
                <div className="modal-dialog modal-dialog-centered">
                    <div className="modal-content">
                        <div className="modal-header border-0">
                            <div>
                                <span className="text-primary fw-semibold small">DETAIL PENGAJUAN</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="detail-modal-title">
                                    {props.userName || 'Cuti disetujui'}
                                </h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-0">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}
                            <div className="d-flex justify-content-between align-items-center mb-3">
                                <span className="text-secondary">{props.leaveType}</span>
                                <StatusBadge status={props.status || event.extendedProps.status} />
                            </div>
                            <div className="small text-secondary mb-2">Tanggal</div>
                            <div className="fw-semibold mb-3">
                                {dateLabel(event.startStr)} – {dateLabel(event.endStr ? previousDay(event.endStr) : event.startStr)}
                            </div>
                            <div className="small text-secondary mb-2">Durasi</div>
                            <div className="fw-semibold mb-3">{props.totalDays} hari kerja</div>
                            {props.reason && (
                                <>
                                    <div className="small text-secondary mb-2">Alasan</div>
                                    <p className="mb-0">{props.reason}</p>
                                </>
                            )}
                        </div>
                        {props.canReview && (
                            <div className="modal-footer border-0 pt-0">
                                <button
                                    type="button"
                                    className="btn btn-outline-danger"
                                    disabled={busy}
                                    onClick={() => onReview(event.id, 'rejected')}
                                >
                                    Tolak
                                </button>
                                <button
                                    type="button"
                                    className="btn btn-primary"
                                    disabled={busy}
                                    onClick={() => onReview(event.id, 'approved')}
                                >
                                    Setujui
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
