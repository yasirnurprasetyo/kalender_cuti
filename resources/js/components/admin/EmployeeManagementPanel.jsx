import React, { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import EmployeeModal from './EmployeeModal';

export default function EmployeeManagementPanel({ onNotify, onDataChanged }) {
    const [employees, setEmployees] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState('');
    const [modalEmployee, setModalEmployee] = useState(null);
    const [busy, setBusy] = useState(false);
    const [formError, setFormError] = useState('');

    async function loadEmployees(currentSearch = search, currentRole = roleFilter) {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (currentSearch.trim() !== '') {
                params.set('search', currentSearch.trim());
            }
            if (currentRole !== '') {
                params.set('role', currentRole);
            }
            const query = params.toString() ? `?${params.toString()}` : '';
            const result = await api(`/api/admin/employees${query}`);
            setEmployees(result.employees ?? []);
            setLoadError('');
        } catch (error) {
            setLoadError(error.message);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        loadEmployees('', '');
    }, []);

    function handleFilterSubmit(event) {
        event.preventDefault();
        loadEmployees(search, roleFilter);
    }

    async function handleSave(payload, employeeId) {
        setBusy(true);
        setFormError('');
        try {
            const isEdit = Boolean(employeeId);
            const result = await api(isEdit ? `/api/admin/employees/${employeeId}` : '/api/admin/employees', {
                method: isEdit ? 'PUT' : 'POST',
                body: JSON.stringify(payload),
            });
            setModalEmployee(null);
            onNotify(result.message);
            await loadEmployees(search, roleFilter);
            onDataChanged?.();
        } catch (error) {
            setFormError(error.message);
        } finally {
            setBusy(false);
        }
    }

    return (
        <section className="panel">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
                <div>
                    <h2 className="panel-title mb-1">Manajemen Karyawan</h2>
                    <p className="small text-secondary mb-0">
                        Kelola akun karyawan dan hak akses Admin dalam sistem cuti.
                    </p>
                </div>
                <button
                    type="button"
                    className="btn btn-primary px-3"
                    onClick={() => {
                        setFormError('');
                        setModalEmployee({});
                    }}
                >
                    + Tambah Karyawan
                </button>
            </div>

            <form className="row g-2 mb-3" onSubmit={handleFilterSubmit}>
                <div className="col-12 col-md-5">
                    <input
                        type="search"
                        className="form-control"
                        placeholder="Cari nama atau email karyawan..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>
                <div className="col-6 col-md-3">
                    <select
                        className="form-select"
                        value={roleFilter}
                        onChange={(event) => {
                            const nextRole = event.target.value;
                            setRoleFilter(nextRole);
                            loadEmployees(search, nextRole);
                        }}
                    >
                        <option value="">Semua Peran</option>
                        <option value="employee">Karyawan</option>
                        <option value="admin">Admin</option>
                    </select>
                </div>
                <div className="col-6 col-md-auto">
                    <button type="submit" className="btn btn-outline-secondary w-100">Cari</button>
                </div>
            </form>

            {loadError && <div className="alert alert-danger py-2 small">{loadError}</div>}

            {loading ? (
                <div className="text-center py-5 text-secondary">Memuat daftar karyawan...</div>
            ) : employees.length === 0 ? (
                <div className="text-center py-5 text-secondary">
                    <div className="fw-semibold text-dark">Tidak ada data karyawan</div>
                    <div className="small mt-1">Tambahkan karyawan baru untuk mulai mengelola kuota cuti.</div>
                </div>
            ) : (
                <div className="table-responsive">
                    <table className="table mb-0">
                        <thead>
                            <tr>
                                <th>Nama</th>
                                <th>Email</th>
                                <th>Peran</th>
                                <th>Kuota Aktif</th>
                                <th>Terpakai</th>
                                <th>Sisa Saldo Aktif</th>
                                <th>Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            {employees.map((employee) => (
                                <tr key={employee.id}>
                                    <td className="fw-semibold text-dark">{employee.name}</td>
                                    <td>{employee.email}</td>
                                    <td>
                                        <span className={`badge rounded-pill ${employee.is_admin ? 'text-bg-primary' : 'text-bg-light text-secondary border'}`}>
                                            {employee.is_admin ? 'Admin' : 'Karyawan'}
                                        </span>
                                    </td>
                                    <td>{employee.active_max_days} hari</td>
                                    <td>{employee.active_used_days} hari</td>
                                    <td className="fw-semibold text-dark">{employee.active_remaining_days} hari</td>
                                    <td>
                                        <button
                                            type="button"
                                            className="btn btn-sm btn-outline-primary"
                                            onClick={() => {
                                                setFormError('');
                                                setModalEmployee(employee);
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

            {modalEmployee !== null && (
                <EmployeeModal
                    key={modalEmployee.id ?? 'new-employee'}
                    employee={modalEmployee}
                    onClose={() => setModalEmployee(null)}
                    onSave={handleSave}
                    busy={busy}
                    error={formError}
                />
            )}
        </section>
    );
}
