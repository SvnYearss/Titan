import { useState, useEffect } from 'react';
import { useAccountStore } from '../../stores/useAccountStore';
import { useTransactionStore } from '../../stores/useTransactionStore';
import { X } from 'lucide-react';

interface TransactionFormModalProps {
    onClose: () => void;
}

export default function TransactionFormModal({ onClose }: TransactionFormModalProps) {
    const { accounts, fetchAccounts } = useAccountStore();
    const { createSimpleTransaction } = useTransactionStore();

    const [formData, setFormData] = useState({
        description: '',
        date: (() => {
            const d = new Date();
            const year = d.getFullYear();
            const month = String(d.getMonth() + 1).padStart(2, '0');
            const day = String(d.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        })(),
        amount: '',
        fromAccount: '',
        toAccount: '',
        tags: '',
    });

    const [isSubmitting, setIsSubmitting] = useState(false);

    useEffect(() => {
        fetchAccounts();
    }, [fetchAccounts]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSubmitting(true);

        try {
            await createSimpleTransaction({
                description: formData.description,
                date: formData.date,
                amount: parseFloat(formData.amount),
                fromAccount: formData.fromAccount,
                toAccount: formData.toAccount,
                tags: formData.tags ? formData.tags.split(',').map(t => t.trim()) : [],
            });
            onClose();
        } catch (error) {
            alert('创建交易失败: ' + (error as Error).message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="glass rounded-xl border border-slate-800/50 w-full max-w-lg animate-fadeIn">
                {/* 头部 */}
                <div className="flex items-center justify-between p-6 border-b border-slate-800/50">
                    <h2 className="text-2xl font-bold text-slate-100">新建交易</h2>
                    <button
                        onClick={onClose}
                        className="text-slate-400 hover:text-slate-200 transition-colors"
                    >
                        <X size={24} />
                    </button>
                </div>

                {/* 表单 */}
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                            描述 <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="text"
                            required
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                            placeholder="例如：午餐"
                            className="w-full"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                            日期 <span className="text-red-400">*</span>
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
                            金额 <span className="text-red-400">*</span>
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

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                            从账户 <span className="text-red-400">*</span>
                        </label>
                        <select
                            required
                            value={formData.fromAccount}
                            onChange={(e) => setFormData({ ...formData, fromAccount: e.target.value })}
                            className="w-full"
                        >
                            <option value="">选择账户</option>
                            {accounts
                                .filter((a) => a.type === 'asset' || a.type === 'liability')
                                .map((account) => (
                                    <option key={account.id} value={account.id}>
                                        {account.name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                            到账户 <span className="text-red-400">*</span>
                        </label>
                        <select
                            required
                            value={formData.toAccount}
                            onChange={(e) => setFormData({ ...formData, toAccount: e.target.value })}
                            className="w-full"
                        >
                            <option value="">选择类别</option>
                            {accounts
                                .filter((a) => a.type === 'expense' || a.type === 'income')
                                .map((account) => (
                                    <option key={account.id} value={account.id}>
                                        {account.name}
                                    </option>
                                ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-300 mb-2">
                            标签（逗号分隔）
                        </label>
                        <input
                            type="text"
                            value={formData.tags}
                            onChange={(e) => setFormData({ ...formData, tags: e.target.value })}
                            placeholder="例如：出差,报销"
                            className="w-full"
                        />
                    </div>

                    {/* 按钮 */}
                    <div className="flex gap-3 pt-4">
                        <button
                            type="button"
                            onClick={onClose}
                            className="flex-1 bg-slate-800/50 hover:bg-slate-700/50 border border-slate-700 text-slate-300 py-3 rounded-lg font-medium transition-all"
                        >
                            取消
                        </button>
                        <button
                            type="submit"
                            disabled={isSubmitting}
                            className="flex-1 bg-primary-500 hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed text-white py-3 rounded-lg font-medium transition-all shadow-lg shadow-primary-500/30"
                        >
                            {isSubmitting ? '提交中...' : '创建交易'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
