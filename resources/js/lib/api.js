const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content ?? '';

export async function api(url, options = {}) {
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
        error.errors = data.errors ?? {};
        throw error;
    }

    return data;
}

export const weekdays = (start, end) => {
    if (!start || !end || end < start) {
        return 0;
    }

    const cursor = new Date(`${start}T12:00:00`);
    const last = new Date(`${end}T12:00:00`);
    let count = 0;

    while (cursor <= last) {
        if (cursor.getDay() !== 0 && cursor.getDay() !== 6) {
            count += 1;
        }
        cursor.setDate(cursor.getDate() + 1);
    }

    return count;
};

export const dateLabel = (value) => {
    if (!value) {
        return '—';
    }

    return new Intl.DateTimeFormat('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    }).format(new Date(`${value}T12:00:00`));
};

export const localDateString = (date = new Date()) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
};

export const previousDay = (value) => {
    const date = new Date(`${value}T12:00:00`);
    date.setDate(date.getDate() - 1);

    return localDateString(date);
};

export function evaluateLeaveBalance(leaveBalances, leaveType, startDate, endDate, requestedDays) {
    if (!leaveType || !leaveType.deducts_balance) {
        return {
            valid: true,
            requiresBalance: false,
            matchingBalance: null,
            message: '',
        };
    }

    const relevant = (leaveBalances ?? [])
        .filter((balance) => balance.leave_type_id === null || String(balance.leave_type_id) === String(leaveType.id))
        .sort((a, b) => {
            const aSpecific = a.leave_type_id !== null ? 0 : 1;
            const bSpecific = b.leave_type_id !== null ? 0 : 1;
            if (aSpecific !== bSpecific) {
                return aSpecific - bSpecific;
            }
            return a.period_end.localeCompare(b.period_end);
        });

    if (relevant.length === 0) {
        return {
            valid: false,
            requiresBalance: true,
            matchingBalance: null,
            message: 'Anda belum memiliki saldo cuti aktif. Silakan hubungi Admin.',
        };
    }

    const today = localDateString();

    if (!startDate || !endDate || endDate < startDate) {
        const primary = relevant.find((b) => b.issued_date <= today && b.period_end >= today) ?? relevant[0];

        return {
            valid: false,
            requiresBalance: true,
            matchingBalance: primary,
            message: 'Pilih tanggal mulai dan tanggal selesai cuti terlebih dahulu.',
        };
    }

    const covering = relevant.filter(
        (balance) => balance.period_start <= startDate && balance.period_end >= endDate,
    );

    if (covering.length === 0) {
        const usable = relevant.find((b) => b.issued_date <= today && b.period_end >= today);
        if (usable) {
            return {
                valid: false,
                requiresBalance: true,
                matchingBalance: usable,
                message: `Tanggal cuti harus berada dalam periode saldo cuti aktif (${dateLabel(usable.period_start)} s.d. ${dateLabel(usable.period_end)}).`,
            };
        }

        const unissued = relevant.find((b) => b.issued_date > today && b.period_end >= today);
        if (unissued) {
            return {
                valid: false,
                requiresBalance: true,
                matchingBalance: unissued,
                message: `Saldo cuti belum terbit (terbit pada ${dateLabel(unissued.issued_date)}).`,
            };
        }

        return {
            valid: false,
            requiresBalance: true,
            matchingBalance: relevant[0],
            message: 'Periode saldo cuti Anda sudah kedaluwarsa.',
        };
    }

    const usableCovering = covering.filter((b) => b.issued_date <= today && b.period_end >= today);
    if (usableCovering.length === 0) {
        const unissued = covering.find((b) => b.issued_date > today);
        if (unissued) {
            return {
                valid: false,
                requiresBalance: true,
                matchingBalance: unissued,
                message: `Saldo cuti untuk periode tersebut belum terbit (terbit pada ${dateLabel(unissued.issued_date)}).`,
            };
        }

        return {
            valid: false,
            requiresBalance: true,
            matchingBalance: covering[0],
            message: 'Periode saldo cuti untuk tanggal tersebut sudah kedaluwarsa.',
        };
    }

    const sufficient = usableCovering.find((b) => requestedDays <= b.available_days);
    const chosen = sufficient ?? usableCovering[0];

    if (requestedDays > chosen.available_days) {
        return {
            valid: false,
            requiresBalance: true,
            matchingBalance: chosen,
            message: `Jumlah hari (${requestedDays} hari) melebihi sisa saldo cuti tersedia (${chosen.available_days} hari).`,
        };
    }

    return {
        valid: true,
        requiresBalance: true,
        matchingBalance: chosen,
        message: '',
    };
}
