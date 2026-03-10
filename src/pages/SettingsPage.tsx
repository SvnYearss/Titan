import { useEffect, useState } from 'react';
import { Plus, Trash2, Download, Upload, Database } from 'lucide-react';
import { useAccountStore } from '../stores/useAccountStore';

export default function SettingsPage() {
    const { accounts, fetchAccounts, createAccount, deleteAccount } = useAccountStore();
    const [activeTab, setActiveTab] = useState<'accounts' | 'backup'>('accounts');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [formData, setFormData] = useState({
        name: '',
        type: 'asset' as 'asset' | 'liability' | 'equity' | 'income' | 'expense',
        parentId: '',
        currency: 'MYR',
    });

    useEffect(() => {
        fetchAccounts();
    }, []);

    async function handleCreateAccount(e: React.FormEvent) {
        e.preventDefault();
        try {
            await createAccount({
                name: formData.name,
                type: formData.type,
                parent_id: formData.parentId || undefined,
                currency: formData.currency,
            });
            setIsModalOpen(false);
            setFormData({ name: '', type: 'asset', parentId: '', currency: 'MYR' });
        } catch (error) {
            alert('Failed to create account: ' + (error as Error).message);
        }
    }

    async function handleDeleteAccount(id: string, name: string) {
        if (confirm(`Delete account "${name}"? If it has transactions, it will be archived instead.`)) {
            try {
                await deleteAccount(id);
            } catch (error) {
                alert('Failed to delete account: ' + (error as Error).message);
            }
        }
    }

    async function handleExport() {
        try {
            const result = await window.electron.exportDatabase();
            if (result.success) {
                alert('Database exported successfully to ' + result.filePath);
            }
        } catch (error) {
            alert('Export failed: ' + (error as Error).message);
        }
    }

    async function handleImport() {
        if (confirm('Importing a database will overwrite your current data. Continue?')) {
            try {
                const result = await window.electron.importDatabase();
                if (result.success) {
                    alert('Database imported successfully. The app will reload.');
                    window.location.reload();
                }
            } catch (error) {
                alert('Import failed: ' + (error as Error).message);
            }
        }
    }

    async function handleReset() {
        if (confirm('DANGER: This will permanently DELETE ALL DATA. This action cannot be undone. Are you sure?')) {
            try {
                const result = await window.electron.resetDatabase();
                if (result.success) {
                    alert('Database has been reset. The app will reload.');
                    window.location.reload();
                } else {
                    alert('Reset failed: ' + result.error);
                }
            } catch (error) {
                alert('Reset failed: ' + (error as Error).message);
            }
        }
    }

    const tabs = [
        { id: 'accounts', label: 'Account Management', icon: Database },
        { id: 'backup', label: 'Data Backup', icon: Download },
    ];

    const accountTypeLabels = {
        asset: 'Asset',
        liability: 'Liability',
        equity: 'Equity',
        income: 'Income',
        expense: 'Expense',
    };

    return (
        <div className="animate-fadeIn">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-4xl font-bold gradient-text">Settings</h1>
                <p className="text-slate-400 mt-2">System Configuration & Data Management</p>
            </div>

            {/* Tabs */}
            <div className="flex gap-4 mb-6">
                {tabs.map((tab) => {
                    const Icon = tab.icon;
                    return (
                        <button
                            key={tab.id}
                            onClick={() => setActiveTab(tab.id as any)}
                            className={`
                flex items-center gap-2 px-6 py-3 rounded-xl font-medium transition-all
                ${activeTab === tab.id
                                    ? 'bg-gradient-to-r from-primary-500/20 to-primary-600/20 text-primary-400 border border-primary-500/30 shadow-lg shadow-primary-500/10'
                                    : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-slate-700/50 hover:bg-slate-700/50'
                                }
              `}
                        >
                            <Icon size={18} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Account Management */}
            {activeTab === 'accounts' && (
                <div className="space-y-6">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                        <p className="text-slate-300">Manage account categories, supports multi-level classification</p>
                        <button
                            onClick={() => setIsModalOpen(true)}
                            className="btn-premium flex items-center gap-2 text-white px-6 py-3 rounded-xl font-medium shadow-2xl shadow-primary-500/40 hover:scale-105 transition-all"
                        >
                            <Plus size={20} />
                            New Account
                        </button>
                    </div>

                    {/* Account List */}
                    <div className="glass-strong rounded-xl border border-slate-800/50 overflow-hidden shadow-2xl">
                        <div className="p-6 border-b border-slate-800/50">
                            <h2 className="text-xl font-semibold text-slate-100">All Accounts</h2>
                        </div>

                        <div className="overflow-x-auto">
                            <table>
                                <thead>
                                    <tr>
                                        <th>Account Name</th>
                                        <th>Type</th>
                                        <th>Currency</th>
                                        <th>Balance</th>
                                        <th>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {accounts.map((account) => (
                                        <tr key={account.id} className="hover:bg-slate-800/30 transition-colors">
                                            <td className="font-medium">{account.name}</td>
                                            <td>
                                                <span className="bg-slate-700/50 text-slate-300 px-2 py-1 rounded text-sm">
                                                    {accountTypeLabels[account.type]}
                                                </span>
                                            </td>
                                            <td>{account.currency}</td>
                                            <td className={account.balance >= 0 ? 'text-green-400' : 'text-red-400'}>
                                                RM {account.balance.toFixed(2)}
                                            </td>
                                            <td>
                                                <button
                                                    onClick={() => handleDeleteAccount(account.id, account.name)}
                                                    className="text-red-400 hover:text-red-300 transition-colors hover:scale-110"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* Data Backup */}
            {activeTab === 'backup' && (
                <div className="space-y-6">
                    <p className="text-slate-300">Export or import database files</p>

                    <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-lg flex gap-3 text-yellow-200 text-sm">
                        <Database size={20} />
                        <p>Tip: Regular backups are recommended before performing major import operations.</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {/* Export Data */}
                        <div className="glass-strong rounded-xl p-6 border border-slate-800/50 hover:scale-105 transition-transform">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-lg bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg">
                                    <Download className="text-white" size={24} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-100">Export Data</h3>
                                    <p className="text-sm text-slate-400">Backup database file</p>
                                </div>
                            </div>
                            <button
                                onClick={handleExport}
                                className="w-full bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/30 text-blue-400 py-3 rounded-lg font-medium transition-all"
                            >
                                Export SQLite Database
                            </button>
                        </div>

                        {/* Import Data */}
                        <div className="glass-strong rounded-xl p-6 border border-slate-800/50 hover:scale-105 transition-transform">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-lg bg-gradient-to-br from-green-500 to-green-600 shadow-lg">
                                    <Upload className="text-white" size={24} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-100">Import Data</h3>
                                    <p className="text-sm text-slate-400">Restore from backup</p>
                                </div>
                            </div>
                            <button
                                onClick={handleImport}
                                className="w-full bg-green-500/20 hover:bg-green-500/30 border border-green-500/30 text-green-400 py-3 rounded-lg font-medium transition-all"
                            >
                                Choose File to Import
                            </button>
                        </div>

                        {/* Reset Data */}
                        <div className="glass-strong rounded-xl p-6 border border-red-500/30 hover:scale-105 transition-transform">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-lg bg-red-500/20 shadow-lg">
                                    <Trash2 className="text-red-500" size={24} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-semibold text-slate-100">Reset Database</h3>
                                    <p className="text-sm text-slate-400">Clear all data and start over</p>
                                </div>
                            </div>
                            <button
                                onClick={handleReset}
                                className="w-full bg-red-500/20 hover:bg-red-500/30 border border-red-500/30 text-red-500 py-3 rounded-lg font-medium transition-all"
                            >
                                Reset All Data
                            </button>
                        </div>
                    </div>

                    {/* Auto Backup Settings */}
                    <div className="glass-strong rounded-xl p-6 border border-slate-800/50 shadow-xl">
                        <h3 className="text-lg font-semibold text-slate-100 mb-4">Auto Backup Settings</h3>
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <div>
                                    <p className="text-slate-200 font-medium">Enable Auto Backup</p>
                                    <p className="text-sm text-slate-400">Automatically backup when closing app</p>
                                </div>
                                <label className="relative inline-block w-12 h-6">
                                    <input type="checkbox" className="sr-only peer" defaultChecked />
                                    <div className="w-12 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-6 peer-checked:bg-primary-500 after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all shadow-lg"></div>
                                </label>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Backup Path
                                </label>
                                <input
                                    type="text"
                                    value="./backups"
                                    readOnly
                                    className="w-full bg-slate-800/30"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Retention Days
                                </label>
                                <input
                                    type="number"
                                    defaultValue={7}
                                    className="w-full"
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* New Account Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
                    <div className="glass-strong rounded-2xl border border-slate-800/50 w-full max-w-lg shadow-2xl">
                        <div className="flex items-center justify-between p-6 border-b border-slate-800/50">
                            <h2 className="text-2xl font-bold gradient-text">New Account</h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-slate-400 hover:text-slate-200 transition-colors hover:rotate-90 transform duration-200"
                            >
                                ✕
                            </button>
                        </div>

                        <form onSubmit={handleCreateAccount} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Account Name <span className="text-red-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="e.g., Chase Bank"
                                    className="w-full"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Account Type <span className="text-red-400">*</span>
                                </label>
                                <select
                                    required
                                    value={formData.type}
                                    onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                                    className="w-full"
                                >
                                    <option value="asset">Asset</option>
                                    <option value="liability">Liability</option>
                                    <option value="equity">Equity</option>
                                    <option value="income">Income</option>
                                    <option value="expense">Expense</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Parent Account (Optional)
                                </label>
                                <select
                                    value={formData.parentId}
                                    onChange={(e) => setFormData({ ...formData, parentId: e.target.value })}
                                    className="w-full"
                                >
                                    <option value="">None (Top Level)</option>
                                    {accounts
                                        .filter((a) => a.type === formData.type)
                                        .map((account) => (
                                            <option key={account.id} value={account.id}>
                                                {account.name}
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Currency
                                </label>
                                <select
                                    value={formData.currency}
                                    onChange={(e) => setFormData({ ...formData, currency: e.target.value })}
                                    className="w-full"
                                >
                                    <option value="CNY">Chinese Yuan (CNY)</option>
                                    <option value="USD">US Dollar (USD)</option>
                                    <option value="EUR">Euro (EUR)</option>
                                    <option value="GBP">British Pound (GBP)</option>
                                    <option value="JPY">Japanese Yen (JPY)</option>
                                </select>
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="flex-1 bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700 text-slate-300 py-3 rounded-xl font-medium transition-all"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="flex-1 btn-premium text-white py-3 rounded-xl font-medium transition-all hover:scale-105"
                                >
                                    Create Account
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
