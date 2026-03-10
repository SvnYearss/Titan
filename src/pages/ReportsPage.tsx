import { useEffect, useState } from 'react';
import { FileText, TrendingUp, DollarSign } from 'lucide-react';

export default function ReportsPage() {
    const [activeTab, setActiveTab] = useState<'balance' | 'income' | 'cashflow'>('balance');
    const [balanceSheet, setBalanceSheet] = useState<any>(null);
    const [incomeStatement, setIncomeStatement] = useState<any>(null);
    const [cashFlow, setCashFlow] = useState<any>(null);

    useEffect(() => {
        loadReports();
    }, []);

    async function loadReports() {
        const today = new Date();
        const endDate = today.toISOString().split('T')[0];
        const startDate = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().split('T')[0];

        try {
            const bs = await window.electron.getBalanceSheet(endDate);
            const is = await window.electron.getIncomeStatement(startDate, endDate);
            const cf = await window.electron.getCashFlow(startDate, endDate);

            setBalanceSheet(bs);
            setIncomeStatement(is);
            setCashFlow(cf);
        } catch (error) {
            console.error('Failed to load reports:', error);
        }
    }

    const tabs = [
        { id: 'balance', label: 'Balance Sheet', icon: FileText },
        { id: 'income', label: 'Income Statement', icon: TrendingUp },
        { id: 'cashflow', label: 'Cash Flow', icon: DollarSign },
    ];

    return (
        <div className="animate-fadeIn">
            {/* Header */}
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-slate-100">Financial Reports</h1>
                <p className="text-slate-400 mt-2">View detailed financial statements</p>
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
                flex items-center gap-2 px-6 py-3 rounded-lg font-medium transition-all
                ${activeTab === tab.id
                                    ? 'bg-primary-500/20 text-primary-400 border border-primary-500/30'
                                    : 'bg-slate-800/50 text-slate-400 hover:text-slate-200 border border-slate-700'
                                }
              `}
                        >
                            <Icon size={18} />
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* Report Content */}
            <div className="glass rounded-xl border border-slate-800/50 p-6">
                {activeTab === 'balance' && balanceSheet && (
                    <div className="space-y-6">
                        <div>
                            <h3 className="text-lg font-semibold text-primary-400 mb-3">Assets</h3>
                            <table className="w-full">
                                <tbody>
                                    {balanceSheet.assets.map((item: any) => (
                                        <tr key={item.id}>
                                            <td className="py-2">{item.name}</td>
                                            <td className="text-right text-green-400">
                                                RM {item.balance.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="border-t border-slate-700 font-bold">
                                        <td className="py-2">Total Assets</td>
                                        <td className="text-right text-green-400">
                                            RM
                                            {balanceSheet.assets
                                                .reduce((sum: number, item: any) => sum + item.balance, 0)
                                                .toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>

                        <div>
                            <h3 className="text-lg font-semibold text-red-400 mb-3">Liabilities</h3>
                            <table className="w-full">
                                <tbody>
                                    {balanceSheet.liabilities.map((item: any) => (
                                        <tr key={item.id}>
                                            <td className="py-2">{item.name}</td>
                                            <td className="text-right text-red-400">
                                                RM {Math.abs(item.balance).toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="border-t border-slate-700 font-bold">
                                        <td className="py-2">Total Liabilities</td>
                                        <td className="text-right text-red-400">
                                            RM
                                            {balanceSheet.liabilities
                                                .reduce((sum: number, item: any) => sum + Math.abs(item.balance), 0)
                                                .toLocaleString('zh-CN', { minimumFractionDigits: 2 })}
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {activeTab === 'income' && incomeStatement && (
                    <div className="space-y-6">
                        <div>
                            <h3 className="text-lg font-semibold text-green-400 mb-3">Income</h3>
                            <table className="w-full">
                                <tbody>
                                    {incomeStatement.income.map((item: any) => (
                                        <tr key={item.name}>
                                            <td className="py-2">{item.name}</td>
                                            <td className="text-right text-green-400">
                                                RM {Math.abs(item.total).toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div>
                            <h3 className="text-lg font-semibold text-red-400 mb-3">Expenses</h3>
                            <table className="w-full">
                                <tbody>
                                    {incomeStatement.expense.map((item: any) => (
                                        <tr key={item.name}>
                                            <td className="py-2">{item.name}</td>
                                            <td className="text-right text-red-400">
                                                RM {Math.abs(item.total).toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>

                        <div className="border-t border-slate-700 pt-4">
                            <div className="flex justify-between text-xl font-bold">
                                <span>Net Profit</span>
                                <span
                                    className={incomeStatement.netProfit >= 0 ? 'text-green-400' : 'text-red-400'}
                                >
                                    RM {incomeStatement.netProfit.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                </span>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'cashflow' && cashFlow && (
                    <div>
                        <div className="grid grid-cols-3 gap-6 mb-6">
                            <div className="text-center">
                                <p className="text-slate-400 text-sm mb-2">Cash Inflow</p>
                                <p className="text-2xl font-bold text-green-400">
                                    RM {cashFlow.inflow.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                            <div className="text-center">
                                <p className="text-slate-400 text-sm mb-2">Cash Outflow</p>
                                <p className="text-2xl font-bold text-red-400">
                                    RM {cashFlow.outflow.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                            <div className="text-center">
                                <p className="text-slate-400 text-sm mb-2">Net Cash Flow</p>
                                <p
                                    className={`text-2xl font-bold ${cashFlow.netCashFlow >= 0 ? 'text-green-400' : 'text-red-400'
                                        }`}
                                >
                                    RM {cashFlow.netCashFlow.toLocaleString('en-MY', { minimumFractionDigits: 2 })}
                                </p>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
