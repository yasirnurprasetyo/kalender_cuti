import React from 'react';

const LABELS = {
    pending: 'Menunggu',
    approved: 'Disetujui',
    rejected: 'Ditolak',
    active: 'Aktif',
    upcoming: 'Belum Berlaku',
    expired: 'Kedaluwarsa',
};

export function StatusBadge({ status }) {
    const label = LABELS[status] ?? status;

    return <span className={`status-badge status-${status}`}>{label}</span>;
}

export function PeriodStatusBadge({ statusCode, status }) {
    const code = statusCode || (status === 'Aktif' ? 'active' : status === 'Kedaluwarsa' ? 'expired' : 'upcoming');
    const label = status || LABELS[code] || code;

    return <span className={`status-badge period-${code}`}>{label}</span>;
}
