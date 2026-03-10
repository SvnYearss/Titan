import { useEffect, useState, useMemo } from 'react';
import { Plus, Search, Filter, X } from 'lucide-react';
import { useTransactionStore } from '../stores/useTransactionStore';
import { useAccountStore } from '../stores/useAccountStore';

export default function LedgerPage() {
    const { transactions, isLoading, fetchTransactions, deleteTransaction, createSimpleTransaction } = useTransactionStore();
    const { accounts, fetchAccounts } = useAccountStore();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [formData, setFormData] = useState({
        description: '',
        date: new Date().toISOString().split('T')[0],
        amount: '',
        fromAccount: '',
        toAccount: '',
        tags: '',
    });

    useEffect(() => {
        fetchTransactions();
        fetchAccounts();
    }, []);

    useEffect(() => {
        console.log('Accounts in LedgerPage:', accounts);
    }, [accounts]);

    const filteredTransactions = useMemo(() => {
        return transactions.filter((t) =>
            t.description.toLowerCase().includes(searchTerm.toLowerCase())
        );
    }, [transactions, searchTerm]);

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        try {
            await createSimpleTransaction({
                description: formData.description,
                date: formData.date,
                amount: parseFloat(formData.amount),
                fromAccount: formData.fromAccount,
                toAccount: formData.toAccount,
                tags: formData.tags ? formData.tags.split(',').map(t => t.trim()) : [],
            });
            setIsModalOpen(false);
            setFormData({ description: '', date: new Date().toISOString().split('T')[0], amount: '', fromAccount: '', toAccount: '', tags: '' });
        } catch (error) {
            alert('Failed to create transaction: ' + (error as Error).message);
        }
    }

    return (
        <div className="animate-fadeIn">
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div>
                    <h1 className="text-4xl font-bold gradient-text">Ledger</h1>
                    <p className="text-slate-400 mt-2">Transaction History</p>
                </div>
                <button
                    onClick={() => setIsModalOpen(true)}
                    className="btn-premium flex items-center gap-2 text-white px-6 py-3 rounded-xl font-medium shadow-2xl shadow-primary-500/40 hover:scale-105 transition-all"
                >
                    <Plus size={20} />
                    New Transaction
                </button>
            </div>

            {/* Search & Filters */}
            <div className="glass-strong rounded-xl p-6 border border-slate-800/50 mb-6 shadow-xl">
                <div className="flex items-center gap-4">
                    <div className="flex-1 relative">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" size={20} />
                        <input
                            type="text"
                            placeholder="Search transactions..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-12 bg-slate-800/30 border-slate-700/50"
                        />
                    </div>
                    <button className="flex items-center gap-2 bg-slate-800/50 hover:bg-slate-700/70 border border-slate-700/50 text-slate-300 hover:text-slate-100 px-5 py-3 rounded-xl transition-all backdrop-blur-sm">
                        <Filter size={18} />
                        Filter
                    </button>
                </div>
            </div>

            {/* Transaction List */}
            <div className="glass-strong rounded-xl border border-slate-800/50 overflow-hidden shadow-2xl">
                {isLoading ? (
                    <div className="p-12 text-center text-slate-400">Loading...</div>
                ) : filteredTransactions.length === 0 ? (
                    <div className="p-12 text-center">
                        <p className="text-slate-400 text-lg mb-2">No transactions yet</p>
                        <p className="text-slate-500 text-sm">Click "New Transaction" to start tracking</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table>
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Description</th>
                                    <th>Entries</th>
                                    <th>Tags</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredTransactions.map((transaction) => (
                                    <tr key={transaction.id} className="hover:bg-slate-800/30 transition-colors">
                                        <td className="whitespace-nowrap font-mono">{transaction.date}</td>
                                        <td className="font-semibold text-slate-100">{transaction.description}</td>
                                        <td>
                                            <div className="space-y-1 text-sm">
                                                {transaction.entries.map((entry) => (
                                                    <div key={entry.id} className="flex items-center gap-2">
                                                        <span className="text-slate-400">{entry.account_name}</span>
                                                        {entry.debit_amount > 0 && (
                                                            <span className="text-green-400 font-medium">
                                                                DR RM {entry.debit_amount.toFixed(2)}
                                                            </span>
                                                        )}
                                                        {entry.credit_amount > 0 && (
                                                            <span className="text-red-400 font-medium">
                                                                CR RM {entry.credit_amount.toFixed(2)}
                                                            </span>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        </td>
                                        <td>
                                            <div className="flex gap-1 flex-wrap">
                                                {transaction.tags.map((tag) => (
                                                    <span
                                                        key={tag}
                                                        className="bg-primary-500/20 text-primary-400 text-xs px-2 py-1 rounded-lg border border-primary-500/30"
                                                    >
                                                        #{tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </td>
                                        <td>
                                            <button
                                                onClick={() => {
                                                    if (confirm('Delete this transaction?')) {
                                                        deleteTransaction(transaction.id);
                                                    }
                                                }}
                                                className="text-red-400 hover:text-red-300 text-sm hover:scale-110 transition-all"
                                            >
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Transaction Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/70 backdrop-blur-md flex items-center justify-center z-50 p-4 animate-fadeIn">
                    <div className="glass-strong rounded-2xl border border-slate-800/50 w-full max-w-lg shadow-2xl">
                        <div className="flex items-center justify-between p-6 border-b border-slate-800/50">
                            <h2 className="text-2xl font-bold gradient-text">New Transaction</h2>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-slate-400 hover:text-slate-200 transition-colors hover:rotate-90 transform duration-200"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Description <span className="text-red-400">*</span>
                                </label>
                                <input
                                    type="text"
                                    required
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    placeholder="e.g., Lunch"
                                    className="w-full"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        Date <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        type="date"
                                        required
                                        value={formData.date}
                                        onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                        className="w-full"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">
                                        Amount <span className="text-red-400">*</span>
                                    </label>
                                    <input
                                        type="number"
                                        step="0.01"
                                        required
                                        value={formData.amount}
                                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                                        placeholder="0.00"
                                        className="w-full"
                                    />
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-sm font-medium text-slate-300">
                                        From Account <span className="text-red-400">*</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            const name = prompt('Enter new account name (e.g., "Wells Fargo"):');
                                            if (name) {
                                                try {
                                                    const result = await window.electron.createAccount({
                                                        name,
                                                        type: 'asset',
                                                        currency: 'MYR'
                                                    });
                                                    if (result.success) {
                                                        await fetchAccounts();
                                                        alert('Account created successfully!');
                                                    } else {
                                                        alert('Failed to create account: ' + result.error);
                                                    }
                                                } catch (error) {
                                                    alert('Error: ' + (error as Error).message);
                                                }
                                            }
                                        }}
                                        className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
                                    >
                                        + New Account
                                    </button>
                                </div>
                                <select
                                    required
                                    value={formData.fromAccount}
                                    onChange={(e) => setFormData({ ...formData, fromAccount: e.target.value })}
                                    className="w-full"
                                >
                                    <option value="">Select account</option>
                                    {accounts
                                        .filter((a) => a.type === 'asset' || a.type === 'liability' || a.type === 'income')
                                        .map((account) => (
                                            <option key={account.id} value={account.id}>
                                                {account.name} ({account.type})
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="block text-sm font-medium text-slate-300">
                                        To Account <span className="text-red-400">*</span>
                                    </label>
                                    <button
                                        type="button"
                                        onClick={async () => {
                                            const name = prompt('Enter new category name (e.g., "Coffee Shops"):');
                                            if (name) {
                                                try {
                                                    const result = await window.electron.createAccount({
                                                        name,
                                                        type: 'expense',
                                                        currency: 'MYR'
                                                    });
                                                    if (result.success) {
                                                        await fetchAccounts();
                                                        alert('Category created successfully!');
                                                    } else {
                                                        alert('Failed to create category: ' + result.error);
                                                    }
                                                } catch (error) {
                                                    alert('Error: ' + (error as Error).message);
                                                }
                                            }
                                        }}
                                        className="text-xs text-primary-400 hover:text-primary-300 transition-colors"
                                    >
                                        + New Category
                                    </button>
                                </div>
                                <select
                                    required
                                    value={formData.toAccount}
                                    onChange={(e) => setFormData({ ...formData, toAccount: e.target.value })}
                                    className="w-full"
                                >
                                    <option value="">Select category</option>
                                    {accounts
                                        .filter((a) => a.type === 'expense' || a.type === 'income' || a.type === 'asset' || a.type === 'liability')
                                        .map((account) => (
                                            <option key={account.id} value={account.id}>
                                                {account.name} ({account.type})
                                            </option>
                                        ))}
                                </select>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">
                                    Tags (comma-separated)
                                </label>
                                <input
                                    type="text"
                                    value={formData.tags}
                                    onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                                    placeholder="e.g., business, travel"
                                    className="w-full"
                                />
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
                                    Create
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
