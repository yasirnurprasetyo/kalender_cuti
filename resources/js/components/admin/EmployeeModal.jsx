import React, { useState } from 'react';

export default function EmployeeModal({ employee, onClose, onSave, busy, error }) {
    const isEdit = Boolean(employee?.id);
    const [form, setForm] = useState({
        name: employee?.name ?? '',
        email: employee?.email ?? '',
        role: employee?.is_admin ? 'admin' : (employee?.role ?? 'employee'),
        password: '',
    });

    function update(key, value) {
        setForm((current) => ({ ...current, [key]: value }));
    }

    function handleSubmit(event) {
        event.preventDefault();
        const payload = {
            name: form.name,
            email: form.email,
            role: form.role,
        };
        if (form.password.trim() !== '') {
            payload.password = form.password;
        }
        onSave(payload, employee?.id);
    }

    return (
        <>
            <div className="modal-backdrop-custom" onClick={onClose} />
            <div
                className="modal show d-block"
                role="dialog"
                aria-modal="true"
                aria-labelledby="employee-modal-title"
                onKeyDown={(event) => event.key === 'Escape' && onClose()}
            >
                <div className="modal-dialog modal-dialog-centered">
                    <form className="modal-content" onSubmit={handleSubmit}>
                        <div className="modal-header border-0 pb-1">
                            <div>
                                <span className="text-primary fw-semibold small">MANAJEMEN KARYAWAN</span>
                                <h2 className="modal-title fs-5 fw-bold mt-1" id="employee-modal-title">
                                    {isEdit ? 'Edit Data Karyawan' : 'Tambah Karyawan Baru'}
                                </h2>
                            </div>
                            <button type="button" className="btn-close" aria-label="Tutup" onClick={onClose} />
                        </div>
                        <div className="modal-body pt-3">
                            {error && <div className="alert alert-danger py-2 small">{error}</div>}

                            <div className="mb-3">
                                <label className="form-label fw-semibold small" htmlFor="emp-name">Nama Lengkap</label>
                                <input
                                    id="emp-name"
                                    type="text"
                                    className="form-control"
                                    value={form.name}
                                    onChange={(event) => update('name', event.target.value)}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label fw-semibold small" htmlFor="emp-email">Email</label>
                                <input
                                    id="emp-email"
                                    type="email"
                                    className="form-control"
                                    value={form.email}
                                    onChange={(event) => update('email', event.target.value)}
                                    required
                                />
                            </div>

                            <div className="mb-3">
                                <label className="form-label fw-semibold small" htmlFor="emp-role">Peran (Role)</label>
                                <select
                                    id="emp-role"
                                    className="form-select"
                                    value={form.role}
                                    onChange={(event) => update('role', event.target.value)}
                                    required
                                >
                                    <option value="employee">Karyawan (Employee)</option>
                                    <option value="admin">Admin</option>
                                </select>
                            </div>

                            <div className="mb-1">
                                <label className="form-label fw-semibold small" htmlFor="emp-password">
                                    {isEdit ? 'Kata Sandi Baru (opsional)' : 'Kata Sandi'}
                                </label>
                                <input
                                    id="emp-password"
                                    type="password"
                                    className="form-control"
                                    placeholder={isEdit ? 'Kosongkan jika tidak ingin mengubah kata sandi' : 'Minimal 6 karakter'}
                                    minLength={isEdit && form.password === '' ? undefined : 6}
                                    value={form.password}
                                    onChange={(event) => update('password', event.target.value)}
                                    required={!isEdit}
                                />
                            </div>
                        </div>
                        <div className="modal-footer border-0 pt-0">
                            <button type="button" className="btn btn-light" onClick={onClose}>Batal</button>
                            <button type="submit" className="btn btn-primary px-4" disabled={busy}>
                                {busy ? 'Menyimpan...' : isEdit ? 'Simpan Perubahan' : 'Tambah Karyawan'}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}
